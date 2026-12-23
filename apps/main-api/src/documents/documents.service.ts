import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager, Not } from 'typeorm';
import { localDate } from '../bookings/pricing/rental-period';
import { isUniqueViolation } from '../common/db-errors';
import { MAIN_CONFIG, MainConfig } from '../config/app.config';
import { StorageService } from '../storage/storage.service';
import { User } from '../users/entities/user.entity';
import { CreateDrivingLicenseDto, DrivingLicenseDto } from './dto/driving-license.dto';
import { CreateIdentityDocumentDto, IdentityDocumentDto } from './dto/identity-document.dto';
import { ReadinessDto } from './dto/readiness.dto';
import { DrivingLicense } from './entities/driving-license.entity';
import { IdentityDocument } from './entities/identity-document.entity';
import { evaluateReadiness } from './readiness';

/**
 * Customer paperwork. Uploading a new document of a kind deactivates the
 * previous one, so exactly one KTP/passport/licence counts at a time.
 * Document numbers are never logged.
 */
@Injectable()
export class DocumentsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly storage: StorageService,
    @Inject(MAIN_CONFIG) private readonly config: MainConfig,
  ) {}

  private today(): string {
    return localDate(new Date(), this.config.timezone);
  }

  // ------------------------------------------------- identity documents

  async listIdentityDocuments(userId: number): Promise<IdentityDocumentDto[]> {
    const docs = await this.dataSource
      .getRepository(IdentityDocument)
      .find({ where: { userId }, order: { isActive: 'DESC', createdAt: 'DESC' } });
    return docs.map(toIdentityDto);
  }

  async addIdentityDocument(
    userId: number,
    dto: CreateIdentityDocumentDto,
    photo: Express.Multer.File | undefined,
  ): Promise<IdentityDocumentDto> {
    const expiryDate = dto.type === 'ktp' ? null : (dto.expiryDate ?? null);
    if (dto.type === 'passport' && !expiryDate) throw new BadRequestException('expiryDate is required for a passport');
    if (expiryDate && expiryDate < this.today()) throw new BadRequestException('This document has already expired');
    if (dto.type === 'ktp' && dto.issuingCountry === 'ID' && !/^\d{16}$/.test(dto.number)) {
      throw new BadRequestException('A KTP number (NIK) has 16 digits');
    }

    const repo = this.dataSource.getRepository(IdentityDocument);
    const existing = await repo.findOne({ where: { type: dto.type, number: dto.number }, withDeleted: true });
    if (existing && existing.userId !== userId) {
      throw new ConflictException('This document number is already registered to another account');
    }

    const { url } = await this.storage.upload(photo, 'identity-documents');
    const saved = await this.saveExclusive(async (m) => {
      await m.update(
        IdentityDocument,
        { userId, type: dto.type, isActive: true, ...(existing ? { id: Not(existing.id) } : {}) },
        { isActive: false },
      );
      return m.save(
        m.create(IdentityDocument, {
          ...existing,
          userId,
          type: dto.type,
          number: dto.number,
          issuingCountry: dto.issuingCountry,
          photoUrl: url,
          expiryDate,
          isActive: true,
          deletedAt: null,
        }),
      );
    }, 'identity_documents_type_number_key');
    return toIdentityDto(saved);
  }

  // ---------------------------------------------------- driving licence

  async getDrivingLicense(userId: number): Promise<DrivingLicenseDto | null> {
    const license = await this.dataSource
      .getRepository(DrivingLicense)
      .findOne({ where: { userId, isActive: true }, order: { createdAt: 'DESC' } });
    return license ? toLicenseDto(license) : null;
  }

  addDrivingLicense(
    userId: number,
    dto: CreateDrivingLicenseDto,
    photo: Express.Multer.File | undefined,
  ): Promise<DrivingLicenseDto> {
    return this.saveLicense({ userId, driverId: null }, dto, photo);
  }

  /** Admin: licence of a company driver (POST /admin/drivers/:id/license). */
  addDriverLicense(
    driverId: number,
    dto: CreateDrivingLicenseDto,
    photo: Express.Multer.File | undefined,
  ): Promise<DrivingLicenseDto> {
    return this.saveLicense({ userId: null, driverId }, dto, photo);
  }

  /** Exactly one of userId / driverId is set (DB CHECK). The new licence becomes the owner's active one. */
  private async saveLicense(
    owner: { userId: number; driverId: null } | { userId: null; driverId: number },
    dto: CreateDrivingLicenseDto,
    photo: Express.Multer.File | undefined,
  ): Promise<DrivingLicenseDto> {
    this.validateLicenseDates(dto);
    const repo = this.dataSource.getRepository(DrivingLicense);
    const existing = await repo.findOne({
      where: { issuingCountry: dto.issuingCountry, number: dto.number },
      withDeleted: true,
    });
    if (existing && (existing.userId !== owner.userId || existing.driverId !== owner.driverId)) {
      throw new ConflictException('This licence number is already registered to another account or driver');
    }
    const ownerWhere = owner.userId !== null ? { userId: owner.userId } : { driverId: owner.driverId };

    const { url } = await this.storage.upload(photo, 'driving-licenses');
    const saved = await this.saveExclusive(async (m) => {
      await m.update(
        DrivingLicense,
        { ...ownerWhere, isActive: true, ...(existing ? { id: Not(existing.id) } : {}) },
        { isActive: false },
      );
      return m.save(
        m.create(DrivingLicense, {
          ...existing,
          userId: owner.userId,
          driverId: owner.driverId,
          number: dto.number,
          issuingCountry: dto.issuingCountry,
          photoUrl: url,
          issueDate: dto.issueDate,
          expiryDate: dto.expiryDate,
          isActive: true,
          deletedAt: null,
        }),
      );
    }, 'driving_licenses_issuing_country_number_key');
    return toLicenseDto(saved);
  }

  /** Shared with the admin driver-licence endpoint. */
  validateLicenseDates(dto: Pick<CreateDrivingLicenseDto, 'issueDate' | 'expiryDate'>): void {
    const today = this.today();
    if (dto.issueDate > today) throw new BadRequestException('issueDate cannot be in the future');
    if (dto.expiryDate <= dto.issueDate) throw new BadRequestException('expiryDate must be after issueDate');
    if (dto.expiryDate < today) throw new BadRequestException('This licence has already expired');
  }

  // ---------------------------------------------------------- readiness

  async getReadiness(userId: number, withDriver: boolean, rentalEnd: Date = new Date()): Promise<ReadinessDto> {
    const rentalEndDate = localDate(rentalEnd, this.config.timezone);
    const [user, identityDocuments, drivingLicenses] = await Promise.all([
      this.dataSource.getRepository(User).findOne({ where: { id: userId } }),
      this.dataSource.getRepository(IdentityDocument).find({ where: { userId, isActive: true } }),
      this.dataSource.getRepository(DrivingLicense).find({ where: { userId, isActive: true } }),
    ]);
    const missing = evaluateReadiness({
      phoneNumber: user?.phoneNumber ?? null,
      identityDocuments,
      drivingLicenses,
      withDriver,
      rentalEndDate,
    });
    return { ready: missing.length === 0, withDriver, checkedThrough: rentalEndDate, missing };
  }

  /** Throws 422 with the list of what is missing. Used before creating a booking. */
  async assertReadyToBook(userId: number, withDriver: boolean, rentalEnd: Date): Promise<void> {
    const readiness = await this.getReadiness(userId, withDriver, rentalEnd);
    if (!readiness.ready) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: 'Complete your profile and documents before booking',
        missing: readiness.missing,
      });
    }
  }

  // ------------------------------------------------------------ helpers

  /** Runs the deactivate-then-save in one transaction; maps a lost race on the unique key to 409. */
  private async saveExclusive<T>(work: (m: EntityManager) => Promise<T>, uniqueKey: string): Promise<T> {
    try {
      return await this.dataSource.transaction(work);
    } catch (err) {
      if (isUniqueViolation(err, uniqueKey)) throw new ConflictException('This document number is already registered');
      throw err;
    }
  }
}

function toIdentityDto(d: IdentityDocument): IdentityDocumentDto {
  return {
    id: d.id,
    type: d.type,
    number: d.number,
    issuingCountry: d.issuingCountry,
    photoUrl: d.photoUrl,
    expiryDate: d.expiryDate,
    isActive: d.isActive,
    createdAt: d.createdAt,
  };
}

export function toLicenseDto(l: DrivingLicense): DrivingLicenseDto {
  return {
    id: l.id,
    number: l.number,
    issuingCountry: l.issuingCountry,
    photoUrl: l.photoUrl,
    issueDate: l.issueDate,
    expiryDate: l.expiryDate,
    isActive: l.isActive,
    createdAt: l.createdAt,
  };
}
