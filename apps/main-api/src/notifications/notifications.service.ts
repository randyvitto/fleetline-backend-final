import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';
import { Booking } from '../bookings/entities/booking.entity';
import { NotificationType } from '../common/enums';
import { MAIN_CONFIG, MainConfig } from '../config/app.config';
import { NotificationDto } from './dto/notification.dto';
import { Notification } from './entities/notification.entity';
import { notificationText } from './messages';

export interface ReminderRun {
  paymentReminders: number;
  returnReminders: number;
}

/**
 * In-app notifications. At most one per (booking, type), enforced by a partial
 * unique index: inserts use ON CONFLICT DO NOTHING, so the cron, the manual
 * trigger and the payment events can all call notify() without duplicates.
 * "Delivery" is a logged stub (sent_at).
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject(MAIN_CONFIG) private readonly config: MainConfig,
  ) {}

  /** Returns true when a new notification was created (and "delivered"). */
  async notify(bookingId: number, type: NotificationType): Promise<boolean> {
    const booking = await this.dataSource
      .getRepository(Booking)
      .findOne({ where: { id: bookingId }, relations: { car: true }, withDeleted: true });
    if (!booking) return false;
    const { title, message } = notificationText(
      type,
      { ...booking, carName: `${booking.car.brand} ${booking.car.model}` },
      this.config.timezone,
    );
    const rows: { id: number }[] = await this.dataSource.query(
      `INSERT INTO notifications (user_id, booking_id, type, title, message, sent_at)
       VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (booking_id, type) WHERE booking_id IS NOT NULL DO NOTHING
       RETURNING id`,
      [booking.userId, booking.id, type, title, message],
    );
    if (rows.length === 0) return false;
    // Delivery stub: a real app would push/e-mail here. Never log personal data.
    this.logger.log(`[delivered] ${type} #${rows[0].id} for ${booking.bookingCode} to user ${booking.userId}`);
    return true;
  }

  /**
   * Payment reminders for unpaid bookings expiring within PAYMENT_REMINDER_MINUTES,
   * return reminders for rentals due back within RETURN_REMINDER_HOURS.
   */
  async runReminders(): Promise<ReminderRun> {
    const due = (sql: string, params: unknown[]) =>
      this.dataSource.query(sql, params).then((rows: { id: number }[]) => rows.map((r) => r.id));

    const paymentIds = await due(
      `SELECT b.id FROM bookings b
        WHERE b.status = 'pending_payment'
          AND b.payment_expires_at > now()
          AND b.payment_expires_at <= now() + make_interval(mins => $1)
          AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.booking_id = b.id AND n.type = 'payment_reminder')`,
      [this.config.reminders.paymentMinutes],
    );
    const returnIds = await due(
      `SELECT b.id FROM bookings b
        WHERE b.status = 'in_progress'
          AND b.end_date > now()
          AND b.end_date <= now() + make_interval(hours => $1)
          AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.booking_id = b.id AND n.type = 'return_reminder')`,
      [this.config.reminders.returnHours],
    );

    let paymentReminders = 0;
    for (const id of paymentIds) if (await this.notify(id, 'payment_reminder')) paymentReminders++;
    let returnReminders = 0;
    for (const id of returnIds) if (await this.notify(id, 'return_reminder')) returnReminders++;
    return { paymentReminders, returnReminders };
  }

  async list(userId: number, unreadOnly = false): Promise<NotificationDto[]> {
    const rows = await this.dataSource.getRepository(Notification).find({
      where: { userId, ...(unreadOnly ? { readAt: IsNull() } : {}) },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: 100,
    });
    return rows.map(toNotificationDto);
  }

  /** Idempotent: reading twice keeps the first read time. */
  async markRead(userId: number, id: number): Promise<NotificationDto> {
    const repo = this.dataSource.getRepository(Notification);
    const row = await repo.findOneBy({ id, userId });
    if (!row) throw new NotFoundException('Notification not found');
    if (!row.readAt) {
      row.readAt = new Date();
      await repo.save(row);
    }
    return toNotificationDto(row);
  }
}

function toNotificationDto(n: Notification): NotificationDto {
  return {
    id: n.id,
    bookingId: n.bookingId,
    type: n.type,
    title: n.title,
    message: n.message,
    read: n.readAt !== null,
    readAt: n.readAt,
    createdAt: n.createdAt,
  };
}
