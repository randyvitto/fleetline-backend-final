import { NOTIFICATION_TYPES } from '../common/enums';
import { formatLocal, notificationText } from './messages';

describe('formatLocal', () => {
  it('formats in the given timezone, 24 h', () => {
    // 02:00 UTC = 09:00 in Jakarta (UTC+7), Saturday.
    expect(formatLocal(new Date('2026-12-12T02:00:00Z'), 'Asia/Jakarta')).toBe('Sat 12 Dec, 09:00');
    // 18:30 UTC Friday = 01:30 Saturday in Jakarta.
    expect(formatLocal(new Date('2026-12-11T18:30:00Z'), 'Asia/Jakarta')).toBe('Sat 12 Dec, 01:30');
    expect(formatLocal(new Date('2026-12-12T00:05:00Z'), 'UTC')).toBe('Sat 12 Dec, 00:05');
  });
});

describe('notificationText', () => {
  const booking = {
    bookingCode: 'FL-7K3Q9M',
    carName: 'Toyota Avanza',
    startDate: new Date('2026-12-12T02:00:00Z'),
    endDate: new Date('2026-12-14T02:00:00Z'),
    paymentExpiresAt: new Date('2026-12-07T07:30:00Z'),
  };

  it('has a title and a message mentioning the booking for every type', () => {
    for (const type of NOTIFICATION_TYPES) {
      const t = notificationText(type, booking, 'Asia/Jakarta');
      expect(t.title.length).toBeGreaterThan(0);
      expect(t.title.length).toBeLessThanOrEqual(150);
      expect(t.message).toContain('FL-7K3Q9M');
    }
  });

  it('shows local times', () => {
    expect(notificationText('payment_reminder', booking, 'Asia/Jakarta').message).toContain('Mon 7 Dec, 14:30');
    expect(notificationText('return_reminder', booking, 'Asia/Jakarta').message).toContain('Mon 14 Dec, 09:00');
  });
});
