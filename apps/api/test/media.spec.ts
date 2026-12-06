import { existsSync } from 'fs';
import { join } from 'path';
import sharp from 'sharp';
import { Ctx, bearer, boot, makeUser } from './helpers';

const V = '/api/v1';
let c: Ctx;
beforeAll(async () => { c = await boot(); });
afterAll(async () => { await c.app.close(); });
const S = () => ({ Authorization: `Bearer ${c.super}` });
const fileOf = (url: string) => url.split('/uploads/')[1];

describe('uploads', () => {
  it('scales huge images down, strips location metadata and lists the file', async () => {
    const big = await sharp({ create: { width: 3200, height: 2000, channels: 3, background: '#336699' } })
      .jpeg().withExif({ IFD0: { Copyright: 'secret-owner' } }).toBuffer();
    expect((await sharp(big).metadata()).exif).toBeDefined(); // the test image really carries metadata
    const up = await c.http().post(`${V}/uploads`).set(S()).attach('file', big, 'photo.jpg').expect(201);
    expect(up.body.width).toBeLessThanOrEqual(2560);
    expect(up.body.height).toBe(Math.round((2000 * up.body.width) / 3200));

    const stored = await sharp(join(process.env.UPLOAD_DIR!, fileOf(up.body.url))).metadata();
    expect(stored.width).toBe(up.body.width);
    expect(stored.exif).toBeUndefined();
    const list = await c.http().get(`${V}/media?search=photo`).set(S()).expect(200);
    expect(list.body.items[0]).toMatchObject({ originalName: 'photo.jpg', width: up.body.width });
  });

  it('rejects files that are not images, whatever their name says', async () => {
    expect((await c.http().post(`${V}/uploads`).set(S()).attach('file', Buffer.from('<script>alert(1)</script>'), 'x.png')).status).toBe(400);
    expect((await c.http().post(`${V}/uploads`).set(S()).attach('file', Buffer.from('hello'), 'x.txt')).status).toBe(400); // wrong extension: ignored
    expect((await c.http().post(`${V}/uploads`).set(S()).attach('file', Buffer.from('GIF8 but not really'), 'x.gif')).status).toBe(400);
  });

  it('needs a media-related tab', async () => {
    const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#fff' } }).png().toBuffer();
    const none = await makeUser(c, 'admin', ['logs']);
    expect((await c.http().post(`${V}/uploads`).set(bearer(none.token)).attach('file', png, 'a.png')).status).toBe(403);
    const ok = await makeUser(c, 'admin', ['media']);
    expect((await c.http().post(`${V}/uploads`).set(bearer(ok.token)).attach('file', png, 'a.png')).status).toBe(201);
  });
});

describe('resized images', () => {
  it('serves cached WebP at a bounded set of widths, and cleans up on delete', async () => {
    const src = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: '#aa5500' } }).png().toBuffer();
    const up = await c.http().post(`${V}/uploads`).set(S()).attach('file', src, 'wide.png').expect(201);
    const file = fileOf(up.body.url);

    const small = await c.http().get(`${V}/img/${file}?w=300`).buffer(true).parse((res, cb) => { const d: Buffer[] = []; res.on('data', (x: Buffer) => d.push(x)); res.on('end', () => cb(null, Buffer.concat(d))); }).expect(200);
    expect(small.headers['content-type']).toBe('image/webp');
    expect(small.headers['cache-control']).toMatch(/immutable/);
    expect((await sharp(small.body).metadata()).width).toBe(320); // 300 snaps up to the next allowed width
    expect(existsSync(join(process.env.UPLOAD_DIR!, '.cache', `${file.replace(/\.png$/, '')}-320.webp`))).toBe(true);

    const huge = await c.http().get(`${V}/img/${file}?w=99999`).buffer(true).parse((res, cb) => { const d: Buffer[] = []; res.on('data', (x: Buffer) => d.push(x)); res.on('end', () => cb(null, Buffer.concat(d))); });
    expect((await sharp(huge.body).metadata()).width).toBe(1920 > 2000 ? 2000 : 1920);

    expect((await c.http().get(`${V}/img/../../etc/passwd`)).status).toBe(404);
    expect((await c.http().get(`${V}/img/not-a-uuid.png?w=300`)).status).toBe(404);

    const id = (await c.http().get(`${V}/media?search=wide`).set(S())).body.items[0].id;
    await c.http().delete(`${V}/media/${id}`).set(S()).expect(200);
    expect(existsSync(join(process.env.UPLOAD_DIR!, '.cache', `${file.replace(/\.png$/, '')}-320.webp`))).toBe(false);
    expect((await c.http().get(`${V}/img/${file}?w=300`)).status).toBe(404);
  });
});
