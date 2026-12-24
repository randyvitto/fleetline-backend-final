import { ApiProperty } from '@nestjs/swagger';
import { DRIVER_STATUSES, DriverStatus } from '../../common/enums';
import { UserProfileDto } from '../../users/dto/user-profile.dto';

export class AdminProfileDto {
  id: number;
  username: string;
  name: string;
  role: 'super_admin' | 'operator';
}

class TokenDto {
  /** Send as `Authorization: Bearer <accessToken>`. */
  accessToken: string;
  tokenType: 'Bearer';
  /** e.g. "7d" */
  expiresIn: string;
}

export class UserAuthResponseDto extends TokenDto {
  user: UserProfileDto;
  /** true when this request created the account (Google sign-up). */
  isNewUser: boolean;
}

export class AdminAuthResponseDto extends TokenDto {
  admin: AdminProfileDto;
}

export class DriverProfileDto {
  id: number;
  username: string;
  name: string;
  @ApiProperty({ enum: DRIVER_STATUSES })
  status: DriverStatus;
}

export class DriverAuthResponseDto extends TokenDto {
  driver: DriverProfileDto;
}

/** Step 1 of the admin login: password accepted, code emailed. No token yet. */
export class AdminMfaChallengeDto {
  mfaRequired: true;
  /** Send back with the code to `POST /auth/admin/login/verify`. */
  challengeId: string;
  /** Masked address the code was sent to, e.g. "o*******@fleetline.test". */
  sentTo: string;
  expiresInMinutes: number;
}
