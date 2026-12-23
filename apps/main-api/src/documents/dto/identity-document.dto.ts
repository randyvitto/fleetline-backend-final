import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional, Matches } from 'class-validator';
import { IDENTITY_DOCUMENT_TYPES, IdentityDocumentType } from '../../common/enums';
import { CountryCode, DATE_ONLY, DocumentNumber } from './document-fields';

/** multipart/form-data body of POST /me/identity-documents. */
export class CreateIdentityDocumentDto {
  /** KTP (Indonesian ID card) or passport. */
  @IsIn(IDENTITY_DOCUMENT_TYPES)
  type: IdentityDocumentType;

  /** KTP: 16-digit NIK. Spaces and dashes are ignored. @example "3171000000000001" */
  @DocumentNumber()
  @Matches(/^[A-Z0-9]{5,20}$/, { message: 'number must be 5-20 letters or digits' })
  number: string;

  /** ISO country code of the issuer, default "ID". @example "ID" */
  @CountryCode()
  @Matches(/^[A-Z]{2}$/, { message: 'issuingCountry must be a 2-letter country code' })
  issuingCountry: string = 'ID';

  /** Required for passports ('YYYY-MM-DD'); ignored for KTP (no expiry). @example "2031-05-20" */
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'expiryDate must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  expiryDate?: string;

  @ApiProperty({ type: 'string', format: 'binary', description: 'Photo of the document (JPEG/PNG/WebP, max 5 MB)' })
  photo?: unknown;
}

export class IdentityDocumentDto {
  id: number;
  type: IdentityDocumentType;
  number: string;
  issuingCountry: string;
  photoUrl: string;
  /** 'YYYY-MM-DD'; null for KTP. */
  expiryDate: string | null;
  /** Only the latest document of each type is active. */
  isActive: boolean;
  createdAt: Date;
}
