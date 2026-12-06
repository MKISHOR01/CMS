import { CanActivate, ExecutionContext, Injectable, NotFoundException, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FeatureKey } from '@cms/shared';
import { FeaturesService } from './features.service';

/** Marks a controller or route as part of a switchable feature. While the feature is off the route answers 404. */
export const Feature = (key: FeatureKey) => SetMetadata('feature', key);

/** Registered globally, so it runs before authentication and also protects public routes. */
@Injectable()
export class FeatureGuard implements CanActivate {
  constructor(private reflector: Reflector, private features: FeaturesService) {}
  async canActivate(ctx: ExecutionContext) {
    const key = this.reflector.getAllAndOverride<FeatureKey | undefined>('feature', [ctx.getHandler(), ctx.getClass()]);
    if (!key) return true;
    if (await this.features.isOn(key)) return true;
    throw new NotFoundException('This feature is turned off');
  }
}
