import { Inject, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import { MAIN_CONFIG, MainConfig } from '../../config/app.config';

export interface GoogleIdentity {
  sub: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
}

/** Verifies Google ID tokens (from Google Identity Services) against GOOGLE_CLIENT_ID. */
@Injectable()
export class GoogleVerifierService {
  private readonly logger = new Logger(GoogleVerifierService.name);
  private readonly client = new OAuth2Client();

  constructor(@Inject(MAIN_CONFIG) private readonly config: MainConfig) {}

  async verify(idToken: string): Promise<GoogleIdentity> {
    if (!this.config.googleClientId) {
      throw new ServiceUnavailableException('Google login is not configured (GOOGLE_CLIENT_ID is empty)');
    }
    try {
      // Checks signature, expiry, issuer and that the audience is our client id.
      const ticket = await this.client.verifyIdToken({ idToken, audience: this.config.googleClientId });
      const p = ticket.getPayload();
      if (!p?.sub) throw new Error('payload without sub');
      return { sub: p.sub, email: p.email ?? null, emailVerified: p.email_verified === true, name: p.name ?? null };
    } catch (err) {
      this.logger.warn(`Rejected Google ID token: ${err.message}`);
      throw new UnauthorizedException('Invalid Google ID token');
    }
  }
}
