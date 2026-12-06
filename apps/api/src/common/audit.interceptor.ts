import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { LogsService } from '../logs/logs.service';

/** Writes an audit log for every mutating request (and all requests when settings.logRequests). */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private logs: LogsService) {}
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<any> {
    const req = ctx.switchToHttp().getRequest();
    const mutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
    const started = Date.now();
    return next.handle().pipe(
      tap(async () => {
        const settings = await this.logs.getSettings();
        if (!mutating && !settings.logRequests) return;
        if (req.originalUrl.includes('/auth/login') || req.originalUrl.includes('/public/')) return; // public form posts are not admin actions
        this.logs.write({
          level: 'info', type: mutating ? 'audit' : 'request',
          action: `${req.method} ${req.route?.path ?? req.originalUrl}`,
          userEmail: req.user?.email,
          message: `${req.method} ${req.originalUrl} (${Date.now() - started}ms)`,
        });
      }),
    );
  }
}
