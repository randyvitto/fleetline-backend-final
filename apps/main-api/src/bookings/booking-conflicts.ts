import { ConflictException } from '@nestjs/common';

/** Maps the exclusion constraint that fired to a 409 saying whether the car or the driver clashed. */
export function overlapConflict(constraint: string): ConflictException {
  return constraint === 'bookings_no_driver_overlap'
    ? new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        reason: 'driver_unavailable',
        message: 'The assigned driver was just booked for these dates. Please try again.',
      })
    : new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        reason: 'car_unavailable',
        message: 'This car was just booked for these dates. Pick other dates or another car.',
      });
}
