import { Global, Module, OnModuleInit } from '@nestjs/common';
import { WidgetProviders } from '../platform/widget-providers';
import { DataModelsController, PublicRecordsController, RecordsController } from './records.controller';
import { RecordsService } from './records.service';
@Global()
@Module({ controllers: [DataModelsController, RecordsController, PublicRecordsController], providers: [RecordsService], exports: [RecordsService] })
export class RecordsModule implements OnModuleInit {
  constructor(private providers: WidgetProviders, private records: RecordsService) {}
  onModuleInit() {
    // the "dataList" section: records of one collection, newest or in the order the team set
    this.providers.register(['dataList'], async (_type, props) => {
      const r = await this.records.publicList(String(props.model ?? ''), { limit: Math.min(Math.max(Number(props.limit) || 6, 1), 24), sort: props.sort });
      return r ? r.items : null;
    });
  }
}
