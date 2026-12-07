import { Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AuditInterceptor } from './common/audit.interceptor';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { PrismaModule } from './prisma/prisma.service';
import { MailModule } from './mail/mail.service';
import { LogsModule } from './logs/logs.module';
import { SettingsModule } from './settings/settings.module';
import { DataSourcesModule } from './datasources/datasources.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { ScreensModule } from './screens/screens.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { PushModule } from './push/push.module';
import { IntegrationsModule } from './integrations/integrations.service';
import { FeaturesModule } from './features/features.module';
import { StorageModule } from './storage/storage.service';
import { BootstrapModule } from './common/bootstrap.service';
import { ShopModule } from './shop/shop.module';
import { PlatformModule } from './platform/widget-providers';
import { TemplatesModule } from './platform/platform.module';
import { RecordsModule } from './records/records.module';
import { AccountsModule } from './accounts/accounts.module';
import { BookingsModule } from './bookings/bookings.module';
import { StoreModule } from './store/store.module';
import { MasterModule } from './master/master.module';
import { FormsModule } from './forms/forms.module';
import { PublicModule } from './public/public.module';
import { UploadsController } from './uploads/uploads.controller';

@Module({
  imports: [PrismaModule, PlatformModule, TemplatesModule, LogsModule, IntegrationsModule, FeaturesModule, MailModule, StorageModule, BootstrapModule, SettingsModule, DataSourcesModule, AuthModule, UsersModule, ScreensModule, FormsModule, ShopModule, MasterModule, AnalyticsModule, PushModule, PublicModule, RecordsModule, AccountsModule, BookingsModule, StoreModule],
  controllers: [UploadsController],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
