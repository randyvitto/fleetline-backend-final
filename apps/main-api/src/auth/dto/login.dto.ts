import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { Normalize } from '../../common/transformers';

export class LoginDto {
  /** @example "demo@fleetline.test" */
  @Normalize()
  @IsEmail()
  @MaxLength(255)
  email: string;

  /** @example "demo1234" */
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password: string;
}

export class AdminLoginDto {
  /** @example "operator" */
  @Normalize()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  username: string;

  /** @example "admin123" */
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password: string;
}

/** Same shape as the admin login; credentials are set by an admin. */
export class DriverLoginDto {
  /** @example "agus" */
  @Normalize()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  username: string;

  /** @example "driver123" */
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password: string;
}

export class GoogleLoginDto {
  /** The `credential` (ID token JWT) returned by Google Identity Services in the browser. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  idToken: string;
}

/** POST /auth/admin/login/verify: second step of the admin login. */
export class AdminLoginVerifyDto {
  /** From the `POST /auth/admin/login` response. */
  @IsUUID()
  challengeId: string;

  /** The 6-digit code from the email; spaces and dashes are ignored. @example "482913" */
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s-]/g, '') : value))
  @IsString()
  @Matches(/^\d{6}$/, { message: 'code must be the 6-digit code from the email' })
  code: string;
}
