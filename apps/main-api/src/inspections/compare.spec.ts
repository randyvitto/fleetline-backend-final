import { CAR_ZONES, CarZone } from '../common/enums';
import { MarkLike, compareInspections, zoneStatus } from './compare';

let nextId = 1;
const mark = (zone: CarZone, hasDamage: boolean, at = '2026-12-12T02:00:00Z'): MarkLike => ({
  id: nextId++,
  zone,
  hasDamage,
  damageType: hasDamage ? 'scratch' : null,
  note: null,
  photoUrl: `http://x/${nextId}.jpg`,
  createdAt: new Date(at),
});

describe('zoneStatus', () => {
  it('pre_existing when damage was flagged at pickup, whatever happens at return', () => {
    expect(zoneStatus([mark('driver_door', true)], [])).toBe('pre_existing');
    expect(zoneStatus([mark('driver_door', true)], [mark('driver_door', true)])).toBe('pre_existing');
  });

  it('new_damage when flagged only at return', () => {
    expect(zoneStatus([mark('hood', false)], [mark('hood', true)])).toBe('new_damage');
    expect(zoneStatus([], [mark('hood', true)])).toBe('new_damage');
  });

  it('clear when nothing is flagged', () => {
    expect(zoneStatus([], [])).toBe('clear');
    expect(zoneStatus([mark('roof', false)], [mark('roof', false)])).toBe('clear');
  });
});

describe('compareInspections', () => {
  it('returns every zone with the marks side by side and a summary', () => {
    const pickup = [mark('driver_door', true), mark('hood', false)];
    const ret = [mark('driver_door', true), mark('rear_bumper', true), mark('hood', false)];
    const c = compareInspections(pickup, ret);

    expect(c.zones.map((z) => z.zone)).toEqual([...CAR_ZONES]);
    const z = (name: CarZone) => c.zones.find((x) => x.zone === name)!;
    expect(z('driver_door')).toMatchObject({ status: 'pre_existing' });
    expect(z('driver_door').pickup).toHaveLength(1);
    expect(z('driver_door').return).toHaveLength(1);
    expect(z('rear_bumper').status).toBe('new_damage');
    expect(z('hood').status).toBe('clear');
    expect(c.summary).toEqual({ pre_existing: 1, new_damage: 1, clear: CAR_ZONES.length - 2 });
  });

  it('orders photos of a zone oldest first', () => {
    const later = mark('trunk', false, '2026-12-12T05:00:00Z');
    const earlier = mark('trunk', true, '2026-12-12T01:00:00Z');
    const c = compareInspections([later, earlier], []);
    expect(c.zones.find((z) => z.zone === 'trunk')!.pickup).toEqual([earlier, later]);
  });
});
