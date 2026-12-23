import { overlapConflict } from '../bookings/booking-conflicts';
import { exclusionViolation, isUniqueViolation } from './db-errors';

// Shape of a TypeORM QueryFailedError wrapping a pg error.
const queryFailed = (code: string, constraint: string) => ({ driverError: { code, constraint } });

describe('db-errors', () => {
  it('detects exclusion violations (23P01) and returns the constraint name', () => {
    expect(exclusionViolation(queryFailed('23P01', 'bookings_no_car_overlap'))).toBe('bookings_no_car_overlap');
    expect(exclusionViolation({ code: '23P01', constraint: 'bookings_no_driver_overlap' })).toBe(
      'bookings_no_driver_overlap',
    );
    expect(exclusionViolation(queryFailed('23505', 'x'))).toBeNull();
    expect(exclusionViolation(new Error('boom'))).toBeNull();
  });

  it('detects unique violations, optionally for one constraint', () => {
    const err = queryFailed('23505', 'bookings_booking_code_key');
    expect(isUniqueViolation(err)).toBe(true);
    expect(isUniqueViolation(err, 'bookings_booking_code_key')).toBe(true);
    expect(isUniqueViolation(err, 'cars_license_plate_key')).toBe(false);
  });
});

describe('overlapConflict', () => {
  it('says whether the car or the driver clashed', () => {
    expect(overlapConflict('bookings_no_car_overlap').getResponse()).toMatchObject({
      statusCode: 409,
      reason: 'car_unavailable',
    });
    expect(overlapConflict('bookings_no_driver_overlap').getResponse()).toMatchObject({
      statusCode: 409,
      reason: 'driver_unavailable',
    });
  });
});
