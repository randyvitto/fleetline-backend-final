import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { PaymentRpcError } from '@app/shared';
import { Observable, throwError } from 'rxjs';

/**
 * Turns HttpExceptions thrown by services into a plain `{ statusCode, message }`
 * error payload over TCP, so main-api can map it back to an HTTP status.
 */
@Catch()
export class RpcErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(RpcErrorFilter.name);

  catch(exception: unknown, _host: ArgumentsHost): Observable<never> {
    let error: PaymentRpcError;
    if (exception instanceof HttpException) {
      const res = exception.getResponse();
      const message =
        typeof res === 'string' ? res : ([] as string[]).concat((res as any).message ?? exception.message).join('; ');
      error = { statusCode: exception.getStatus(), message };
    } else {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
      error = { statusCode: 500, message: 'payment-service internal error' };
    }
    return throwError(() => error);
  }
}
