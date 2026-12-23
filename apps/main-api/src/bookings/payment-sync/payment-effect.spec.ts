import { paymentEffect } from './payment-effect';

describe('paymentEffect', () => {
  it('confirms a pending booking once paid', () => {
    expect(paymentEffect('pending_payment', 'paid')).toBe('confirm');
  });

  it('expires a pending booking when the payment expired or failed', () => {
    expect(paymentEffect('pending_payment', 'expired')).toBe('expire');
    expect(paymentEffect('pending_payment', 'failed')).toBe('expire');
  });

  it('keeps waiting while the payment is pending', () => {
    expect(paymentEffect('pending_payment', 'pending')).toBe('none');
  });

  it('never resurrects an expired or cancelled booking: late payment needs a manual refund', () => {
    expect(paymentEffect('expired', 'paid')).toBe('manual_refund');
    expect(paymentEffect('cancelled', 'paid')).toBe('manual_refund');
  });

  it('is idempotent: applying again changes nothing', () => {
    expect(paymentEffect('confirmed', 'paid')).toBe('none');
    expect(paymentEffect('in_progress', 'paid')).toBe('none');
    expect(paymentEffect('expired', 'expired')).toBe('none');
    expect(paymentEffect('confirmed', 'expired')).toBe('none');
  });
});
