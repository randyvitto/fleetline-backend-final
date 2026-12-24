import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * Stored and compared: sha256 hex of "<challengeId>:<code>". The random
 * challenge id salts the hash, so equal codes never share a hash.
 */
export function hashAdminCode(challengeId: string, code: string): string {
  return createHash('sha256').update(`${challengeId}:${code}`).digest('hex');
}

/** Constant-time comparison of two hex hashes. */
export function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** "operator@fleetline.test" -> "o*******@fleetline.test": tells the admin where to look without exposing the address. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return '***';
  return `${email[0]}${'*'.repeat(Math.max(3, at - 1))}${email.slice(at)}`;
}

/** Subject, text and HTML of the admin sign-in code email. */
export function adminCodeEmail(name: string, code: string, minutes: number): { subject: string; text: string; html: string } {
  // No code in the subject: MailService logs subjects.
  const subject = 'FleetLine admin sign-in code';
  const text = [
    `Hello ${name},`,
    '',
    `Your FleetLine admin sign-in code is: ${code}`,
    `It expires in ${minutes} minutes and works once.`,
    '',
    'If you did not just try to sign in, someone knows your password: change it and tell the system administrator.',
  ].join('\n');
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#222;max-width:520px">
<p>Hello ${esc(name)},</p>
<p>Your FleetLine admin sign-in code is:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p>
<p>It expires in ${minutes} minutes and works once.</p>
<p style="color:#666">If you did not just try to sign in, someone knows your password: change it and tell the system administrator.</p>
</body></html>`;
  return { subject, text, html };
}
