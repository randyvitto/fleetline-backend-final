import { extensionEffect } from './extension-effect';

describe('extensionEffect', () => {
  it('marks a pending extension paid', () => {
    expect(extensionEffect('pending_payment', 'paid')).toBe('mark_paid');
  });

  it('reverts a pending extension whose payment expired or failed', () => {
    expect(extensionEffect('pending_payment', 'expired')).toBe('revert');
    expect(extensionEffect('pending_payment', 'failed')).toBe('revert');
  });

  it('never re-applies a reverted extension: late payment needs a manual refund', () => {
    expect(extensionEffect('expired', 'paid')).toBe('manual_refund');
  });

  it('is idempotent', () => {
    expect(extensionEffect('pending_payment', 'pending')).toBe('none');
    expect(extensionEffect('paid', 'paid')).toBe('none');
    expect(extensionEffect('expired', 'expired')).toBe('none');
    expect(extensionEffect('paid', 'expired')).toBe('none');
  });
});
