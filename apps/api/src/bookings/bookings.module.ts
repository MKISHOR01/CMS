import { Module, OnModuleInit } from '@nestjs/common';
import { WidgetProviders } from '../platform/widget-providers';
import { BookingsAdminController, BookingsCustomerController, BookingsPublicController } from './bookings.controller';
import { BookingsService } from './bookings.service';
@Module({ controllers: [BookingsPublicController, BookingsCustomerController, BookingsAdminController], providers: [BookingsService], exports: [BookingsService] })
export class BookingsModule implements OnModuleInit {
  constructor(private providers: WidgetProviders, private svc: BookingsService) {}
  onModuleInit() {
    // the "Bookable services" section; left off the page while there is nothing to book
    this.providers.register(['bookableServices'], async (_t, props) => {
      const items = await this.svc.publicServices(Math.min(Math.max(Number(props.limit) || 8, 1), 24));
      return items.length ? items : null;
    });
  }
}
