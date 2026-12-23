import { canTransition } from './payment-status';

describe('canTransition', () => {
  it('lets pending move to any final state', () => {
    expect(canTransition('pending', 'paid')).toBe(true);
    expect(canTransition('pending', 'expired')).toBe(true);
    expect(canTransition('pending', 'failed')).toBe(true);
  });

  it('never moves paid backwards', () => {
    expect(canTransition('paid', 'pending')).toBe(false);
    expect(canTransition('paid', 'expired')).toBe(false);
    expect(canTransition('paid', 'failed')).toBe(false);
  });

  it('lets a late settlement win over our own expiry', () => {
    expect(canTransition('expired', 'paid')).toBe(true);
    expect(canTransition('failed', 'paid')).toBe(true);
  });

  it('does not reopen or shuffle final states', () => {
    expect(canTransition('expired', 'pending')).toBe(false);
    expect(canTransition('expired', 'failed')).toBe(false);
    expect(canTransition('failed', 'expired')).toBe(false);
    expect(canTransition('pending', 'pending')).toBe(false);
  });
});
