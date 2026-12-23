import { IsOptional, IsString, Length, Matches } from 'class-validator';
import { Transform } from 'class-transformer';
import { normalizePhone, PHONE_PATTERN } from '../../auth/dto/register.dto';
import { Trim } from '../../common/transformers';

/** Email is not editable (it identifies the account and its Google link). */
export class UpdateProfileDto {
  /** @example "Rina Setiawan" */
  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 100)
  name?: string;

  /** Required before booking. @example "+6281234567890" */
  @IsOptional()
  @Transform(normalizePhone)
  @Matches(PHONE_PATTERN, { message: 'phoneNumber must be 8-15 digits, optionally starting with +' })
  phoneNumber?: string;
}
