import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Booking } from '../bookings/entities/booking.entity';
import { BookingExtension } from '../bookings/entities/booking-extension.entity';
import { isUniqueViolation } from '../common/db-errors';
import { BookingStatus, InspectionType } from '../common/enums';
import { Driver } from '../drivers/entities/driver.entity';
import { StorageService } from '../storage/storage.service';
import { compareInspections } from './compare';
import {
  AddMarkDto,
  BookingInspectionsDto,
  CompleteReturnDto,
  InspectionComparisonDto,
  InspectionDto,
  MarkDto,
} from './dto/inspection.dto';
import { InspectionMark } from './entities/inspection-mark.entity';
import { Inspection } from './entities/inspection.entity';

/** The booking status each handover step needs. */
const REQUIRED_STATUS: Record<InspectionType, BookingStatus> = { pickup: 'confirmed', return: 'in_progress' };

/**
 * Handover: the operator starts a pickup (or return) inspection, adds one
 * dated photo per zone tapped on the car outline, then completes it.
 * Completing pickup starts the rental; completing return ends it with the
 * deposit decision. Compare puts pickup and return photos side by side.
 */
@Injectable()
export class InspectionsService {
  private readonly logger = new Logger(InspectionsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly storage: StorageService,
  ) {}

  // ----------------------------------------------------------------- start

  /** Idempotent: returns the open inspection of that type if one was already started. */
  async start(adminId: number, bookingId: number, type: InspectionType, notes?: string): Promise<InspectionDto> {
    const booking = await this.booking(bookingId);
    assertStatus(booking, type);
    const repo = this.dataSource.getRepository(Inspection);

    let inspection = await repo.findOneBy({ bookingId, type });
    if (inspection?.completedAt) throw new ConflictException(`The ${type} inspection is already completed`);
    if (!inspection) {
      try {
        inspection = await repo.save(repo.create({ bookingId, type, performedByAdminId: adminId, notes: notes ?? null }));
        this.logger.log(`${type} inspection ${inspection.id} started for ${booking.bookingCode} by admin ${adminId}`);
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
        inspection = await repo.findOneByOrFail({ bookingId, type }); // started concurrently
      }
    } else if (notes !== undefined) {
      inspection.notes = notes;
      await repo.save(inspection);
    }
    return this.inspectionDto(inspection.id);
  }

  // ------------------------------------------------------------------ marks

  async addMark(inspectionId: number, dto: AddMarkDto, photo: Express.Multer.File | undefined): Promise<MarkDto> {
    const inspection = await this.dataSource
      .getRepository(Inspection)
      .findOne({ where: { id: inspectionId }, relations: { booking: true } });
    if (!inspection) throw new NotFoundException('Inspection not found');
    if (inspection.completedAt) throw new ConflictException(`This ${inspection.type} inspection is already completed`);
    assertStatus(inspection.booking, inspection.type);

    // Upload first (validates the photo, 400/413/415), then record the mark.
    const { url } = await this.storage.upload(photo, `inspections`);
    const hasDamage = dto.hasDamage ?? false;
    const repo = this.dataSource.getRepository(InspectionMark);
    const mark = await repo.save(
      repo.create({
        inspectionId,
        zone: dto.zone,
        hasDamage,
        damageType: hasDamage ? (dto.damageType ?? null) : null,
        note: dto.note || null,
        photoUrl: url,
      }),
    );
    return toMarkDto(mark);
  }

  // -------------------------------------------------------------- complete

  /** confirmed -> in_progress: picked_up_at, driver on_trip. Needs at least one photo. */
  async completePickup(bookingId: number, notes?: string): Promise<void> {
    await this.dataSource.transaction(async (m) => {
      const booking = await this.lockBooking(m, bookingId);
      assertStatus(booking, 'pickup');
      const inspection = await this.openInspectionWithMarks(m, bookingId, 'pickup');

      const now = new Date();
      inspection.completedAt = now;
      if (notes !== undefined) inspection.notes = notes;
      await m.save(inspection);
      booking.status = 'in_progress';
      booking.pickedUpAt = now;
      await m.save(booking);
      if (booking.driverId) await m.update(Driver, { id: booking.driverId }, { status: 'on_trip' });
      this.logger.log(`Booking ${booking.bookingCode} picked up`);
    });
  }

