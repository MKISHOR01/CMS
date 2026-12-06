import { Global, Module } from '@nestjs/common';
import { MasterController } from './master.controller';
import { MasterService } from './master.service';

@Global()
@Module({ controllers: [MasterController], providers: [MasterService], exports: [MasterService] })
export class MasterModule {}
