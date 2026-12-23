import { HttpException, Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import {
  CreatePaymentRequest,
  PAYMENT_SERVICE,
  PaymentPatterns,
  PaymentRpcError,
  PaymentView,
} from '@app/shared';
import { firstValueFrom, timeout } from 'rxjs';

/** payment-service could not be reached (down, restarting, timeout). */
export class PaymentServiceUnavailableError extends ServiceUnavailableException {
  constructor(detail: string) {
    super(`Payment service unavailable, please retry: ${detail}`);
  }
}

/** refresh may call the Midtrans status API (10 s timeout there). */
const TIMEOUT_MS = { default: 8_000, refresh: 15_000 };

/**
 * main-api side of the TCP contract (client.send). Errors raised by
 * payment-service come back as { statusCode, message } and are rethrown as the
 * matching HttpException; transport failures become PaymentServiceUnavailableError (503).
 */
@Injectable()
export class PaymentClient {
  private readonly logger = new Logger(PaymentClient.name);

  constructor(@Inject(PAYMENT_SERVICE) private readonly client: ClientProxy) {}

  create(req: CreatePaymentRequest): Promise<PaymentView> {
    return this.send(PaymentPatterns.CREATE, req);
  }

  get(orderId: string): Promise<PaymentView> {
    return this.send(PaymentPatterns.GET, { orderId });
  }

  refresh(orderId: string): Promise<PaymentView> {
    return this.send(PaymentPatterns.REFRESH, { orderId }, TIMEOUT_MS.refresh);
  }

  listByBooking(bookingId: number): Promise<PaymentView[]> {
    return this.send(PaymentPatterns.LIST_BY_BOOKING, { bookingId });
  }

  private async send<T>(pattern: string, payload: unknown, ms = TIMEOUT_MS.default): Promise<T> {
    try {
      return await firstValueFrom(this.client.send<T>(pattern, payload).pipe(timeout(ms)));
    } catch (err) {
      const rpc = err as Partial<PaymentRpcError>;
      if (typeof rpc?.statusCode === 'number' && typeof rpc.message === 'string') {
        throw new HttpException(rpc.message, rpc.statusCode);
      }
      const detail = err?.name === 'TimeoutError' ? `no answer within ${ms} ms` : (err?.code ?? err?.message ?? 'unknown');
      this.logger.warn(`${pattern} failed: ${detail}`);
      throw new PaymentServiceUnavailableError(detail);
    }
  }
}
