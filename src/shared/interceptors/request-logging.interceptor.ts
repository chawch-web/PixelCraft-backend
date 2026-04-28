import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor
} from "@nestjs/common";
import { Observable, tap } from "rxjs";

@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(RequestLoggingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<{
      method: string;
      originalUrl?: string;
      url: string;
    }>();

    const startedAt = Date.now();
    const route = request.originalUrl ?? request.url;

    return next.handle().pipe(
      tap({
        next: () => {
          const elapsed = Date.now() - startedAt;
          this.logger.log(`${request.method} ${route} (${elapsed}ms)`);
        },
        error: () => {
          const elapsed = Date.now() - startedAt;
          this.logger.warn(`${request.method} ${route} failed (${elapsed}ms)`);
        }
      })
    );
  }
}
