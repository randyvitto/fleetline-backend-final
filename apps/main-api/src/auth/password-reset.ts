import { createHash, randomInt } from 'node:crypto';

/** Wrong guesses allowed per code; the code is closed on the last one. */
export const MAX_CODE_ATTEMPTS = 5;

/** A 6-digit code (leading zeros kept): shown in the email, typed into the app, never stored. */
export function newResetCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

/**
 * What is stored and compared: sha256 hex of "<userId>:<code>". Salting with
 * the user id means two users with the same code never share a hash.
 */
export function hashResetCode(userId: number, code: string): string {
  return createHash('sha256').update(`${userId}:${code}`).digest('hex');
}

/**
 * true when a JWT issued at `iatSeconds` predates the last password change.
 * Compared in whole seconds (JWT iat precision), so a login in the same
 * second as the change still works.
 */
export function tokenRejectedByPasswordChange(iatSeconds: number | undefined, changedAt: Date | null): boolean {
  if (!changedAt) return false;
  if (iatSeconds === undefined) return true;
  return Math.floor(changedAt.getTime() / 1000) > iatSeconds;
}

/** Subject, text and HTML of the reset email (Indonesian first, English below). */
export function resetEmail(name: string, code: string, minutes: number): { subject: string; text: string; html: string } {
  // No code in the subject: MailService logs subjects.
  const subject = 'Kode reset password FleetLine';
  const text = [
    `Halo ${name},`,
    '',
    'Kami menerima permintaan untuk mengatur ulang password akun FleetLine kamu.',
    `Masukkan kode ini di aplikasi dalam ${minutes} menit:`,
    '',
    `    ${code}`,
    '',
    'Jangan bagikan kode ini ke siapa pun, termasuk yang mengaku dari FleetLine.',
    'Kalau kamu tidak meminta ini, abaikan email ini. Password kamu tidak berubah.',
    '',
    '---',
    `We received a request to reset your FleetLine password. Enter the code above in the app within ${minutes} minutes.`,
    'Do not share this code with anyone. If you did not ask for this, ignore this email.',
  ].join('\n');
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#222;max-width:520px">
<p>Halo ${esc(name)},</p>
<p>Kami menerima permintaan untuk mengatur ulang password akun FleetLine kamu. Masukkan kode ini di aplikasi dalam ${minutes} menit:</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:8px;font-family:'Courier New',monospace;background:#f2f4f7;padding:14px 20px;border-radius:8px;display:inline-block">${esc(code)}</p>
<p style="font-size:13px;color:#555">Jangan bagikan kode ini ke siapa pun, termasuk yang mengaku dari FleetLine. Kalau kamu tidak meminta ini, abaikan email ini. Password kamu tidak berubah.</p>
<hr><p style="font-size:12px;color:#777">We received a request to reset your FleetLine password. Enter the code above in the app within ${minutes} minutes. Do not share it with anyone. If you did not ask for this, ignore this email.</p>
</body></html>`;
  return { subject, text, html };
}
