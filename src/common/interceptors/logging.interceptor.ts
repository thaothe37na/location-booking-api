import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { Request, Response } from 'express';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(LoggingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const ctx = context.switchToHttp();
    const request = ctx.getRequest<Request>();
    const { method, url } = request;
    const now = Date.now();

    if (['POST', 'PUT', 'PATCH'].includes(method)) {
      this.logger.log(`--> ${method} ${url} ${JSON.stringify(request.body)}`);
    } else {
      this.logger.log(`--> ${method} ${url}`);
    }

    return next.handle().pipe(
      tap({
        next: () => {
          const response = ctx.getResponse<Response>();
          const duration = Date.now() - now;
          this.logger.log(
            `<-- ${method} ${url} ${response.statusCode} (${duration}ms)`,
          );
        },
        error: (err: Error) => {
          const duration = Date.now() - now;
          this.logger.error(
            `<-- ${method} ${url} ${err.message} (${duration}ms)`,
          );
        },
      }),
    );
  }
}
