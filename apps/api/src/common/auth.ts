import { CanActivate, createParamDecorator, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { PermissionKey, Role } from '@cms/shared';

export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);
/** Allow users granted ANY of these tabs. @Perm() with no keys opens a route to every signed-in user. */
export const Perm = (...keys: PermissionKey[]) => SetMetadata('perms', keys);
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().user,
);

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}

/**
 * Both checks must pass when both are present. super_admin always passes (it holds every permission).
 * Routes with neither decorator allow any authenticated user.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}
  canActivate(ctx: ExecutionContext) {
    const roles = this.reflector.getAllAndOverride<Role[]>('roles', [ctx.getHandler(), ctx.getClass()]);
    const perms = this.reflector.getAllAndOverride<PermissionKey[]>('perms', [ctx.getHandler(), ctx.getClass()]);
    const user = ctx.switchToHttp().getRequest().user;
    if (!user) return false;
    if (roles?.length && !(user.role === 'super_admin' || roles.includes(user.role))) return false;
    if (perms?.length && !perms.some((p) => (user.permissions as string[] | undefined)?.includes(p))) return false;
    return true;
  }
}
