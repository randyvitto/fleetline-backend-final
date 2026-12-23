import { randomInt } from 'node:crypto';

/** No 0/O, 1/I/L: easy to read out loud at the booth or type from a receipt. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LENGTH = 6;

/**
 * "FL-7K3Q9M". Also the Midtrans order_id of the booking payment (extensions
 * use "<code>-X<id>"), so it stays within [A-Za-z0-9-] and well under 50 chars.
 */
export function generateBookingCode(rand: (max: number) => number = randomInt): string {
  let code = '';
  for (let i = 0; i < LENGTH; i++) code += ALPHABET[rand(ALPHABET.length)];
  return `FL-${code}`;
}
