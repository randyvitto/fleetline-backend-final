import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtModuleOptions } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Admin } from '../admins/entities/admin.entity';
import { MAIN_CONFIG, MainConfig } from '../config/app.config';
import { Driver } from '../drivers/entities/driver.entity';
import { User } from '../users/entities/user.entity';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { AdminMfaService } from './admin-mfa.service';
import { AdminLoginChallenge } from './entities/admin-login-challenge.entity';
import { OAuthAccount } from './entities/oauth-account.entity';
import { PasswordResetToken } from './entities/password-reset-token.entity';
import { PasswordResetService } from './password-reset.service';
import { GoogleVerifierService } from './google/google-verifier.service';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([User, Admin, Driver, OAuthAccount, PasswordResetToken, AdminLoginChallenge]),
    UsersModule,
    JwtModule.registerAsync({
      inject: [MAIN_CONFIG],
      useFactory: (config: MainConfig): JwtModuleOptions => ({
        secret: config.jwt.secret,
        signOptions: { expiresIn: config.jwt.expiresIn as NonNullable<JwtModuleOptions['signOptions']>['expiresIn'] },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, PasswordResetService, AdminMfaService, GoogleVerifierService, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AuthModule {}
