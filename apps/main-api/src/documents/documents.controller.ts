import { Body, Controller, Get, Post, Query, UploadedFile } from '@nestjs/common';
import { ApiConflictResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator';
import { PhotoUpload } from '../storage/photo-upload.decorator';
import { DocumentsService } from './documents.service';
import { CreateDrivingLicenseDto, DrivingLicenseDto, MyDrivingLicenseDto } from './dto/driving-license.dto';
import { CreateIdentityDocumentDto, IdentityDocumentDto } from './dto/identity-document.dto';
import { ReadinessDto, ReadinessQueryDto } from './dto/readiness.dto';

@ApiTags('me')
@Auth('user')
@Controller('me')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Post('identity-documents')
  @PhotoUpload(CreateIdentityDocumentDto)
  @ApiOperation({
    summary: 'Upload a KTP or passport (multipart, field `photo`)',
    description: 'Replaces your previous active document of the same type. Use fictional data for demos.',
  })
  @ApiConflictResponse({ description: 'Number registered to another account' })
  addIdentityDocument(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateIdentityDocumentDto,
    @UploadedFile() photo: Express.Multer.File | undefined,
  ): Promise<IdentityDocumentDto> {
    return this.documents.addIdentityDocument(auth.id, dto, photo);
  }

  @Get('identity-documents')
  @ApiOperation({ summary: 'Your identity documents (active first)' })
  listIdentityDocuments(@CurrentAuth() auth: AuthContext): Promise<IdentityDocumentDto[]> {
    return this.documents.listIdentityDocuments(auth.id);
  }

  @Post('driving-license')
  @PhotoUpload(CreateDrivingLicenseDto)
  @ApiOperation({
    summary: 'Upload your driving licence / SIM (multipart, field `photo`)',
    description: 'Replaces your previous licence. Needed for self-drive bookings.',
  })
  @ApiConflictResponse({ description: 'Number registered to another account or a driver' })
  addDrivingLicense(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateDrivingLicenseDto,
    @UploadedFile() photo: Express.Multer.File | undefined,
  ): Promise<DrivingLicenseDto> {
    return this.documents.addDrivingLicense(auth.id, dto, photo);
  }

  @Get('driving-license')
  @ApiOperation({ summary: 'Your active driving licence (null if none)' })
  async getDrivingLicense(@CurrentAuth() auth: AuthContext): Promise<MyDrivingLicenseDto> {
    return { drivingLicense: await this.documents.getDrivingLicense(auth.id) };
  }

  @Get('booking-readiness')
  @ApiOperation({
    summary: 'What is still missing before you can book',
    description:
      'Phone number, an active KTP or passport (passport valid until the rental end) and, for self-drive, ' +
      'a driving licence valid until the rental end. Booking returns 422 with the same `missing` list.',
  })
  readiness(@CurrentAuth() auth: AuthContext, @Query() query: ReadinessQueryDto): Promise<ReadinessDto> {
    return this.documents.getReadiness(
      auth.id,
      query.withDriver ?? false,
      query.endDate ? new Date(query.endDate) : new Date(),
    );
  }
}
