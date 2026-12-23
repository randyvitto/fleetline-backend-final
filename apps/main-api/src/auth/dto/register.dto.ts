import { IsEmail, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { Normalize, Trim } from '../../common/transformers';

export const PHONE_PATTERN = /^\+?[0-9]{8,15}$/;
/** Spaces, dashes, dots and brackets are dropped: "+62 812-0000-0001" -> "+6281200000001". */
export const normalizePhone = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.replace(/[\s\-.()]/g, '') || undefined : value;

export class RegisterDto {
  /** @example "Rina Setiawan" */
  @Trim()
  @IsString()
  @Length(2, 100)
  name: string;

  /** @example "rina@example.com" */
  @Normalize()
  @IsEmail()
  @MaxLength(255)
  email: string;

  /** 8 to 72 characters (bcrypt limit). @example "s3cret-pass" */
  @IsString()
  @Length(8, 72)
  password: string;

  /** Optional at sign-up, required before booking. @example "+6281234567890" */
  @IsOptional()
  @Transform(normalizePhone)
  @Matches(PHONE_PATTERN, { message: 'phoneNumber must be 8-15 digits, optionally starting with +' })
  phoneNumber?: string;
}
