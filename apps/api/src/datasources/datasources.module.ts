import { Global, Module } from '@nestjs/common';
import { DataSourcesController } from './datasources.controller';
import { DataSourcesService } from './datasources.service';

@Global()
@Module({ controllers: [DataSourcesController], providers: [DataSourcesService], exports: [DataSourcesService] })
export class DataSourcesModule {}
