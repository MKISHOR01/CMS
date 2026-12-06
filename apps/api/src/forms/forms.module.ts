import { Global, Module } from '@nestjs/common';
import { FormNotifier } from './forms.notifier';
import { FormsController } from './forms.controller';

@Global()
@Module({ controllers: [FormsController], providers: [FormNotifier], exports: [FormNotifier] })
export class FormsModule {}
