import { Module } from '@nestjs/common';
import { ScreensController } from './screens.controller';
import { ScreensService } from './screens.service';
import { ApprovalsController } from './approvals.controller';
import { ApprovalsService } from './approvals.service';

@Module({ controllers: [ScreensController, ApprovalsController], providers: [ScreensService, ApprovalsService], exports: [ScreensService] })
export class ScreensModule {}
