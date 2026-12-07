import { Global, Injectable, Module } from '@nestjs/common';
/** Fills the `items` of a module's widgets. Return null to leave the widget off the page (for example, its data is missing). */
export type WidgetProvider = (type: string, props: Record<string, any>) => Promise<unknown[] | null>;
/**
 * Modules register here for the widget types they own (see MODULES in shared). The page renderer asks this registry
 * instead of importing every module, so adding a module does not touch the renderer.
 */
@Injectable()
export class WidgetProviders {
  private providers = new Map<string, WidgetProvider>();
  register(types: string[], fn: WidgetProvider) { for (const t of types) this.providers.set(t, fn); }
  async resolve(type: string, props: Record<string, any>) {
    const fn = this.providers.get(type);
    return fn ? fn(type, props) : null;
  }
}
@Global()
@Module({ providers: [WidgetProviders], exports: [WidgetProviders] })
export class PlatformModule {}
