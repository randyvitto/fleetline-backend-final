import type { NotificationType } from '../common/enums';

/** "Sat 12 Dec, 09:00" in the app timezone (Asia/Jakarta by default). */
export function formatLocal(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('weekday')} ${get('day')} ${get('month')}, ${get('hour')}:${get('minute')}`;
}

export interface MessageInput {
  bookingCode: string;
  carName: string;
  startDate: Date;
  endDate: Date;
  paymentExpiresAt: Date | null;
}

/** Title and text of each notification type. Times are shown in the app timezone. */
export function notificationText(
  type: NotificationType,
  b: MessageInput,
  timeZone: string,
): { title: string; message: string } {
  const at = (d: Date | null) => (d ? formatLocal(d, timeZone) : 'soon');
  switch (type) {
    case 'payment_reminder':
      return {
        title: 'Complete your payment',
        message:
          `Your booking ${b.bookingCode} (${b.carName}) is waiting for payment. Pay before ${at(b.paymentExpiresAt)}, ` +
          'otherwise the booking expires and the car is released.',
      };
    case 'payment_expired':
      return {
        title: 'Booking expired',
        message: `The payment window for ${b.bookingCode} (${b.carName}) has closed, so the booking expired. You can book again.`,
      };
    case 'booking_confirmed':
      return {
        title: 'Booking confirmed',
        message:
          `Payment received. ${b.carName} is yours from ${at(b.startDate)} to ${at(b.endDate)} (${b.bookingCode}). ` +
          'The deposit is held and returned after the handover check.',
      };
    case 'return_reminder':
      return {
        title: 'Return reminder',
        message: `Please return ${b.carName} (${b.bookingCode}) by ${at(b.endDate)}. Need more time? Extend the booking in the app.`,
      };
  }
}
