import { Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';

/** Admin CRUD on customer accounts (separate from UsersModule, which AuthModule depends on). */
@Module({
  imports: [DocumentsModule],
  controllers: [AdminUsersController],
  providers: [AdminUsersService],
})
export class AdminUsersModule {}
