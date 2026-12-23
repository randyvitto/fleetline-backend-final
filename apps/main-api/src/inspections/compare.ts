import { CAR_ZONES, CarZone, DamageType } from '../common/enums';

/** The fields of an inspection mark the comparison needs. */
export interface MarkLike {
  id: number;
  zone: CarZone;
  hasDamage: boolean;
  damageType: DamageType | null;
  note: string | null;
  photoUrl: string;
  createdAt: Date;
}

/**
 * pre_existing: damage was flagged at pickup (the renter is not liable for it).
 * new_damage: damage flagged only at return.
 * clear: no damage flagged on either side.
 */
export type ZoneStatus = 'pre_existing' | 'new_damage' | 'clear';

export interface ZoneComparison<M extends MarkLike = MarkLike> {
  zone: CarZone;
  status: ZoneStatus;
  pickup: M[];
  return: M[];
}

export interface Comparison<M extends MarkLike = MarkLike> {
  /** Every zone of the car outline, in outline order, so a frontend can colour all of them. */
  zones: ZoneComparison<M>[];
  summary: Record<ZoneStatus, number>;
}

export function zoneStatus(pickup: MarkLike[], ret: MarkLike[]): ZoneStatus {
  if (pickup.some((m) => m.hasDamage)) return 'pre_existing';
  if (ret.some((m) => m.hasDamage)) return 'new_damage';
  return 'clear';
}

/** Side-by-side pickup vs return marks per zone, oldest photo first. */
export function compareInspections<M extends MarkLike>(pickupMarks: M[], returnMarks: M[]): Comparison<M> {
  const byZone = (marks: M[], zone: CarZone) =>
    marks.filter((m) => m.zone === zone).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id);

  const zones = CAR_ZONES.map((zone) => {
    const pickup = byZone(pickupMarks, zone);
    const ret = byZone(returnMarks, zone);
    return { zone, status: zoneStatus(pickup, ret), pickup, return: ret };
  });
  const summary: Record<ZoneStatus, number> = { pre_existing: 0, new_damage: 0, clear: 0 };
  for (const z of zones) summary[z.status]++;
  return { zones, summary };
}
