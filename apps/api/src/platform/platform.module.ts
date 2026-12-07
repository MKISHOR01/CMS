import { Module } from '@nestjs/common';
import { ScreensModule } from '../screens/screens.module';
import { BookingsModule } from '../bookings/bookings.module';
import { StoreModule } from '../store/store.module';
import { TemplatesController } from './templates.controller';
import { TemplatesService } from './templates.service';
/** Platform-level tools that sit above the individual modules. */
@Module({ imports: [ScreensModule, BookingsModule, StoreModule], controllers: [TemplatesController], providers: [TemplatesService] })
export class TemplatesModule {}
