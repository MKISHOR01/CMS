import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { LogsService } from '../logs/logs.service';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private logs: LogsService) {}
  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    const req = host.switchToHttp().getRequest();
    const status = e instanceof HttpException ? e.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const body = e instanceof HttpException ? e.getResponse() : { message: 'Internal server error' };
    if (status >= 500) {
      this.logs.write({
        level: 'error', type: 'system', action: `${req.method} ${req.originalUrl}`,
        userEmail: req.user?.email, message: (e as Error)?.message ?? 'error', meta: { stack: (e as Error)?.stack },
      });
    }
    res.status(status).json(typeof body === 'string' ? { statusCode: status, message: body } : body);
  }
}
