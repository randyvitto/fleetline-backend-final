import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiForbiddenResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { StrictRateLimit } from '../common/rate-limit';
import { AuthService } from './auth.service';
import { PasswordResetService } from './password-reset.service';
import {
  AdminAuthResponseDto,
  AdminMfaChallengeDto,
  DriverAuthResponseDto,
  UserAuthResponseDto,
} from './dto/auth-response.dto';
import { AdminLoginDto, AdminLoginVerifyDto, DriverLoginDto, GoogleLoginDto, LoginDto } from './dto/login.dto';
import { MessageResponseDto, RequestPasswordResetDto, ResetPasswordDto } from './dto/password-reset.dto';
import { RegisterDto } from './dto/register.dto';

@ApiTags('auth')
// Every route here accepts a credential guess: stricter per-IP limit (THROTTLE_AUTH_LIMIT) on top of the global one.
@StrictRateLimit()
@ApiTooManyRequestsResponse({ description: 'Too many requests from this IP: wait and retry' })
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly passwordReset: PasswordResetService,
  ) {}

  @Post('register')
  @ApiOperation({ summary: 'Create a customer account with email + password' })
  @ApiConflictResponse({ description: 'Email already registered' })
  register(@Body() dto: RegisterDto): Promise<UserAuthResponseDto> {
    return this.auth.register(dto);
  }

  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Customer login with email + password' })
  @ApiUnauthorizedResponse({ description: 'Invalid email or password' })
  login(@Body() dto: LoginDto): Promise<UserAuthResponseDto> {
    return this.auth.login(dto);
  }

  @Post('google')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Customer login / sign-up with Google',
    description:
      'Send the `credential` from Google Identity Services as `idToken`. Links by Google account, ' +
      'then by verified email, otherwise creates a user (no password, no phone: ask for the phone before booking).',
  })
  @ApiUnauthorizedResponse({ description: 'Invalid Google ID token' })
  @ApiConflictResponse({ description: 'Email belongs to an existing account and Google did not verify it' })
  @ApiServiceUnavailableResponse({ description: 'GOOGLE_CLIENT_ID not configured on the server' })
  google(@Body() dto: GoogleLoginDto): Promise<UserAuthResponseDto> {
    return this.auth.googleLogin(dto.idToken);
  }

  @Post('request-reset-password')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Forgot password: email a 6-digit reset code to a customer',
    description:
      'Always answers 200 with the same message, whether or not the email is registered. ' +
      'The code is valid for PASSWORD_RESET_MINUTES (default 30); a new request replaces the previous code. ' +
      'At most one email per minute per account.',
  })
  requestReset(@Body() dto: RequestPasswordResetDto): Promise<MessageResponseDto> {
    return this.passwordReset.request(dto.email);
  }

  @Post('reset-password')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Set a new password with the email + 6-digit code from the reset email',
    description:
      'Single use; the code closes after 5 wrong tries. Logs the customer out everywhere: ' +
      'tokens issued before the reset get 401. Then log in again.',
  })
  @ApiBadRequestResponse({ description: 'Wrong, used or expired code, too many tries (or a password that is too short)' })
  resetPassword(@Body() dto: ResetPasswordDto): Promise<MessageResponseDto> {
    return this.passwordReset.reset(dto.email, dto.token, dto.newPassword);
  }

  @Post('admin/login')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Admin login step 1: username + password, then a 6-digit code is emailed',
    description:
      'No token yet. Returns a `challengeId`; send it with the emailed code to `POST /auth/admin/login/verify`. ' +
      'The code expires after ADMIN_MFA_MINUTES (default 5) and closes after 5 wrong tries. ' +
      'Without mail configured (dev only) the code is printed in the server log.',
  })
  @ApiUnauthorizedResponse({ description: 'Invalid username or password' })
  @ApiForbiddenResponse({ description: 'The admin account has no email address for the code' })
  adminLogin(@Body() dto: AdminLoginDto): Promise<AdminMfaChallengeDto> {
    return this.auth.adminLogin(dto);
  }

  @Post('admin/login/verify')
  @HttpCode(200)
  @ApiOperation({ summary: 'Admin login step 2: the emailed 6-digit code returns the admin token' })
  @ApiUnauthorizedResponse({ description: 'Wrong, used or expired code, or too many tries' })
  adminLoginVerify(@Body() dto: AdminLoginVerifyDto): Promise<AdminAuthResponseDto> {
    return this.auth.adminLoginVerify(dto);
  }

  @Post('driver/login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Driver login with username + password (credentials set by an admin)' })
  @ApiUnauthorizedResponse({ description: 'Invalid username or password' })
  driverLogin(@Body() dto: DriverLoginDto): Promise<DriverAuthResponseDto> {
    return this.auth.driverLogin(dto);
  }
}
