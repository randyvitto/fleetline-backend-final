/**
 * Simulated tracking: no GPS, no table. A car that has been picked up moves
 * along one of several hard-coded loops in Jakarta, one lap every LOOP_MS,
 * computed from picked_up_at. Each booking gets a pseudo-random but stable
 * loop, direction and starting point (derived from its id), so polling never
 * makes a car jump. Clearly labelled as demo data in every response.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

export const SIMULATED_LABEL = 'Simulated route - demo data';
export const LOOP_MS = 120_000;

export interface SimRoute {
  name: string;
  /** A closed loop: the last point equals the first. */
  points: readonly LatLng[];
}

const loop = (...pts: [number, number][]): LatLng[] => [...pts, pts[0]].map(([lat, lng]) => ({ lat, lng }));

/** Rough loops through different parts of Jakarta (waypoints, not road-snapped). */
export const JAKARTA_ROUTES: readonly SimRoute[] = [
  {
    name: 'Sudirman - Senayan - Blok M',
    // Monas, Bundaran HI, Semanggi, Senayan, Blok M, Kuningan, Menteng
    points: loop([-6.1754, 106.8272], [-6.195, 106.8231], [-6.2196, 106.8133], [-6.2183, 106.8022], [-6.2443, 106.7983], [-6.2297, 106.8296], [-6.1966, 106.8337]),
  },
  {
    name: 'Monas - Kota Tua - Pasar Baru',
    // Monas, Harmoni, Glodok, Kota Tua, Mangga Dua, Gunung Sahari, Pasar Baru, Gambir
    points: loop([-6.1754, 106.8272], [-6.1661, 106.8193], [-6.149, 106.816], [-6.1356, 106.813], [-6.1372, 106.825], [-6.153, 106.8335], [-6.1655, 106.834], [-6.1766, 106.8306]),
  },
  {
    name: 'Kemang - Pondok Indah - Lebak Bulus',
    // Blok M, Fatmawati, Pondok Indah, Lebak Bulus, Cilandak, Ampera, Kemang, Mampang, Senopati
    points: loop([-6.2443, 106.7983], [-6.261, 106.7975], [-6.2656, 106.7838], [-6.2893, 106.7745], [-6.288, 106.799], [-6.279, 106.818], [-6.2607, 106.813], [-6.244, 106.823], [-6.234, 106.809]),
  },
  {
    name: 'Kuningan - Tebet - Cawang',
    // Kuningan, Kota Kasablanka, Manggarai, Kampung Melayu, Cawang, Pancoran, Rasuna Said
    points: loop([-6.2297, 106.8296], [-6.2244, 106.8429], [-6.21, 106.85], [-6.224, 106.867], [-6.243, 106.87], [-6.243, 106.844], [-6.24, 106.833]),
  },
  {
    name: 'Kemayoran - Sunter - Kelapa Gading',
    // Kemayoran, Sunter, Kelapa Gading, Pulomas, Rawamangun, Pramuka, Cempaka Putih
    points: loop([-6.162, 106.846], [-6.14, 106.865], [-6.158, 106.906], [-6.175, 106.889], [-6.195, 106.889], [-6.19, 106.865], [-6.178, 106.869]),
  },
  {
    name: 'Tanah Abang - Grogol - Kebon Jeruk',
    // Tanah Abang, Tomang, Grogol, Kebon Jeruk, Kemanggisan, Slipi, Bendungan Hilir
    points: loop([-6.1858, 106.8113], [-6.1735, 106.7985], [-6.1667, 106.7895], [-6.192, 106.769], [-6.199, 106.783], [-6.2005, 106.799], [-6.21, 106.814]),
  },
];

/** The first loop; kept for callers that want a single route. */
export const JAKARTA_ROUTE: readonly LatLng[] = JAKARTA_ROUTES[0].points;

/** Integer hash (murmur3 finaliser): spreads consecutive ids. */
export function mixId(n: number): number {
  let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return x >>> 0;
}

export interface AssignedRoute {
  name: string;
  points: LatLng[];
  /** Start offset on the loop, in ms of a lap. */
  offsetMs: number;
}

/** The loop, direction and starting point of a booking: "random", but stable for its id. */
export function routeFor(bookingId: number, routes: readonly SimRoute[] = JAKARTA_ROUTES, loopMs = LOOP_MS): AssignedRoute {
  const h = mixId(bookingId);
  const route = routes[h % routes.length];
  const reversed = ((h >>> 16) & 1) === 1;
  const points = route.points.map((p) => ({ ...p }));
  return {
    name: route.name,
    points: reversed ? points.reverse() : points,
    offsetMs: mixId(bookingId * 31 + 7) % loopMs,
  };
}

const EARTH_RADIUS_M = 6_371_000;
const rad = (deg: number) => (deg * Math.PI) / 180;

export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/** Compass bearing from a to b, 0-360 (0 = north). */
export function bearingDeg(a: LatLng, b: LatLng): number {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export interface RoutePoint {
  position: LatLng;
  headingDeg: number;
  /** 0..1 along the loop. */
  progress: number;
}

/** Position after `elapsedMs` on a loop driven once per `loopMs`, interpolated by distance. */
export function positionAt(route: readonly LatLng[], elapsedMs: number, loopMs = LOOP_MS): RoutePoint {
  if (route.length < 2) throw new Error('A route needs at least two points');
  const legs = route.slice(1).map((to, i) => ({ from: route[i], to, length: distanceM(route[i], to) }));
  const total = legs.reduce((sum, l) => sum + l.length, 0);
  const progress = (((elapsedMs % loopMs) + loopMs) % loopMs) / loopMs;

  let remaining = progress * total;
  for (const leg of legs) {
    if (remaining <= leg.length || leg === legs[legs.length - 1]) {
      const t = leg.length === 0 ? 0 : Math.min(1, remaining / leg.length);
      return {
        position: {
          lat: round6(leg.from.lat + (leg.to.lat - leg.from.lat) * t),
          lng: round6(leg.from.lng + (leg.to.lng - leg.from.lng) * t),
        },
        headingDeg: Math.round(bearingDeg(leg.from, leg.to)),
        progress: Math.round(progress * 1000) / 1000,
      };
    }
    remaining -= leg.length;
  }
  throw new Error('unreachable');
}

export interface TrackedBooking {
  id: number;
  status: string;
  pickedUpAt: Date | null;
  returnedAt: Date | null;
}

export interface Simulation extends RoutePoint {
  /** false once the car is returned: the position is frozen at returnedAt. */
  active: boolean;
  /** The instant the position is computed for (now, or returnedAt). */
  at: Date;
}

/**
 * Where the car "is", on the loop routeFor(b.id) gives it. null before pickup.
 */
export function simulate(b: TrackedBooking, now: Date, route: AssignedRoute = routeFor(b.id), loopMs = LOOP_MS): Simulation | null {
  if (!b.pickedUpAt) return null;
  const completed = b.status === 'completed' && b.returnedAt !== null;
  const at = completed ? b.returnedAt! : now;
  const elapsed = Math.max(0, at.getTime() - b.pickedUpAt.getTime());
  return { ...positionAt(route.points, elapsed + route.offsetMs, loopMs), active: b.status === 'in_progress', at };
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
