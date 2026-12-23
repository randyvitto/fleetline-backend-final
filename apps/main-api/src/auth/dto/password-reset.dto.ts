import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';
import { Normalize } from '../../common/transformers';

/** POST /auth/request-reset-password */
export class RequestPasswordResetDto {
  /** @example "demo@fleetline.test" */
  @Normalize()
  @IsEmail()
  @MaxLength(255)
  email: string;
}

/** POST /auth/reset-password */
export class ResetPasswordDto {
  /** The email the code was requested for (the app keeps it from the request screen). @example "demo@fleetline.test" */
  @Normalize()
  @IsEmail()
  @MaxLength(255)
  email: string;

  /** The 6-digit code from the email; spaces and dashes are ignored. @example "482913" */
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s-]/g, '') : value))
  @IsString()
  @Matches(/^\d{6}$/, { message: 'token must be the 6-digit code from the email' })
  token: string;

  /** 8 to 72 characters (bcrypt limit). @example "new-s3cret-pass" */
  @IsString()
  @Length(8, 72)
  newPassword: string;
}

export class MessageResponseDto {
  message: string;
}
