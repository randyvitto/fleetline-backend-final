import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { CAR_ZONES, CarZone, DAMAGE_TYPES, DamageType } from '../../common/enums';
import { Inspection } from './inspection.entity';

/** One dated photo of one zone of the car outline. created_at is the proof. */
@Entity('inspection_marks')
export class InspectionMark {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  inspectionId: number;

  @ManyToOne(() => Inspection, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'inspection_id' })
  inspection: Inspection;

  @Column({ type: 'enum', enum: CAR_ZONES, enumName: 'car_zone' })
  zone: CarZone;

  @Column({ type: 'boolean', default: false })
  hasDamage: boolean;

  @Column({ type: 'enum', enum: DAMAGE_TYPES, enumName: 'damage_type', nullable: true })
  damageType: DamageType | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'varchar', length: 500 })
  photoUrl: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
