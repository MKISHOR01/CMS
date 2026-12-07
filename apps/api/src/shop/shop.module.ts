import { Global, Module, OnModuleInit } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { OrdersService } from './orders.service';
import { ShopAdminController } from './shop-admin.controller';
import { ShopAuthController, ShopCustomerController, ShopPublicController } from './shop.controller';
import { WidgetProviders } from '../platform/widget-providers';

@Global()
@Module({
  controllers: [ShopPublicController, ShopAuthController, ShopCustomerController, ShopAdminController],
  providers: [CatalogService, OrdersService],
  exports: [CatalogService],
})
export class ShopModule implements OnModuleInit {
  constructor(private providers: WidgetProviders, private catalog: CatalogService) {}
  onModuleInit() { this.providers.register(['restaurants', 'cuisines'], (type, props) => this.catalog.widgetItems(type as 'restaurants' | 'cuisines', props)); }
}
