import { Inject, Injectable, Logger } from '@nestjs/common';
import { MAIN_CONFIG, MainConfig } from '../config/app.config';

const BREVO_SEND_URL = 'https://api.brevo.com/v3/smtp/email';

export interface MailMessage {
  to: string;
  name?: string;
  subject: string;
  text: string;
  html: string;
}

/**
 * Transactional email through the Brevo HTTP API (plain fetch, no SDK).
 * Never throws: a failed send is logged and reported as `false`, so callers
 * can keep their own response unchanged (e.g. no account enumeration).
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(@Inject(MAIN_CONFIG) private readonly config: MainConfig) {}

  get configured(): boolean {
    return !!(this.config.mail.brevoApiKey && this.config.mail.fromEmail);
  }

  async send(message: MailMessage): Promise<boolean> {
    const { brevoApiKey, fromEmail, fromName } = this.config.mail;
    if (!this.configured) {
      this.logger.warn(`Mail not configured (BREVO_API_KEY / MAIL_FROM_EMAIL): "${message.subject}" not sent`);
      return false;
    }
    try {
      const res = await fetch(BREVO_SEND_URL, {
        method: 'POST',
        headers: { 'api-key': brevoApiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          to: [{ email: message.to, ...(message.name ? { name: message.name } : {}) }],
          subject: message.subject,
          htmlContent: message.html,
          textContent: message.text,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        const body = (await res.text()).slice(0, 300);
        this.logger.error(`Brevo rejected "${message.subject}": HTTP ${res.status} ${body}`);
        return false;
      }
      this.logger.log(`Sent "${message.subject}"`);
      return true;
    } catch (err) {
      this.logger.error(`Brevo unreachable for "${message.subject}": ${(err as Error).message}`);
      return false;
    }
  }
}
