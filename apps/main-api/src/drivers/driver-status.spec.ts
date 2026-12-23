import { driverStatusChange } from './driver-status';

describe('driverStatusChange', () => {
  it('available -> off_duty', () => {
    expect(driverStatusChange('available', 'off_duty')).toEqual({ ok: true, status: 'off_duty', changed: true });
  });

  it('off_duty -> available', () => {
    expect(driverStatusChange('off_duty', 'available')).toEqual({ ok: true, status: 'available', changed: true });
  });

  it('same status is a no-op, not an error', () => {
    expect(driverStatusChange('available', 'available')).toEqual({ ok: true, status: 'available', changed: false });
  });

  it('refuses while on a trip (pickup/return own that state)', () => {
    expect(driverStatusChange('on_trip', 'off_duty')).toEqual({ ok: false, reason: 'driver_on_trip' });
    expect(driverStatusChange('on_trip', 'available')).toEqual({ ok: false, reason: 'driver_on_trip' });
  });
});
