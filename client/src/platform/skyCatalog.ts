// The chart gives identity and membership. The polar layout below is an art-direction
// reference epoch, in scene units. Never use the political map or UI order for distances.
type Ray = readonly [number, number, number];
const rad = Math.PI / 180;
const bearing = (yaw: number, alt: number): Ray => [
  Math.sin(yaw * rad) * Math.cos(alt * rad),
  Math.sin(alt * rad),
  -Math.cos(yaw * rad) * Math.cos(alt * rad),
];

// East, up, south. The Sol Court bake measures azimuth clockwise from north.
const sunlight = bearing(-29, 13);
export const RAUM_MOON = {
  id: 'raum/m1',
  direction: bearing(18, 22),
  radius: 0.092,
  seed: 179433075,
  sun: sunlight,
} as const;

export interface SkyWorld {
  readonly id: string;
  readonly system: string;
  readonly orbit: number;
  readonly phase: number;
  readonly size: number;
  readonly moons: readonly Moon[];
}
interface Moon {
  readonly id: string;
  readonly direction: Ray;
  readonly radius: number;
  readonly seed: number;
  readonly sun: Ray;
}

// Besides Raum, layouts are proposals. Moon IDs are scoped to their primary. The three
// numbers on each moon are azimuth, elevation and full angular diameter in degrees,
// from the reference meridian. Distance belongs to the chart only for stellar orbits.
function world(
  system: string,
  id: string,
  orbit: number,
  phase: number,
  size: number,
  ...views: readonly (readonly [number, number, number])[]
): SkyWorld {
  const moons =
    id === 'raum'
      ? [RAUM_MOON]
      : views.map(([yaw, elevation, diameter], i) => {
          const key = id + '/moon' + (i + 1);
          let seed = 2166136261;
          for (const char of key) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
          return {
            id: key,
            seed: seed >>> 0,
            direction: bearing(yaw, elevation),
            radius: (diameter * rad) / 2,
            sun: sunlight,
          };
        });
  return { system, id, orbit, phase, size, moons };
}

// Preserve chart identities even when two worlds look alike. A pair near conjunction
// can resolve across the sky. Siblings on opposite sides of the star generally cannot.
export const SKY_WORLDS: readonly SkyWorld[] = [
  world('keel', 'raum', 840, 12, 1),
  world('keel', 'tern', 1550, 187, 0.84, [52, 35, 4]),
  world('keel', 'juniper', 690, 109, 1.1, [-8, 54, 5], [29, 36, 2]),
  world('keel', 'aurum', 1380, 178, 3.3, [-66, 35, 5], [45, 14, 1.8], [142, 41, 3]),

  world('vesper', 'rusk', 460, 232, 0.92),
  world('vesper', 'nacre', 980, 11, 1.1, [-9, 35, 7.4], [43, 18, 3.1]),
  world('vesper', 'thorn', 1460, 151, 0.73, [35, 28, 3.6]),
  world('vesper', 'kestrel', 907, 15, 2.6, [49, 24, 5.7], [-82, 16, 2.4]),

  world('morrow', 'parch', 590, 34, 0.96, [20, 18, 6]),
  world('morrow', 'sylva', 895, 231, 1.3, [9, 48, 3.1]),
  world('morrow', 'cress', 1060, 243, 1.04, [-22, 45, 7], [38, 22, 2.1]),
  world('morrow', 'flint', 1820, 94, 0.72),

  world('calder', 'anvil', 480, 189, 0.82),
  world('calder', 'brindle', 740, 68, 1.05, [-47, 26, 4.2]),
  world('calder', 'ferro', 1090, 95, 3.5, [7, 40, 5.6], [56, 16, 2], [-102, 52, 2.9]),
  world('calder', 'vitria', 1240, 87, 0.91, [53, 39, 4]),

  world('lacuna', 'suture', 710, 292, 0.86, [-14, 22, 3], [59, 26, 7.5]),
  world('lacuna', 'marl', 855, 299, 1.04),
  world('lacuna', 'castor', 1540, 95, 2.5, [12, 23, 5.2], [129, 33, 1.7]),
  world('lacuna', 'calyx', 1030, 210, 1.17, [68, 18, 8]),

  world('rook', 'bastion', 775, 311, 1, [-32, 37, 4.2]),
  world('rook', 'orra', 1645, 71, 0.94, [36, 28, 3], [-12, 15, 1.6]),
  world('rook', 'spar', 490, 110, 0.78),
  world('rook', 'oxbow', 1390, 76, 3.1, [26, 43, 5.2], [57, 15, 3], [-60, 25, 2.1]),

  world('orison', 'cairn', 1500, 61, 0.97, [30, 30, 3.8]),
  world('orison', 'vigil', 1250, 64, 2.3, [6, 27, 7.1], [-56, 32, 2.7]),
  world('orison', 'eidolon', 640, 216, 0.83),
  world('orison', 'briar', 860, 90, 1.15, [-16, 36, 5.8]),

  world('sable', 'ember', 480, 355, 0.89, [62, 43, 3.2]),
  world('sable', 'mire', 950, 174, 1.08, [41, 24, 3.6], [-4, 36, 6]),
  world('sable', 'moth', 750, 56, 0.88),
  world('sable', 'umbra', 1140, 182, 3.2, [29, 16, 4.5], [-74, 49, 2.7], [126, 32, 7]),

  world('meridian', 'chime', 725, 26, 0.82, [19, 20, 5.6]),
  world('meridian', 'lark', 980, 208, 1.06, [-49, 18, 5.2], [61, 37, 2]),
  world('meridian', 'fallow', 850, 212, 0.91),
  world('meridian', 'farwatch', 1790, 301, 1.24, [33, 28, 6.4]),
];

