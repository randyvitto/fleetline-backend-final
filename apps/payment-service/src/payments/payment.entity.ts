import {
  PAYMENT_ENVIRONMENTS,
  PAYMENT_PURPOSES,
  PAYMENT_STATUSES,
  PaymentEnvironment,
  PaymentItem,
  PaymentPurpose,
  PaymentReceipt,
  PaymentStatus,
} from '@app/shared';
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** One Midtrans order. Lives in the payment database (fleetline_payment). */
@Entity('payments')
export class Payment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 50, unique: true })
  orderId: string;

  /** main-api booking id (other database, so no FK). */
  @Column({ type: 'int' })
  bookingId: number;

  @Column({ type: 'enum', enum: PAYMENT_PURPOSES, enumName: 'payment_purpose' })
  purpose: PaymentPurpose;

  /** Integer IDR, equals the sum of items. */
  @Column({ type: 'int' })
  amount: number;

  @Column({ type: 'jsonb' })
  items: PaymentItem[];

  @Column({ type: 'enum', enum: PAYMENT_STATUSES, enumName: 'payment_status', default: 'pending' })
  status: PaymentStatus;

  @Column({ type: 'varchar', nullable: true })
  snapToken: string | null;

  @Column({ type: 'varchar', nullable: true })
  redirectUrl: string | null;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  paymentType: string | null;

  @Column({ type: 'varchar', nullable: true })
  transactionId: string | null;

  @Column({ type: 'jsonb', nullable: true })
  receipt: PaymentReceipt | null;

  @Column({ type: 'jsonb', nullable: true })
  lastNotification: Record<string, unknown> | null;

  @Column({ type: 'enum', enum: PAYMENT_ENVIRONMENTS, enumName: 'payment_environment' })
  environment: PaymentEnvironment;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
