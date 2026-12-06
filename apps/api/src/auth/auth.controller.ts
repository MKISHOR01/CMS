import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { CurrentUser, JwtAuthGuard } from '../common/auth';
import { AuthService } from './auth.service';
import { Feature } from '../features/feature.guard';

class LoginDto { @IsEmail() email: string; @IsString() @MinLength(1) @MaxLength(200) password: string; }
class Login2faDto { @IsString() challengeToken: string; @IsString() @MaxLength(30) code: string; }
class RefreshDto { @IsString() refreshToken: string; }
class EmailDto { @IsEmail() email: string; }
class ResetDto { @IsString() @MaxLength(200) token: string; @IsString() @MinLength(8) @MaxLength(200) password: string; }
class ChangePasswordDto { @IsString() @MaxLength(200) currentPassword: string; @IsString() @MinLength(8) @MaxLength(200) newPassword: string; }
class CodeDto { @IsString() @Matches(/^[\d\s]{6,8}$/, { message: 'Enter the 6 digit code' }) code: string; }
class DisableDto { @IsString() @MaxLength(200) password: string; @IsString() @Matches(/^[\d\s]{6,8}$/, { message: 'Enter the 6 digit code' }) code: string; }

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  @Post('login') @HttpCode(200) login(@Body() b: LoginDto, @Req() req: any) { return this.auth.login(b.email, b.password, req.ip); }
  @Post('login/2fa') @HttpCode(200) login2fa(@Body() b: Login2faDto) { return this.auth.login2fa(b.challengeToken, b.code); }
  @Post('refresh') @HttpCode(200) refresh(@Body() b: RefreshDto) { return this.auth.refresh(b.refreshToken); }
  @Post('logout') @HttpCode(200) logout(@Body() b: { refreshToken?: string }) { return this.auth.logout(b?.refreshToken); }
  @Post('forgot') @Feature('passwordReset') @HttpCode(200) forgot(@Body() b: EmailDto, @Req() req: any) { return this.auth.forgotPassword(b.email, req.ip); }
  @Post('reset') @Feature('passwordReset') @HttpCode(200) reset(@Body() b: ResetDto) { return this.auth.resetPassword(b.token, b.password); }

  @Get('me') @UseGuards(JwtAuthGuard) me(@CurrentUser() u: any) { return this.auth.me(u.id); }
  @Post('password') @HttpCode(200) @UseGuards(JwtAuthGuard) password(@CurrentUser() u: any, @Body() b: ChangePasswordDto) { return this.auth.changePassword(u.id, b.currentPassword, b.newPassword); }
  @Post('2fa/setup') @Feature('twoFactor') @HttpCode(200) @UseGuards(JwtAuthGuard) setup(@CurrentUser() u: any) { return this.auth.setup2fa(u.id); }
  @Post('2fa/enable') @Feature('twoFactor') @HttpCode(200) @UseGuards(JwtAuthGuard) enable(@CurrentUser() u: any, @Body() b: CodeDto) { return this.auth.enable2fa(u.id, b.code); }
  @Post('2fa/disable') @HttpCode(200) @UseGuards(JwtAuthGuard) disable(@CurrentUser() u: any, @Body() b: DisableDto) { return this.auth.disable2fa(u.id, b.password, b.code); }
}
