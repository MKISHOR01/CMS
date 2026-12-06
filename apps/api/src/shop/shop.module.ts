import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { CatalogService } from './catalog.service';
import { CustomerAuthService, CustomerGuard } from './customer-auth.service';
import { OrdersService } from './orders.service';
import { ShopAdminController } from './shop-admin.controller';
import { ShopAuthController, ShopCustomerController, ShopPublicController } from './shop.controller';
import { SmsService } from './sms.service';

@Global()
@Module({
  imports: [JwtModule.register({})],
  controllers: [ShopPublicController, ShopAuthController, ShopCustomerController, ShopAdminController],
  providers: [CatalogService, CustomerAuthService, CustomerGuard, OrdersService, SmsService],
  exports: [CatalogService],
})
export class ShopModule {}