const dot = (a: Ray, b: Ray) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mixAxes = (a: Ray, x: number, b: Ray, y: number): Ray => [
  a[0] * x + b[0] * y,
  a[1] * x + b[1] * y,
  a[2] * x + b[2] * y,
];
// Starward and prograde are orthogonal. This inclination sets the tilt of the
// orbital plane in the reference sky, independent of the camera or aspect ratio.
const prograde = mixAxes(bearing(61, 0), Math.cos(25 * rad), bearing(-29, 103), Math.sin(25 * rad));
export const minimumDisc = 0.15 * rad;

export function skyWorld(name: string): SkyWorld | undefined {
  const id = name.trim().toLowerCase();
  return SKY_WORLDS.find((item) => item.id === id);
}

// Conquest longitudes and positive-south latitudes are radians. Rotate the observer's
// horizon, not the bodies. Keep a limb until it has dropped fully below the horizon.
export function skyAt(name: string, lon = 0, south = 0) {
  const primary = skyWorld(name);
  if (!primary || !Number.isFinite(lon) || !Number.isFinite(south) || Math.abs(south) > Math.PI / 2) return null;
  const across: Ray = [Math.cos(lon), -Math.sin(lon), 0];
  const above: Ray = [Math.sin(lon) * Math.cos(south), Math.cos(lon) * Math.cos(south), Math.sin(south)];
  const down: Ray = [-Math.sin(lon) * Math.sin(south), -Math.cos(lon) * Math.sin(south), Math.cos(south)];
  const local = (vec: Ray): Ray => [dot(vec, across), dot(vec, above), dot(vec, down)];
  const sun = local(sunlight);
  const moons = primary.moons.map((moon) => {
    const direction = local(moon.direction);
    return { ...moon, direction, sun, visible: direction[1] > -Math.sin(moon.radius) };
  });
  const planets = SKY_WORLDS.filter((other) => other.system === primary.system && other !== primary)
    .map((other) => {
      const difference = (other.phase - primary.phase) * rad;
      const x = primary.orbit - other.orbit * Math.cos(difference);
      const y = other.orbit * Math.sin(difference);
      const distance = Math.hypot(x, y);
      const direction = local(mixAxes(sunlight, x / distance, prograde, y / distance));
      const radius = Math.asin(other.size / distance);
      const resolved = radius >= minimumDisc;
      return {
        id: other.id,
        direction,
        radius,
        distance,
        resolved,
        visible: resolved && direction[1] > -Math.sin(radius),
      };
    })
    .sort((a, b) => b.distance - a.distance);
  return { primary, sun, moons, planets };
}

/** Keep the world with its system even on a standalone landing card or legacy save. */
export function chartLabel(name: string) {
  const world = skyWorld(name);
  return world ? world.system.toUpperCase() + ' / ' + world.id.toUpperCase() : name.toUpperCase();
}
export const RAUM_SYSTEM = skyWorld('raum')!.system.toUpperCase();
export const RAUM_LOCATION = chartLabel('raum');
