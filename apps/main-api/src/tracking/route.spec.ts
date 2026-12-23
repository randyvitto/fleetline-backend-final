import { JAKARTA_ROUTE, JAKARTA_ROUTES, LOOP_MS, bearingDeg, distanceM, positionAt, routeFor, simulate } from './route';

const square = [
  { lat: 0, lng: 0 },
  { lat: 0, lng: 1 },
  { lat: 1, lng: 1 },
];

describe('distanceM / bearingDeg', () => {
  it('measures about 111 km per degree at the equator', () => {
    expect(distanceM({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeGreaterThan(111_000);
    expect(distanceM({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeLessThan(111_400);
  });

  it('gives compass bearings', () => {
    expect(Math.round(bearingDeg({ lat: 0, lng: 0 }, { lat: 1, lng: 0 }))).toBe(0);
    expect(Math.round(bearingDeg({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }))).toBe(90);
  });
});

describe('positionAt', () => {
  it('starts at the first point and interpolates by distance', () => {
    expect(positionAt(square, 0, 1000).position).toEqual({ lat: 0, lng: 0 });
    // Both legs are ~equal length: a quarter of the loop is halfway along the first leg.
    const q = positionAt(square, 250, 1000);
    expect(q.position.lat).toBeCloseTo(0, 5);
    expect(q.position.lng).toBeCloseTo(0.5, 2);
    expect(q.headingDeg).toBe(90);
    const three = positionAt(square, 750, 1000);
    expect(three.position.lng).toBeCloseTo(1, 5);
    expect(three.position.lat).toBeCloseTo(0.5, 2);
  });

  it('loops', () => {
    expect(positionAt(square, 1250, 1000)).toEqual(positionAt(square, 250, 1000));
    expect(positionAt(square, 1000, 1000).progress).toBe(0);
  });

  it('stays on the Jakarta route', () => {
    for (let t = 0; t < LOOP_MS; t += 7_000) {
      const { position } = positionAt(JAKARTA_ROUTE, t);
      expect(position.lat).toBeGreaterThan(-6.26);
      expect(position.lat).toBeLessThan(-6.17);
      expect(position.lng).toBeGreaterThan(106.79);
      expect(position.lng).toBeLessThan(106.84);
    }
  });
});

describe('simulate', () => {
  const pickedUpAt = new Date('2026-12-12T02:00:00Z');

  it('is null before pickup', () => {
    expect(simulate({ id: 1, status: 'confirmed', pickedUpAt: null, returnedAt: null }, new Date())).toBeNull();
  });

  it('moves while in progress', () => {
    const b = { id: 1, status: 'in_progress', pickedUpAt, returnedAt: null };
    const a = simulate(b, new Date(pickedUpAt.getTime() + 10_000))!;
    const c = simulate(b, new Date(pickedUpAt.getTime() + 40_000))!;
    expect(a.active).toBe(true);
    expect(a.position).not.toEqual(c.position);
  });

  it('freezes at returnedAt once completed', () => {
    const returnedAt = new Date(pickedUpAt.getTime() + 3_600_000);
    const b = { id: 1, status: 'completed', pickedUpAt, returnedAt };
    const later = simulate(b, new Date(returnedAt.getTime() + 999_000))!;
    const muchLater = simulate(b, new Date(returnedAt.getTime() + 5_555_000))!;
    expect(later.active).toBe(false);
    expect(later.at).toEqual(returnedAt);
    expect(later.position).toEqual(muchLater.position);
  });

  it('starts different bookings at different points', () => {
    const now = new Date(pickedUpAt.getTime() + 1_000);
    const one = simulate({ id: 1, status: 'in_progress', pickedUpAt, returnedAt: null }, now)!;
    const two = simulate({ id: 2, status: 'in_progress', pickedUpAt, returnedAt: null }, now)!;
    expect(one.position).not.toEqual(two.position);
  });
});

describe('JAKARTA_ROUTES / routeFor', () => {
  it('has closed loops inside Jakarta', () => {
    expect(JAKARTA_ROUTES.length).toBeGreaterThanOrEqual(5);
    for (const r of JAKARTA_ROUTES) {
      expect(r.points[0]).toEqual(r.points[r.points.length - 1]);
      for (const p of r.points) {
        expect(p.lat).toBeGreaterThan(-6.32);
        expect(p.lat).toBeLessThan(-6.1);
        expect(p.lng).toBeGreaterThan(106.74);
        expect(p.lng).toBeLessThan(106.93);
      }
    }
  });

  it('is stable for a booking id', () => {
    expect(routeFor(42)).toEqual(routeFor(42));
  });

  it('spreads bookings over the routes', () => {
    const names = new Set(Array.from({ length: 40 }, (_, i) => routeFor(i + 1).name));
    expect(names.size).toBeGreaterThanOrEqual(4);
  });

  it('keeps the shared loop untouched when a route is reversed', () => {
    const before = JSON.stringify(JAKARTA_ROUTES);
    for (let id = 1; id <= 20; id++) routeFor(id);
    expect(JSON.stringify(JAKARTA_ROUTES)).toBe(before);
  });

  it('keeps each car on its own loop', () => {
    const pickedUpAt = new Date('2026-12-12T02:00:00Z');
    for (const id of [3, 8, 15]) {
      const route = routeFor(id);
      const lats = route.points.map((p) => p.lat);
      const lngs = route.points.map((p) => p.lng);
      for (let t = 0; t < LOOP_MS; t += 9_000) {
        const sim = simulate({ id, status: 'in_progress', pickedUpAt, returnedAt: null }, new Date(pickedUpAt.getTime() + t))!;
        expect(sim.position.lat).toBeGreaterThanOrEqual(Math.min(...lats) - 1e-6);
        expect(sim.position.lat).toBeLessThanOrEqual(Math.max(...lats) + 1e-6);
        expect(sim.position.lng).toBeGreaterThanOrEqual(Math.min(...lngs) - 1e-6);
        expect(sim.position.lng).toBeLessThanOrEqual(Math.max(...lngs) + 1e-6);
      }
    }
  });
});
