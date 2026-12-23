import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { ACTIVE_BOOKING_STATUSES } from '../common/enums';
import { Driver } from './entities/driver.entity';

@Injectable()
export class DriversService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * First active, non-off_duty driver with no overlapping active booking.
   * Pass the transaction's manager when assigning, so the DB exclusion
   * constraint remains the race-safe backstop.
   */
  findAvailableDriver(start: Date, end: Date, manager: EntityManager = this.dataSource.manager): Promise<Driver | null> {
    return manager
      .createQueryBuilder(Driver, 'd')
      .where('d.isActive = true')
      .andWhere(`d.status <> 'off_duty'`)
      .andWhere(
        `NOT EXISTS (
           SELECT 1 FROM bookings b
            WHERE b.driver_id = d.id
              AND b.status IN (:...activeStatuses)
              AND tstzrange(b.start_date, b.end_date, '[)')
                  && tstzrange(CAST(:start AS timestamptz), CAST(:end AS timestamptz), '[)'))`,
        { activeStatuses: ACTIVE_BOOKING_STATUSES, start: start.toISOString(), end: end.toISOString() },
      )
      .orderBy('d.id', 'ASC')
      .getOne();
  }
}
