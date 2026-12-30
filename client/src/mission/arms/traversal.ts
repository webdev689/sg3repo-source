// Traversal v5's first.cjs wrist and horizon keys on the mission's gun sheets. The simulation provides
// a 60 Hz tick counter, support contact and impact. Art runs at 20 Hz without a separate wall clock.
import type { Player } from '../run.ts';
import { equip } from './firearmMotion.ts';
import { guns, type WeaponState } from './guns.ts';
import { jumpFrame } from './jump.ts';

type Motion = NonNullable<Player['motion']>;
type Key = [number, number, number, number]; // cel, horizontal and vertical offsets, horizon impulse
const jump: Key[] = [
  [0, 0, 0, 0],
  [2, -1, 3, -1],
  [4, 0, 1, -1],
  [5, 0, 3, 1],
  [7, -2, 11, 2],
  [9, -3, 14, 1],
  [12, -3, 10, 0],
  [15, 0, 5, -1],
  [17, 1, 6, -2],
  [19, -1, 11, 2],
  [21, 0, 3, 0],
  [23, 0, 0, 0],
];
const boost: Key[] = [
  [0, 0, 0, 0],
  [2, -1, 4, -1],
  [4, 0, 2, 0],
  [5, -1, 6, 2],
  [6, -2, 10, 2],
  [7, -4, 15, 3],
  [8, -5, 19, 3],
  [11, -5, 18, 2],
  [14, -4, 16, 1],
  [17, -3, 17, 1],
  [19, -3, 16, 1],
  [22, -1, 10, -1],
  [25, 1, 7, -2],
  [26, 1, 8, -2],
  [28, -2, 15, 2],
  [30, -1, 8, 1],
  [32, 0, 1, 0],
  [33, 0, 0, 0],
];
const slide: Key[] = [
  [0, 0, 0, 0],
  [3, -5, 5, 1],
  [6, -7, 9, 2],
  [11, -6, 5, 0],
  [16, -4, 4, -1],
  [22, 0, 2, 0],
  [25, 0, 0, 0],
];
// The slide, falls and guns added after v5 keep their existing handling.
const weight: Record<string, number> = {
  Crimson: 1,
  Jovian: 1.05,
  Saturnian: 1,
  Dorset: 0.96,
  Gatling: 1.06,
  Flamethrower: 1.06,
  Lobber: 1.06,
};
const jumpWeight: Record<string, number> = {
  Claret: 1,
  Sanguine: 1.05,
  Rouge: 1,
  Insurgent: 0.96,
  Horizon: 0.89,
  Firmament: 0.95,
  Oracle: 1,
  Warden: 0.85,
  Gatling: 1.06,
  Flamethrower: 1.06,
  Lobber: 1.06,
};
const sample = (keys: Key[], frame: number) => {
  let i = 1;
  while (i < keys.length - 1 && keys[i]![0] < frame) i++;
  const a = keys[i - 1]!,
    b = keys[i]!;
  const u = Math.min(1, Math.max(0, (frame - a[0]) / (b[0] - a[0])));
  const blend = (index: number) => a[index]! + (b[index]! - a[index]!) * u * u * (3 - 2 * u);
  return [blend(1), blend(2), blend(3)] as const;
};
function track(m: Motion, move: ReturnType<typeof jumpFrame>) {
  if (move) return sample(move.clip === 'boost' ? boost : jump, move.index);
  const frame = m.tick / 3;
  if (m.kind === 'slide') return sample(slide, frame);
  if (m.kind === 'fall') return sample(jump, 13 + Math.min(4, frame));
  if (m.kind === 'ground' && m.impact > 0) return sample(jump, 23 - 6 * m.impact);
  return [0, 0, 0] as const;
}

/** Shift both the art and muzzle as one rigid unit. The sight stays registered to the aim ray. */
export function grip(s: WeaponState): [number, number] {
  if (!s.motion || s.steady || s.aim > 0.5 || (s.action !== 'idle' && s.action !== 'fire')) return [0, 0];
  const move = jumpFrame(s.motion);
  const [x, y] = track(s.motion, move);
  const weapon = move && s.gun ? (equip(s.gun, s.armory)?.weapon ?? guns[s.gun]?.name) : undefined;
  const scale = jumpWeight[weapon ?? ''] ?? weight[s.gun ?? ''] ?? 1;
  return [Math.round(x) || 0, Math.round(y * scale)];
}

// Fold and draw overlap the body move. These match the 60 Hz timers in the mission room.
export const grabDuration = (m: Motion) => (m.kind === 'climb' ? 50 : 30);
/** Weapon lower and raise surround the authored full-body grip. */
export function stow(m: Motion): [string, number] | null {
  if (!m.armed) return null;
  if (m.tick < 5) return ['Lower', m.tick / 30];
  const draw = m.tick - (grabDuration(m) - 6);
  return draw < 0 ? null : ['Raise', draw / 30];
}

// The native Raise and Lower offsets also surround grenade, beacon and
// traversal poses. No frame from the old rifle is shown between them.
const lower = [0, 3, 8, 16, 26, 38, 50, 60],
  raise = [55, 48, 39, 26, 16, 8, 4, 1, -1, 0];
/** How far under its place a gun is, `t` seconds into being put away or brought back up. */
export function lowered(act: string, t: number): number {
  const offset = act === 'Lower' ? lower : act === 'Raise' ? raise : [0];
  return offset[Math.min(offset.length - 1, Math.max(0, Math.floor(t * 50)))]!;
}

/** Fold the taller Honorblade on the same keys as a firearm. Only the gripping hands show between transfers. */
export function bladeGrip(m: Player['motion']) {
  if (m?.kind !== 'mantle' && m?.kind !== 'climb') return 0;
  const hand = stow(m);
  return hand ? Math.min(1, Math.max(0, lowered(...hand) / raise[0]!)) : 1;
}

export function windFrame(s: WeaponState) {
  if (s.steady || s.motion?.kind !== 'boost') return null;
  const index = jumpFrame(s.motion)!.index;
  return index >= 4 && index < 19 ? index : null;
}

/** Contact height is already in player.y. These are cosmetic only and disabled by reduced motion. */
export function horizon(m: Player['motion'], steady: boolean, aim: number) {
  if (!m || steady || aim > 0.5) return { pitch: 0, fov: 0 };
  const move = jumpFrame(m);
  const pitch = track(m, move)[2];
  // first.cjs rounds the horizon to a whole row. stage.cjs projects
  // both jumps at a fixed focal length of 96 pixels in the 192×108 view.
  if (move) return { pitch: Math.atan((Math.round(pitch) || 0) / 96), fov: 0 };
  const slide = m.kind === 'slide' ? Math.sin((Math.PI * m.tick) / 75) : 0;
  const pull =
    m.kind === 'mantle' || m.kind === 'climb' ? Math.sin(Math.PI * Math.min(1, m.tick / grabDuration(m))) : 0;
  return { pitch: pitch * 0.005 - 0.052 * pull, fov: 0.05 * slide };
}
