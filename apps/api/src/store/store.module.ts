import { Module, OnModuleInit } from '@nestjs/common';
import { WidgetProviders } from '../platform/widget-providers';
import { StoreAdminController, StoreCustomerController, StorePublicController } from './store.controller';
import { StoreService } from './store.service';
@Module({ controllers: [StorePublicController, StoreCustomerController, StoreAdminController], providers: [StoreService], exports: [StoreService] })
export class StoreModule implements OnModuleInit {
  constructor(private providers: WidgetProviders, private svc: StoreService) {}
  onModuleInit() {
    // the "Products" section: left off the page while there is nothing to show
    this.providers.register(['products'], async (_t, props) => {
      const r = await this.svc.list({ category: props.category || undefined, sort: props.sort, limit: Math.min(Math.max(Number(props.limit) || 8, 1), 24) });
      return r.items.length ? r.items : null;
    });
  }
}
