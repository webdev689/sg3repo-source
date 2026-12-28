// A closed observation window replaces a solid wall panel. The opening ends in a deep exterior box
// behind the glass. Foreground structures move against the horizon as a soldier crosses the room.
import { wall as thickness, type ExpeditionPlan, type Room, type Side } from './expeditionPlan.ts';
import { black, dark, iron, steel } from '../wreck/kit.ts';
import { random } from './land.ts';
import { enamel, ice, type Kit, pair, sides } from './shiftKit.ts';
import { horizon } from './shiftHorizon.ts';
export { horizon };
import { reveal } from './shiftFrames.ts';
import { fixtures, glazing } from './shiftReveal.ts';
import { sunlight } from './shiftBrush.ts';
import { locality } from './shiftStrata.ts';
import { tone } from './ecology.ts';
import { evidenceWall } from './shiftEvidence.ts';

// Hard points, dust and bounce light take their colour from the outside. The relay and lock colours stay fixed.
const conditions = {
  cave: [
    ['#fc9347', '#ffb783', '#d19466'],
    ['#95edfa', '#99deff', '#abddf4'],
    ['#aac67d', '#d3e8ac', '#b9bb7b'],
  ],
  derelict: [
    ['#73d3ec', '#b5e9ff', '#8bafba'],
    ['#b7b4c2', '#c7d1ff', '#b9b6d1'],
    ['#ff884f', '#ffad84', '#e89a72'],
  ],
} as const;
const rock = conditions.cave.map((c) => c[0]);
const bounce = new WeakMap<ExpeditionPlan, readonly [string, string, string]>();
export function weather(plan: ExpeditionPlan) {
  const { site, variant } = plan;
  if (site !== 'wreck') return conditions[site][variant]!;
  let colours = bounce.get(plan);
  if (!colours) {
    const { land, haze, sky } = sunlight(plan).land;
    const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
    colours = [
      hex(tone(tone(haze, sky, 0.12), 0x9eddf7, sunlight(plan).night * 0.76)),
      hex(tone(haze, 0xffffff, 0.33)),
      hex(tone(land[4], haze, 0.48)),
    ];
    bounce.set(plan, colours);
  }
  return colours;
}

// Omit the story wall, the boarding instructions and any side facing more of this structure.
export function lookout(r: Room, plan: ExpeditionPlan): Side | undefined {
  const main = evidenceWall(r);
  return sides.find((s) => {
    if (r.opens.includes(s) || s === main || (r.role === 'arrival' && (s === 'S' || s === 'N'))) return false;
    const across = s === 'E' || s === 'W';
    const sign = s === 'E' || s === 'S' ? 1 : -1;
    // Project the whole face out from its edge. A connecting gallery can cross this strip
    // even when both of its end rooms sit well to either side of the window.
    const edge = (across ? r.w : r.d) / 2;
    const span = (across ? r.d : r.w) / 2;
    const blocked = (other: Pick<Room, 'x' | 'z' | 'w' | 'd'>) => {
      const dx = other.x - r.x,
        dz = other.z - r.z;
      const far = sign * (across ? dx : dz) + (across ? other.w : other.d) / 2;
      const gap = Math.abs(across ? dz : dx) - (across ? other.d : other.w) / 2;
      return far > edge && gap <= span + thickness;
    };
    return !plan.rooms.some(blocked) && !plan.halls.some(blocked);
  });
}

// A window is a frustum through the shell, not a second floor. Its rear corners can lie past
// a landing, so the whole frame is built on the room's level, independently of the next ramp.
export function outside(k: Kit, plan: ExpeditionPlan, u: number, mid: number, v: number, w: number, h: number) {
  const { g, p } = k;
  const depth = plan.site === 'cave' ? 11 : plan.site === 'wreck' ? 29 : 94;
  const l = u - w / 2,
    r = u + w / 2,
    top = mid + h / 2,
    low = mid - h / 2;
  const y = 3.36;
  g.tile(
    horizon(plan, k.side),
    p(l, top, v),
    p(r, top, v),
    p(r, low, v),
    p(l, low, v),
    [l, y - top, r, y - low],
    depth,
  );
}

export const sill = 1.05,
  head = 5.64;
