import { createHash } from 'node:crypto';
import {
  computeSignature,
  grossAmount,
  isValidOrderId,
  mapMidtransStatus,
  toSnapItems,
  verifySignature,
} from './midtrans.utils';

const SERVER_KEY = 'SB-Mid-server-TEST_KEY';

describe('Midtrans signature', () => {
  const base = { order_id: 'FL-ABC123', status_code: '200', gross_amount: '1450000.00' };

  it('matches SHA512(order_id + status_code + gross_amount + serverKey)', () => {
    const expected = createHash('sha512')
      .update('FL-ABC123' + '200' + '1450000.00' + SERVER_KEY)
      .digest('hex');
    expect(computeSignature('FL-ABC123', '200', '1450000.00', SERVER_KEY)).toBe(expected);
  });

  it('accepts a correctly signed notification', () => {
    const signature_key = computeSignature(base.order_id, base.status_code, base.gross_amount, SERVER_KEY);
    expect(verifySignature({ ...base, signature_key }, SERVER_KEY)).toBe(true);
  });

  it('uses gross_amount exactly as sent ("1450000.00" is not "1450000")', () => {
    const signature_key = computeSignature(base.order_id, base.status_code, '1450000', SERVER_KEY);
    expect(verifySignature({ ...base, signature_key }, SERVER_KEY)).toBe(false);
  });

  it('rejects a tampered status_code', () => {
    const signature_key = computeSignature(base.order_id, base.status_code, base.gross_amount, SERVER_KEY);
    expect(verifySignature({ ...base, status_code: '201', signature_key }, SERVER_KEY)).toBe(false);
  });

  it('rejects a wrong server key, missing signature or empty key', () => {
    const signature_key = computeSignature(base.order_id, base.status_code, base.gross_amount, 'other');
    expect(verifySignature({ ...base, signature_key }, SERVER_KEY)).toBe(false);
    expect(verifySignature(base, SERVER_KEY)).toBe(false);
    const ok = computeSignature(base.order_id, base.status_code, base.gross_amount, '');
    expect(verifySignature({ ...base, signature_key: ok }, '')).toBe(false);
  });

  it('accepts a separate signature secret key next to the server key', () => {
    const signature_key = computeSignature(base.order_id, base.status_code, base.gross_amount, 'sig-secret');
    expect(verifySignature({ ...base, signature_key }, ['sig-secret', SERVER_KEY])).toBe(true);
    expect(verifySignature({ ...base, signature_key }, ['', SERVER_KEY])).toBe(false);
    const byServerKey = computeSignature(base.order_id, base.status_code, base.gross_amount, SERVER_KEY);
    expect(verifySignature({ ...base, signature_key: byServerKey }, ['sig-secret', SERVER_KEY])).toBe(true);
    expect(verifySignature({ ...base, signature_key: byServerKey }, ['', ''])).toBe(false);
  });
});

describe('mapMidtransStatus', () => {
  it.each([
    ['settlement', undefined, 'paid'],
    ['capture', 'accept', 'paid'],
    ['capture', undefined, 'paid'],
    ['capture', 'challenge', 'pending'],
    ['capture', 'deny', 'failed'],
    ['pending', undefined, 'pending'],
    ['expire', undefined, 'expired'],
    ['deny', undefined, 'failed'],
    ['cancel', undefined, 'failed'],
    ['failure', undefined, 'failed'],
    ['refund', undefined, null],
    ['partial_refund', undefined, null],
    ['chargeback', undefined, null],
    ['something_new', undefined, null],
    [undefined, undefined, null],
  ])('%s / fraud=%s -> %s', (status, fraud, expected) => {
    expect(mapMidtransStatus(status, fraud)).toBe(expected);
  });
});

describe('order id and items', () => {
  it('validates Midtrans order_id rules', () => {
    expect(isValidOrderId('FL-7K3Q9M-X12')).toBe(true);
    expect(isValidOrderId('a.b_c~d-1')).toBe(true);
    expect(isValidOrderId('x'.repeat(50))).toBe(true);
    expect(isValidOrderId('x'.repeat(51))).toBe(false);
    expect(isValidOrderId('has space')).toBe(false);
    expect(isValidOrderId('')).toBe(false);
    expect(isValidOrderId(42)).toBe(false);
  });

  it('sums gross amount and truncates names to 50 chars', () => {
    const items = [
      { id: 'rental', name: 'R'.repeat(60), price: 450000, quantity: 2 },
      { id: 'deposit', name: 'Refundable deposit', price: 1000000, quantity: 1 },
    ];
    expect(grossAmount(items)).toBe(1900000);
    expect(toSnapItems(items)[0].name).toHaveLength(50);
  });
});
