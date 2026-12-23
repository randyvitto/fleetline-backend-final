/** Pure "paperwork before booking" rules (assertReadyToBook / GET /me/booking-readiness). */

export type ReadinessCode =
  | 'PHONE_NUMBER_MISSING'
  | 'IDENTITY_DOCUMENT_MISSING'
  | 'PASSPORT_EXPIRED'
  | 'DRIVING_LICENSE_MISSING'
  | 'DRIVING_LICENSE_EXPIRED';

export interface ReadinessIssue {
  code: ReadinessCode;
  message: string;
}

export interface ReadinessInput {
  phoneNumber: string | null;
  identityDocuments: { type: 'ktp' | 'passport'; expiryDate: string | null; isActive: boolean }[];
  drivingLicenses: { expiryDate: string; isActive: boolean }[];
  withDriver: boolean;
  /** Last calendar day of the rental, 'YYYY-MM-DD' in the app timezone. */
  rentalEndDate: string;
}

/** Documents must stay valid through the rental end (dates compare as 'YYYY-MM-DD' strings). */
export function evaluateReadiness(input: ReadinessInput): ReadinessIssue[] {
  const issues: ReadinessIssue[] = [];
  const validThrough = (expiry: string | null) => expiry === null || expiry >= input.rentalEndDate;

  if (!input.phoneNumber?.trim()) {
    issues.push({ code: 'PHONE_NUMBER_MISSING', message: 'Add a phone number to your profile.' });
  }

  const ids = input.identityDocuments.filter((d) => d.isActive);
  const hasValidId = ids.some((d) => d.type === 'ktp' || (d.expiryDate !== null && validThrough(d.expiryDate)));
  if (!hasValidId) {
    issues.push(
      ids.some((d) => d.type === 'passport')
        ? {
            code: 'PASSPORT_EXPIRED',
            message: `Your passport expires before the rental ends (${input.rentalEndDate}). Upload a valid passport or a KTP.`,
          }
        : { code: 'IDENTITY_DOCUMENT_MISSING', message: 'Upload an identity document (KTP or passport).' },
    );
  }

  if (!input.withDriver) {
    const licenses = input.drivingLicenses.filter((l) => l.isActive);
    if (!licenses.some((l) => validThrough(l.expiryDate))) {
      issues.push(
        licenses.length
          ? {
              code: 'DRIVING_LICENSE_EXPIRED',
              message: `Your driving licence expires before the rental ends (${input.rentalEndDate}). Upload a valid licence or book with a driver.`,
            }
          : {
              code: 'DRIVING_LICENSE_MISSING',
              message: 'Upload a driving licence (SIM), or book with a driver.',
            },
      );
    }
  }
  return issues;
}
