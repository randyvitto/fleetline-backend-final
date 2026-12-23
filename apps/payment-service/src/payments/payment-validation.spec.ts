import { CreatePaymentRequest } from '@app/shared';
import { validateCreatePaymentRequest } from './payment-validation';

const valid: CreatePaymentRequest = {
  orderId: 'FL-7K3Q9M',
  bookingId: 12,
  purpose: 'booking',
  items: [
    { id: 'rental', name: 'Rental 2 days', price: 450000, quantity: 2 },
    { id: 'deposit', name: 'Refundable deposit', price: 1000000, quantity: 1 },
  ],
  customer: { firstName: 'Demo', email: 'demo@fleetline.test' },
};

describe('validateCreatePaymentRequest', () => {
  it('accepts a well-formed request', () => {
    expect(validateCreatePaymentRequest(valid)).toEqual([]);
  });

  it('rejects bad order ids, purposes and booking ids', () => {
    const errors = validateCreatePaymentRequest({
      ...valid,
      orderId: 'bad id!',
      purpose: 'tip' as never,
      bookingId: 0,
    });
    expect(errors).toHaveLength(3);
  });

  it('rejects empty, fractional or zero-total items', () => {
    expect(validateCreatePaymentRequest({ ...valid, items: [] })).toHaveLength(1);
    expect(
      validateCreatePaymentRequest({ ...valid, items: [{ id: 'x', name: 'x', price: 1.5, quantity: 1 }] }),
    ).toHaveLength(1);
    expect(
      validateCreatePaymentRequest({ ...valid, items: [{ id: 'x', name: 'x', price: 0, quantity: 1 }] }),
    ).toEqual(['total amount must be > 0']);
  });

  it('handles a missing body', () => {
    expect(validateCreatePaymentRequest(undefined)).toEqual(['request body is required']);
  });
});
