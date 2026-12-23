import { generateBookingCode } from './booking-code';

describe('generateBookingCode', () => {
  it('produces FL- plus 6 unambiguous characters', () => {
    for (let i = 0; i < 200; i++) {
      expect(generateBookingCode()).toMatch(/^FL-[A-HJKMNP-Z2-9]{6}$/);
    }
  });

  it('is a valid Midtrans order id, also with an extension suffix', () => {
    const code = generateBookingCode();
    expect(`${code}-X123`).toMatch(/^[A-Za-z0-9\-_~.]{1,50}$/);
  });

  it('is deterministic for a given random source', () => {
    expect(generateBookingCode(() => 0)).toBe('FL-AAAAAA');
  });
});