export function windowBay(k: Kit, plan: ExpeditionPlan, r: Room, half: number) {
  const { g, p, block, bar, panel } = k;
  const edge = weather(plan)[0];
  const low = sill,
    top = head,
    mid = (low + top) / 2,
    width = 2 * half;
  const back = -2.65,
    wide = half + 3,
    foot = 0.03,
    high = top + 2.2;
  block(0, low / 2, 0, width, low, 0.56, iron);
  block(0, (top + r.h) / 2, 0, width, r.h - top, 0.56, dark);
  outside(k, plan, 0, mid, back, wide * 2 + 0.12, 2 * Math.max(mid - foot, high - mid) + 0.12);
  // The four splayed returns overlap the outer skin. A close eye can look down and along
  // either edge without seeing the world behind the hull. The view is never a walkable gap.
  for (const s of pair) {
    g.quad(p(s * half, low, 0), p(s * half, top, 0), p(s * wide, high, back), p(s * wide, foot, back), dark);
    const h = s < 0 ? low : top,
      end = s < 0 ? foot : high;
    g.quad(p(-half, h, 0), p(half, h, 0), p(wide, end, back), p(-wide, end, back), s < 0 ? iron : black);
    block(0, h, 0.17, width + 0.34, 0.23, 0.68, black);
    block(0, h + 0.068 * s, 0.51, width + 0.38, 0.074, 0.13, steel);
    block(0, h - 0.034 * s, 0.49, width - 0.21, 0.033, 0.06, edge);
    block(s * half, mid, 0.18, 0.38, top - low, 0.64, dark);
    block(s * (half - 0.15), mid, 0.46, 0.08, top - low, 0.11, steel);
    // The lower return has a removable weather strip and two fasteners at every joint.
    for (let n = 0; n < 3; n++) {
      const x = (s * (n + 0.5) * half) / 3;
      block(x, low - 0.26, 0.34, half / 3 - 0.052, 0.21, 0.16, dark);
      for (const j of pair) block(x + j * (half / 6 - 0.14), low - 0.26, 0.43, 0.063, 0.054, 0.052, steel);
    }
    const base = s * half * (plan.site === 'cave' ? 0.58 : 0.44),
      cap = base - s * (plan.site === 'derelict' ? 0.91 : 0.48);
    bar([base, low, 0.14], [cap, top, 0.14], 0.138, black, 6);
    bar([base, low, 0.265], [cap, top, 0.265], 0.075, iron, 5);
    bar([base - 0.04 * s, low, 0.33], [cap - 0.04 * s, top, 0.33], 0.02, steel);
    for (const [u, y] of [
      [base, low + 0.19],
      [cap, top - 0.19],
    ] as const) {
      block(u, y, 0.27, 0.39, 0.32, 0.35, dark);
      block(u, y, 0.456, 0.24, 0.057, 0.035, edge);
    }
    block(s * half * 0.76, 0.49, 0.3, 1.49, 0.43, 0.11, black);
    for (let j = 0; j < 8; j++) block(s * half * 0.76 + 0.15 * (j - 3.5), 0.5, 0.371, 0.067, 0.266, 0.08, iron);
  }
  // The world goes on the stamped header. The sill reads from the floor below.
  block(0, top + 0.49, 0.28, 3.71, 0.68, 0.18, black);
  panel(enamel(plan.province.name.toUpperCase(), ice), 0, top + 0.49, 0.376, 3.56, 0.57);
  panel(enamel(locality(plan).toUpperCase(), edge), 0, 0.449, 0.368, 4.18, 0.63);
  panel(glazing(plan), 0, mid, 0.05, width, top - low);
  if (plan.seed >= 109)
    for (const s of pair) {
      const u = (s * half) / 3;
      block(u, mid, 0.074, 0.034, top - low, 0.053, steel);
      for (const y of [top - 0.21, low + 0.21]) block(u, y, 0.122, 0.17, 0.23, 0.069, iron);
    }
  reveal(k, plan, half, r.id, edge);
  fixtures(k, plan, half, r.id);
}

// Read the environment even in an interior room with no exterior wall. Keep clear of the occupied cross
// and put the lowest hanging piece above the relay, actors and the player's sightline through a door.
export function overhead(k: Kit, plan: ExpeditionPlan, r: Room) {
  const { bar, block } = k;
  const { site, variant } = plan;
  const rng = random((plan.seed + 1) * 197 + r.id);
  const top = r.h - 0.28;
  for (const s of pair) {
    const x = s * (r.w / 2 - 2.52);
    const end = r.d / 2 - 1.63;
    if (site === 'cave') {
      for (let i = 0; i < 9; i++) {
        const u = x - s * rng() * 2;
        const z = end * (i / 4 - 1);
        const low = top - 0.81 - rng() * 1.82;
        if (variant === 0) {
          bar([u, top + 0.28, z], [u, low, z], 0.87, '#433c40', 6);
          bar([u, low, z], [u, low - 0.058, z], 0.49, rock[0]!, 6);
        } else if (variant === 1) {
          bar([u, top, z], [u + 0.42, low, z], 0.315, '#66acc8', 5);
          bar([u, top, z + 0.2], [u + 0.42, low - 0.24, z + 0.2], 0.075, ice);
        } else {
          bar([u, top, z], [u - s * 1.25, low, z + 0.23], 0.18, '#4b412e', 5);
          bar([u - s * 1.25, low, z + 0.23], [u, top - 0.48, z + 1.35], 0.099, '#746249', 5);
          block(u - s * 1.32, low, z + 0.23, 0.15, 0.2, 0.17, rock[2]!);
        }
      }
    } else {
      const tilt = site === 'wreck' ? 1.43 : 0.25;
      const col = weather(plan)[0];
      bar([x, top, -end], [x, top - tilt, end], 0.38, iron, 6);
      for (let i = 0; i < 7; i++) {
        const z = end * (i / 3 - 1);
        const y = top - (tilt * i) / 6;
        bar([x, y, z], [x - 0.7 * s, y - 0.64, z], 0.16, black);
        block(x - 0.7 * s, y - 0.66, z, 0.32, 0.17, 0.66, col);
        if (variant === 1) bar([x, y, z], [x, y - 0.87 - rng(), z + 0.22], 0.087, col);
        if (variant === 2) bar([x, y, z], [x - s * 2.84, top, z], 0.17, dark);
      }
    }
  }
}
