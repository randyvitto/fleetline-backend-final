import { ApiProperty } from '@nestjs/swagger';
import { IsISO8601, Matches } from 'class-validator';
import { CountryCode, DATE_ONLY, DocumentNumber } from './document-fields';

/** multipart/form-data body of POST /me/driving-license (and the admin driver licence). */
export class CreateDrivingLicenseDto {
  /** SIM number; kept as text (may start with 0). @example "000000000001" */
  @DocumentNumber()
  @Matches(/^[A-Z0-9]{5,20}$/, { message: 'number must be 5-20 letters or digits' })
  number: string;

  /** @example "ID" */
  @CountryCode()
  @Matches(/^[A-Z]{2}$/, { message: 'issuingCountry must be a 2-letter country code' })
  issuingCountry: string = 'ID';

  /** 'YYYY-MM-DD' @example "2024-01-15" */
  @Matches(DATE_ONLY, { message: 'issueDate must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  issueDate: string;

  /** 'YYYY-MM-DD' @example "2029-01-15" */
  @Matches(DATE_ONLY, { message: 'expiryDate must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  expiryDate: string;

  @ApiProperty({ type: 'string', format: 'binary', description: 'Photo of the licence (JPEG/PNG/WebP, max 5 MB)' })
  photo?: unknown;
}

export class DrivingLicenseDto {
  id: number;
  number: string;
  issuingCountry: string;
  photoUrl: string;
  issueDate: string;
  expiryDate: string;
  isActive: boolean;
  createdAt: Date;
}

/** GET /me/driving-license: `drivingLicense` is null until one is uploaded. */
export class MyDrivingLicenseDto {
  drivingLicense: DrivingLicenseDto | null;
}