  /**
   * in_progress -> completed: returned_at, deposit decision recorded (refund is
   * not automated), driver available. Needs a return inspection with at least
   * one photo, and no unpaid extension.
   */
  async completeReturn(bookingId: number, dto: CompleteReturnDto): Promise<void> {
    await this.dataSource.transaction(async (m) => {
      const booking = await this.lockBooking(m, bookingId);
      assertStatus(booking, 'return');
      const pendingExtension = await m.findOneBy(BookingExtension, { bookingId, status: 'pending_payment' });
      if (pendingExtension) {
        throw new ConflictException({
          statusCode: 409,
          error: 'Conflict',
          reason: 'extension_pending',
          orderId: pendingExtension.orderId,
          message: 'This booking has an unpaid extension. Have it paid (or let it expire) before completing the return.',
        });
      }
      const inspection = await this.openInspectionWithMarks(m, bookingId, 'return');

      const now = new Date();
      inspection.completedAt = now;
      if (dto.notes !== undefined) inspection.notes = dto.notes;
      await m.save(inspection);
      booking.status = 'completed';
      booking.returnedAt = now;
      booking.depositStatus = dto.depositDecision === 'refund' ? 'refunded' : 'withheld';
      booking.depositNote = dto.depositNote || null;
      await m.save(booking);
      if (booking.driverId) await m.update(Driver, { id: booking.driverId }, { status: 'available' });
      this.logger.log(`Booking ${booking.bookingCode} returned, deposit ${booking.depositStatus}`);
    });
  }

  // ------------------------------------------------------------------- read

  async forBooking(booking: Pick<Booking, 'id' | 'bookingCode'>): Promise<BookingInspectionsDto> {
    const inspections = await this.dataSource.getRepository(Inspection).findBy({ bookingId: booking.id });
    const dto = async (type: InspectionType) => {
      const found = inspections.find((i) => i.type === type);
      return found ? this.inspectionDto(found.id) : null;
    };
    return { bookingId: booking.id, bookingCode: booking.bookingCode, pickup: await dto('pickup'), return: await dto('return') };
  }

  async compare(booking: Pick<Booking, 'id' | 'bookingCode'>): Promise<InspectionComparisonDto> {
    const { pickup, return: ret } = await this.forBooking(booking);
    // compareInspections works on entity-like marks (createdAt); MarkDto calls it takenAt.
    const asLike = (marks: MarkDto[] = []) => marks.map((mk) => ({ ...mk, createdAt: mk.takenAt }));
    const c = compareInspections(asLike(pickup?.marks), asLike(ret?.marks));
    const strip = (marks: ReturnType<typeof asLike>): MarkDto[] => marks.map(({ createdAt: _c, ...mk }) => mk);
    return {
      bookingId: booking.id,
      bookingCode: booking.bookingCode,
      pickupCompletedAt: pickup?.completedAt ?? null,
      returnCompletedAt: ret?.completedAt ?? null,
      zones: c.zones.map((z) => ({ zone: z.zone, status: z.status, pickup: strip(z.pickup), return: strip(z.return) })),
      summary: c.summary,
    };
  }

  // --------------------------------------------------------------- helpers

  private async booking(id: number): Promise<Booking> {
    const booking = await this.dataSource.getRepository(Booking).findOneBy({ id });
    if (!booking) throw new NotFoundException('Booking not found');
    return booking;
  }

  private async lockBooking(m: EntityManager, id: number): Promise<Booking> {
    const booking = await m.findOne(Booking, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!booking) throw new NotFoundException('Booking not found');
    return booking;
  }

  private async openInspectionWithMarks(m: EntityManager, bookingId: number, type: InspectionType): Promise<Inspection> {
    const inspection = await m.findOne(Inspection, { where: { bookingId, type }, lock: { mode: 'pessimistic_write' } });
    if (!inspection) {
      throw new ConflictException(`Start the ${type} inspection first (POST /admin/bookings/${bookingId}/inspections/${type})`);
    }
    if (inspection.completedAt) throw new ConflictException(`The ${type} inspection is already completed`);
    if ((await m.countBy(InspectionMark, { inspectionId: inspection.id })) === 0) {
      throw new ConflictException(`Add at least one photo to the ${type} inspection before completing it`);
    }
    return inspection;
  }

  private async inspectionDto(id: number): Promise<InspectionDto> {
    const inspection = await this.dataSource
      .getRepository(Inspection)
      .findOneOrFail({ where: { id }, relations: { performedByAdmin: true } });
    const marks = await this.dataSource
      .getRepository(InspectionMark)
      .find({ where: { inspectionId: id }, order: { createdAt: 'ASC', id: 'ASC' } });
    return {
      id: inspection.id,
      bookingId: inspection.bookingId,
      type: inspection.type,
      performedBy: { id: inspection.performedByAdmin.id, name: inspection.performedByAdmin.name },
      notes: inspection.notes,
      completedAt: inspection.completedAt,
      createdAt: inspection.createdAt,
      marks: marks.map(toMarkDto),
    };
  }
}

function assertStatus(booking: Booking, type: InspectionType): void {
  const required = REQUIRED_STATUS[type];
  if (booking.status === required) return;
  throw new ConflictException(
    `${type === 'pickup' ? 'Pickup' : 'Return'} needs a booking that is ${required.replace('_', ' ')}; ` +
      `${booking.bookingCode} is ${booking.status.replace('_', ' ')}`,
  );
}

function toMarkDto(m: InspectionMark): MarkDto {
  return {
    id: m.id,
    zone: m.zone,
    hasDamage: m.hasDamage,
    damageType: m.damageType,
    note: m.note,
    photoUrl: m.photoUrl,
    takenAt: m.createdAt,
  };
}
