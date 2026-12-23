import { Inject, Injectable, Logger } from '@nestjs/common';
import { PaymentCustomer, PaymentEnvironment, PaymentItem } from '@app/shared';
import { PAYMENT_CONFIG, PaymentConfig } from '../config/payment.config';
import { grossAmount, MidtransTransaction, toSnapItems } from './midtrans.utils';

export interface SnapTransactionResult {
  token: string;
  redirectUrl: string;
}

export interface CreateSnapInput {
  orderId: string;
  items: PaymentItem[];
  customer?: PaymentCustomer;
  expiryMinutes: number;
}

/** Raised when Midtrans cannot be reached or answers with an error. */
export class MidtransError extends Error {
  constructor(
    message: string,
    readonly httpStatus?: number,
  ) {
    super(message);
  }
}

const REQUEST_TIMEOUT_MS = 10_000;

/**
 * Thin Midtrans Snap + Core status API client over built-in fetch.
 * With MIDTRANS_MOCK=true it never touches the network.
 */
@Injectable()
export class MidtransClient {
  private readonly logger = new Logger(MidtransClient.name);

  constructor(@Inject(PAYMENT_CONFIG) private readonly config: PaymentConfig) {}

  get isMock(): boolean {
    return this.config.midtrans.mock;
  }

  get environment(): PaymentEnvironment {
    if (this.config.midtrans.mock) return 'mock';
    return this.config.midtrans.isProduction ? 'production' : 'sandbox';
  }

  async createTransaction(input: CreateSnapInput): Promise<SnapTransactionResult> {
    if (this.isMock) {
      return {
        token: `mock-${input.orderId}`,
        redirectUrl: `${this.config.publicUrl}/mock/${encodeURIComponent(input.orderId)}`,
      };
    }

    const body = {
      transaction_details: { order_id: input.orderId, gross_amount: grossAmount(input.items) },
      item_details: toSnapItems(input.items),
      customer_details: input.customer
        ? {
            first_name: input.customer.firstName.slice(0, 255),
            email: input.customer.email,
            ...(input.customer.phone ? { phone: input.customer.phone } : {}),
          }
        : undefined,
      expiry: { unit: 'minute', duration: input.expiryMinutes },
    };

    const res = await this.request(this.config.midtrans.snapUrl, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as {
      token?: string;
      redirect_url?: string;
      error_messages?: string[];
    };
    if (!res.ok || !json.token || !json.redirect_url) {
      const detail = json.error_messages?.join('; ') ?? `HTTP ${res.status}`;
      throw new MidtransError(`Snap create failed: ${detail}`, res.status);
    }
    return { token: json.token, redirectUrl: json.redirect_url };
  }

  /**
   * GET /v2/{order_id}/status. Returns null when Midtrans does not know the
   * order yet (HTTP 404 or status_code "404" in the body): the customer has
   * not picked a payment method in Snap, so it is still pending.
   */
  async getStatus(orderId: string): Promise<MidtransTransaction | null> {
    if (this.isMock) {
      throw new MidtransError('getStatus is not available in mock mode');
    }
    const url = `${this.config.midtrans.apiBaseUrl}/v2/${encodeURIComponent(orderId)}/status`;
    const res = await this.request(url, { method: 'GET' });
    if (res.status === 404) return null;
    const json = (await res.json().catch(() => null)) as MidtransTransaction | null;
    if (!json) throw new MidtransError(`Status API returned no JSON (HTTP ${res.status})`, res.status);
    if (json.status_code === '404') return null;
    if (!res.ok || !json.transaction_status) {
      throw new MidtransError(
        `Status API error: ${json.status_code} ${json.status_message ?? ''}`.trim(),
        res.status,
      );
    }
    return json;
  }

  private async request(url: string, init: RequestInit): Promise<Response> {
    if (!this.config.midtrans.serverKey) {
      throw new MidtransError('MIDTRANS_SERVER_KEY is not set (or set MIDTRANS_MOCK=true)');
    }
    const auth = Buffer.from(`${this.config.midtrans.serverKey}:`).toString('base64');
    try {
      return await fetch(url, {
        ...init,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Basic ${auth}`,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      // Never log the key or headers; the URL is safe.
      this.logger.warn(`Midtrans request failed: ${init.method} ${url}: ${err.message}`);
      throw new MidtransError(`Midtrans unreachable: ${err.message}`);
    }
  }
}
