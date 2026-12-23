import { ApiProperty } from '@nestjs/swagger';

export class QuoteLineDto {
  @ApiProperty({ enum: ['rental', 'driver_fee', 'deposit'] })
  id: 'rental' | 'driver_fee' | 'deposit';
  /** e.g. "Rental (2 days)", "Refundable deposit" */
  label: string;
  /** Integer IDR. */
  amount: number;
  /** true only for the deposit line. */
  refundable: boolean;
}

/** Price breakdown for one car and period. All amounts integer IDR. */
export class QuoteDto {
  days: number;
  withDriver: boolean;
  dailyPrice: number;
  /** dailyPrice x days (the car only; the maxBudget filter compares against this). */
  rentalAmount: number;
  /** DRIVER_DAILY_FEE x days when withDriver, else 0 */
  driverFee: number;
  /** Refundable, shown separately. */
  depositAmount: number;
  /** rentalAmount + driverFee (what the period costs, excluding the refundable deposit). */
  rentalTotal: number;
  /** rentalTotal + depositAmount */
  totalDue: number;
  /** Display lines: rental, optional driver fee, refundable deposit. */
  lines: QuoteLineDto[];
}
