// Scattering strength in still air, prevailing gust speed relative to the local weather system,
// and the strength of the direct key. Climate, the rising front and the game's sight range remain authoritative.
import type { Bedding } from './geology.ts';
import type { Point } from '../render/g.ts';

type Air = readonly [density: number, wind: number, beam: number];
export const airOf: Readonly<Record<string, Air>> = {
  briar: [1.15, 0.79, 1.01],
  juniper: [0.98, 0.97, 1.06],
  sylva: [1.31, 0.72, 0.94],
  marl: [1.07, 1.05, 1.04],
  lark: [1.12, 0.91, 0.97],
  mire: [1.32, 0.93, 0.93],
  nacre: [1.04, 1.17, 1.04],
  cress: [1.21, 1.06, 0.95],
  calyx: [1.16, 1.12, 1.02],
  tern: [0.79, 1.07, 1.07],
  flint: [0.97, 1.24, 0.99],
  orra: [0.89, 0.88, 1.04],
  cairn: [1.11, 1.16, 0.96],
  farwatch: [0.73, 1.28, 1.08],
  rusk: [1.18, 0.97, 1.05],
  anvil: [0.94, 1.19, 1.08],
  spar: [1.24, 1.13, 1.03],
  ember: [1.39, 0.84, 0.93],
  bastion: [0.9, 1.11, 1.09],
  parch: [1.13, 1.29, 1.05],
  brindle: [1.01, 0.96, 1.03],
  moth: [1.23, 0.83, 0.98],
  fallow: [0.86, 1.07, 1.07],
  suture: [0.91, 0.95, 1.06],
  thorn: [1.08, 1.14, 1.02],
  vitria: [0.75, 1.02, 1.08],
  eidolon: [1.19, 0.76, 0.94],
  chime: [0.82, 1.19, 1.01],
  kestrel: [1.23, 1.21, 0.95],
  castor: [1.34, 1.05, 0.93],
  vigil: [1.12, 1.32, 0.99],
};

// What travels on the wind also collects on the ground. The first three fractions describe
// shore salt, iron staining and the share of faceted grains. Veil controls low haze,
// the density of suspended particles and how long damp ground holds moisture.
function deposit(salt: number, iron: number, facets: number, veil: number, grain: number, fall: number) {
  // Four 6-bit channels survive the trip through one f32. See patinaOf in fieldLight.ts.
  const q = (value: number) => Math.round(value * 63);
  const patina = q(salt) | (q(iron) << 6) | (q(facets) << 12) | (q(veil) << 18);
  return { patina, grain, veil, fall, salt, iron, facets };
}
export const deposits: Readonly<Record<string, ReturnType<typeof deposit>>> = {
  // Light spores stay aloft. Lower clouds over Sylva carry a heavier blue-green pollen.
  briar: deposit(0.12, 0.66, 0.05, 0.64, 0xe7c677, 0.21),
  juniper: deposit(0.04, 0.37, 0.13, 0.44, 0xdade73, 0.12),
  sylva: deposit(0.17, 0.56, 0.08, 0.91, 0x9be6bb, 0.37),
  marl: deposit(0.21, 0.82, 0.17, 0.56, 0xefae56, 0.32),
  lark: deposit(0.09, 0.43, 0.11, 0.73, 0xb8d6ac, 0.16),
  // Sea spray. Exposed chalk at Nacre dries to a pale crust, Calyx leaves rust-red tide marks.
  mire: deposit(0.66, 0.68, 0.08, 0.96, 0x96d5cb, 1.18),
  nacre: deposit(1, 0.35, 0.44, 0.5, 0xfbe4c5, 1.49),
  cress: deposit(0.83, 0.53, 0.29, 0.8, 0xbedbff, 1.27),
  calyx: deposit(0.76, 0.97, 0.21, 0.69, 0xfaada1, 1.05),
  // Windblown ice, from coarse grey flakes to fine diamond dust.
  tern: deposit(0.11, 0.24, 0.87, 0.36, 0xffe8d2, 0.56),
  flint: deposit(0.23, 0.18, 0.79, 0.52, 0xadf2f2, 0.72),
  orra: deposit(0.08, 0.44, 0.68, 0.47, 0xefd5fa, 0.45),
  cairn: deposit(0.18, 0.51, 0.53, 0.72, 0xdfd9bd, 1.14),
  farwatch: deposit(0.14, 0.12, 1, 0.29, 0xcce2ff, 0.34),
  // Warm updrafts lift ash in otherwise clear air.
  rusk: deposit(0, 0.86, 0.09, 0.58, 0xf79854, -0.76),
  anvil: deposit(0, 0.65, 0.18, 0.39, 0xffca64, -1.14),
  spar: deposit(0, 0.96, 0.42, 0.74, 0xf77655, -0.94),
  ember: deposit(0, 0.47, 0.04, 0.94, 0xc48b79, -0.36),
  bastion: deposit(0.13, 0.74, 0.17, 0.38, 0xefbc7a, 0.77),
  parch: deposit(0.07, 1, 0.04, 0.76, 0xe57e45, 0.51),
  brindle: deposit(0.11, 0.59, 0.22, 0.63, 0xd49a8c, 0.83),
  moth: deposit(0.41, 0.31, 0.13, 0.83, 0xe9d5b3, 0.22),
  fallow: deposit(0.24, 0.52, 0.29, 0.34, 0xfbd56d, 0.64),
  suture: deposit(0.07, 0.63, 0.64, 0.53, 0xe59baf, 1.37),
  thorn: deposit(0.03, 0.85, 0.84, 0.67, 0xfc8dba, 1.82),
  vitria: deposit(0.11, 0.19, 0.98, 0.25, 0xb5c6ff, 0.92),
  eidolon: deposit(0.28, 0.4, 0.74, 0.78, 0xffcda8, 0.71),
  chime: deposit(0.16, 0.29, 0.91, 0.43, 0xc49aff, 1.46),
  kestrel: deposit(0.25, 0.74, 0.27, 0.84, 0xb4bcf0, 1.67),
  castor: deposit(0.36, 0.84, 0.11, 0.98, 0x93cccc, 1.36),
  vigil: deposit(0.43, 0.59, 0.34, 0.66, 0x91bbff, 1.93),
};

const rock = { granite: 0, shale: 1, chalk: 2, basalt: 3, sandstone: 4, quartzite: 5, gneiss: 6 } as const;
const limit = (n: number, hi: number) => Math.min(hi, Math.max(0, Math.round(n)));

// Field and vault never share a view. The negative tag leaves the vault reveal intact.
// 8 spacing + 6 moisture + 3 rock + 3 haze + 3 wind + 1 blast (set by renderer) fit exactly in an f32.
// The other two floats are the local bed's signed height gradient in world x,z.
export function geologyFrame(id: string, b?: Bedding): Point | undefined {
  if (!b) return;
  const [density, wind] = airOf[id] ?? [1, 1, 1];
  const code =
    limit(b.spacing * 16, 255) |
    (limit(b.moisture * 63, 63) << 8) |
    (rock[b.rock] << 14) |
    (limit((density - 0.7) * 10, 7) << 17) |
    (limit((wind - 0.7) * 10, 7) << 20);
  return [-code, -b.dip * b.z, b.dip * b.x];
}
