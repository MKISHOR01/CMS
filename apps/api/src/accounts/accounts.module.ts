import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AccountController } from './account.controller';
import { AddressesService } from './addresses.service';
import { CustomerAuthService, CustomerGuard } from './customer-auth.service';
import { SmsService } from './sms.service';
/**
 * Sign-in for the site's visitors (customers): phone number + one-time code. Shared by every module that needs
 * a signed-in visitor (food ordering, bookings, ...). Staff accounts are separate (see auth/).
 */
@Global()
@Module({
  imports: [JwtModule.register({})],
  controllers: [AccountController],
  providers: [CustomerAuthService, CustomerGuard, SmsService, AddressesService],
  exports: [CustomerAuthService, CustomerGuard, SmsService, AddressesService, JwtModule],
})
export class AccountsModule {}
