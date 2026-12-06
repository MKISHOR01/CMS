import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { memoryStorage } from 'multer';
import { readdir, readFile, unlink, writeFile } from 'fs/promises';
import { extname, join } from 'path';
import { randomUUID } from 'crypto';
import sharp from 'sharp';
import { CurrentUser, JwtAuthGuard, Perm, RolesGuard } from '../common/auth';
import { PrismaService } from '../prisma/prisma.service';
import { contains } from '../common/db';
import { CACHE_DIR, StorageService } from '../storage/storage.service';

export { UPLOAD_DIR } from '../storage/storage.service';
const EXT = ['.png', '.jpg', '.jpeg', '.gif', '.webp'];
const MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
const MAX_SIDE = 2560; // larger originals are scaled down on upload
/** Widths /img can produce. Anything else snaps to the next size up, so the cache cannot be filled with arbitrary sizes. */
const WIDTHS = [160, 320, 480, 640, 800, 960, 1280, 1600, 1920];
const FILE_RE = /^[0-9a-f-]{36}\.(png|jpe?g|gif|webp)$/;

/** The file header must match an image type, not just the file extension. */
function looksLikeImage(buf: Buffer): boolean {
  const png = buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const jpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const gif = buf.subarray(0, 4).toString('ascii') === 'GIF8';
  const webp = buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  return png || jpg || gif || webp;
}

class UpdateMediaDto { @IsOptional() @IsString() @MaxLength(200) alt?: string; @IsOptional() @IsString() @MaxLength(200) originalName?: string; }

@Controller()
export class UploadsController {
  constructor(private prisma: PrismaService, private storage: StorageService) {}

  private async out(m: any) { return { id: m.id, url: await this.storage.urlFor(m), originalName: m.originalName, alt: m.alt, size: m.size, width: m.width, height: m.height, createdBy: m.createdBy, createdAt: m.createdAt }; }

  /**
   * Every upload is verified by content, re-encoded (this removes camera/GPS metadata), scaled down if huge,
   * and listed in the media library.
   */
  @Post('uploads') @UseGuards(JwtAuthGuard, RolesGuard) @Perm('media', 'content', 'screens', 'layout', 'master')
  @UseInterceptors(FileInterceptor('file', {
    storage: memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_r, f, cb) => cb(null, EXT.includes(extname(f.originalname).toLowerCase())),
  }))
  async upload(@UploadedFile() file: Express.Multer.File | undefined, @CurrentUser() user: any) {
    if (!file) throw new BadRequestException('Image file required (png, jpg, gif, webp, max 5MB)');
    if (!looksLikeImage(file.buffer)) throw new BadRequestException('That file is not a valid image');
    const ext = extname(file.originalname).toLowerCase().replace('.jpeg', '.jpg');
    let data = file.buffer, width: number | undefined, height: number | undefined;
    try {
      const img = sharp(file.buffer, { failOn: 'error', animated: ext === '.gif' });
      const meta = await img.metadata();
      width = meta.width; height = meta.pageHeight ?? meta.height;
      if (ext !== '.gif') { // animated GIFs are kept as they are
        let p = img.rotate().resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true });
        p = ext === '.png' ? p.png({ compressionLevel: 9 }) : ext === '.webp' ? p.webp({ quality: 85 }) : p.jpeg({ quality: 85, mozjpeg: true });
        const res = await p.toBuffer({ resolveWithObject: true });
        data = res.data; width = res.info.width; height = res.info.height;
      }
    } catch { throw new BadRequestException('That file is not a valid image'); }

    const filename = randomUUID() + ext;
    let target;
    try { target = await this.storage.current(); await target.driver.put(filename, data, MIME[ext]); }
    catch (e) { throw new BadRequestException(`Could not save the image: ${(e as Error).message}`); }
    const m = await this.prisma.mediaFile.create({
      data: { filename, storage: target.name, originalName: file.originalname.slice(0, 200), mime: MIME[ext], size: data.length, width, height, createdBy: user.email },
    });
    return { id: m.id, url: await target.driver.url(filename), width, height };
  }

  /** Resized, cached WebP of an uploaded image: /img/<file>?w=640. Public and immutable, so a CDN can cache it. */
  @Get('img/:file')
  async image(@Param('file') file: string, @Query('w') w: string | undefined, @Res() res: any) {
    if (!FILE_RE.test(file)) throw new NotFoundException();
    res.set({ 'Cross-Origin-Resource-Policy': 'cross-origin', 'Cache-Control': 'public, max-age=31536000, immutable' });
    const want = Number(w);
    const width = WIDTHS.find((x) => x >= want) ?? WIDTHS[WIDTHS.length - 1];
    const base = file.slice(0, file.lastIndexOf('.'));
    const cached = join(CACHE_DIR, `${base}-${width}.webp`);
    try { const buf = await readFile(cached); res.type('image/webp').send(buf); return; } catch { /* not cached yet */ }

    const src = await this.storage.read(file);
    if (!src) throw new NotFoundException();
    if (file.endsWith('.gif')) { res.type('image/gif').send(src); return; } // keep animation
    const out = await sharp(src).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    writeFile(cached, out).catch(() => undefined);
    res.type('image/webp').send(out);
  }

  /** Library listing is also used by the image picker in the widget and layout editors. */
  @Get('media') @UseGuards(JwtAuthGuard, RolesGuard) @Perm('media', 'content', 'screens', 'layout', 'master', 'forms')
  async list(@Query('page') page?: string, @Query('pageSize') pageSize?: string, @Query('search') search?: string) {
    const size = Math.min(Math.max(Number(pageSize) || 24, 1), 100);
    const p = Math.max(Number(page) || 1, 1);
    const where = search ? { OR: [{ originalName: contains(search) }, { alt: contains(search) }] } : {};
    const [total, rows] = await Promise.all([
      this.prisma.mediaFile.count({ where }),
      this.prisma.mediaFile.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (p - 1) * size, take: size }),
    ]);
    return { total, page: p, pageSize: size, items: await Promise.all(rows.map((m) => this.out(m))) };
  }

  @Patch('media/:id') @UseGuards(JwtAuthGuard, RolesGuard) @Perm('media')
  async update(@Param('id') id: string, @Body() b: UpdateMediaDto) {
    if (!(await this.prisma.mediaFile.findUnique({ where: { id } }))) throw new NotFoundException('Image not found');
    return this.out(await this.prisma.mediaFile.update({ where: { id }, data: { alt: b.alt, originalName: b.originalName } }));
  }

  /** Screens that still use the image will show a broken picture, so the UI asks for confirmation. */
  @Delete('media/:id') @UseGuards(JwtAuthGuard, RolesGuard) @Perm('media')
  async remove(@Param('id') id: string) {
    const m = await this.prisma.mediaFile.findUnique({ where: { id } });
    if (!m) throw new NotFoundException('Image not found');
    await this.prisma.mediaFile.delete({ where: { id } });
    await (await this.storage.byName(m.storage)).remove(m.filename).catch(() => undefined);
    const base = m.filename.slice(0, m.filename.lastIndexOf('.'));
    for (const f of await readdir(CACHE_DIR).catch(() => [] as string[])) if (f.startsWith(`${base}-`)) await unlink(join(CACHE_DIR, f)).catch(() => undefined);
    return { ok: true };
  }
}
