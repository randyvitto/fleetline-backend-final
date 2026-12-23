import { evaluateReadiness, ReadinessInput } from './readiness';

const ready: ReadinessInput = {
  phoneNumber: '+6281200000001',
  identityDocuments: [{ type: 'ktp', expiryDate: null, isActive: true }],
  drivingLicenses: [{ expiryDate: '2029-12-05', isActive: true }],
  withDriver: false,
  rentalEndDate: '2026-12-07',
};
const codes = (input: ReadinessInput) => evaluateReadiness(input).map((i) => i.code);

describe('evaluateReadiness', () => {
  it('passes with phone, KTP and a valid licence', () => {
    expect(codes(ready)).toEqual([]);
  });

  it('lists everything that is missing at once', () => {
    expect(codes({ ...ready, phoneNumber: null, identityDocuments: [], drivingLicenses: [] })).toEqual([
      'PHONE_NUMBER_MISSING',
      'IDENTITY_DOCUMENT_MISSING',
      'DRIVING_LICENSE_MISSING',
    ]);
    expect(codes({ ...ready, phoneNumber: '   ' })).toEqual(['PHONE_NUMBER_MISSING']);
  });

  it('does not need a licence when booking with a driver', () => {
    expect(codes({ ...ready, withDriver: true, drivingLicenses: [] })).toEqual([]);
  });

  it('accepts a passport valid through the rental end, rejects one expiring before', () => {
    const passport = (expiryDate: string) => ({
      ...ready,
      identityDocuments: [{ type: 'passport' as const, expiryDate, isActive: true }],
    });
    expect(codes(passport('2026-12-07'))).toEqual([]); // expires on the last day: still valid
    expect(codes(passport('2026-12-06'))).toEqual(['PASSPORT_EXPIRED']);
  });

  it('flags a licence that expires before the rental end', () => {
    expect(codes({ ...ready, drivingLicenses: [{ expiryDate: '2026-12-06', isActive: true }] })).toEqual([
      'DRIVING_LICENSE_EXPIRED',
    ]);
  });

  it('ignores inactive documents', () => {
    expect(
      codes({
        ...ready,
        identityDocuments: [{ type: 'ktp', expiryDate: null, isActive: false }],
        drivingLicenses: [{ expiryDate: '2029-01-01', isActive: false }],
      }),
    ).toEqual(['IDENTITY_DOCUMENT_MISSING', 'DRIVING_LICENSE_MISSING']);
  });
});
