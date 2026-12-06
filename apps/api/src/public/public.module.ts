import { Module } from '@nestjs/common';
import { PublicController } from './public.controller';
import { PublicScreenService } from './public-screen.service';
import { PublicFormsController } from './public-forms.controller';

@Module({ controllers: [PublicController, PublicFormsController],
  providers: [PublicScreenService],
  exports: [PublicScreenService] })
export class PublicModule {}
