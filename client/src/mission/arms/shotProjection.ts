// How each gun's shot looks in the air and where it lands, for a field discharge and a range recording alike. The
// makers set what burns: Crimson fires hard light, Jovian a pressurised fluid, Saturnian a beam and Dorset a round.
// The class sets how heavy it is. The room has already resolved the hit.
import { weaponClass, type ArmoryState } from '../../platform/armory.ts';
import type { Point } from '../render/g.ts';
import type { Gun } from '../run.ts';
import { clamp } from '../scene/shared.ts';
import type { Pulse } from './kick.ts';

export interface Look {
  color: string;
  /** Half the trail's width, against a rifle's. */
  width: number;
  /** Seconds the trail burns on once the tip has landed. */
  linger: number;
  /** The whole path hangs in the air and thins, a beam's or a sniper's. Any other trail runs in after its tip. */
  hangs: boolean;
  /** The muzzle's light and the blow it lands, against a rifle's. */
  punch: number;
  pellets: number;
  /** Where each barrel stands from the bore, in cel pixels: at the hip, and down the sights. */
  barrels: readonly (readonly [hip: readonly [number, number], aim: readonly [number, number]])[];
}

type Weight = Pick<Look, 'width' | 'linger' | 'punch'>;
const classes: Record<string, Weight> = {
  rifle: { width: 1.2, linger: 0.07, punch: 1 },
  lmg: { width: 1.5, linger: 0.11, punch: 1.2 },
  sniper: { width: 1.6, linger: 0.26, punch: 2 },
  shotgun: { width: 1.9, linger: 0.09, punch: 1.8 },
  handgun: { width: 1.4, linger: 0.09, punch: 1.35 },
};
const makers: Record<Gun, { color: string; width: number; speed: number }> = {
  Crimson: { color: '#ff4a3c', width: 1.2, speed: 1500 },
  Jovian: { color: '#ffb54e', width: 1, speed: 1500 },
  Saturnian: { color: '#2cee86', width: 0.95, speed: Infinity },
  Dorset: { color: '#ff9a42', width: 0.85, speed: 350 },
  Gatling: { color: '#ffb24c', width: 1.1, speed: 350 },
};
/** The two Jovian guns whose own flash burns blue. */
const blue = '#4aa8ff';
const single: Look['barrels'] = [
  [
    [0, 0],
    [0, 0],
  ],
];
const twin: Look['barrels'] = [
  [
    [-3, -5],
    [-6, 0],
  ],
  [
    [-3, 4],
    [6, 0],
  ],
];
export const hot = '#fffaea';

export function lookOf(gun: Gun, armory?: Pick<ArmoryState, 'foundry' | 'weapon' | 'variant'>): Look {
  const maker = makers[gun];
  const kit = armory?.foundry === gun ? armory : undefined;
  const type = kit ? weaponClass(kit.variant) : gun === 'Gatling' ? 'lmg' : 'rifle';
  const weight = classes[type]!;
  const shell = kit?.variant === 7;
  return {
    color: kit?.weapon === 'Oracle' || kit?.weapon === 'Undertow' ? blue : maker.color,
    width: weight.width * maker.width * (shell ? 0.42 : 1) * (kit?.weapon === 'Sickle' ? 0.6 : 1),
    linger: weight.linger,
    hangs: gun === 'Saturnian' || type === 'sniper',
    punch: weight.punch,
    pellets: shell ? 8 : 1,
    barrels: kit?.weapon === 'Sickle' ? twin : single,
  };
}

export function arrivalOf(a: Pulse) {
  return a.beam ? 0 : Math.max(0, a.distance - 0.55) / makers[a.kind].speed;
}

/** The muzzle stands this far from the eye, metres. */
const reach = 0.55;

/** How far along its path a shot is where it looks `seen` of the way across the screen: the eye stands behind the gun,
 *  so most of the path is squeezed up against the hit. */
export function pathAt(distance: number, seen: number) {
  if (distance <= reach) return seen;
  const depth = 1 / (1 / reach - seen * (1 / reach - 1 / distance));
  return (depth - reach) / (distance - reach);
}
const seenAt = (distance: number, along: number) =>
  distance <= reach ? along : (1 - reach / (reach + along * (distance - reach))) / (1 - reach / distance);

/** Where to cut the lit path from `tail` to `head` into `count` pieces, each the same number of times deeper than the
 *  last. Cut evenly on the screen, the last would hold nearly all the depth, and its glow would splay at the hit. */
export function cuts(distance: number, tail: number, head: number, count: number) {
  const depth = (seen: number) => reach + pathAt(distance, seen) * (distance - reach);
  const from = depth(tail),
    ratio = depth(head) / from;
  return Array.from({ length: count + 1 }, (_, i) => {
    const along = (from * ratio ** (i / count) - reach) / (distance - reach);
    return [seenAt(distance, along), along] as const;
  });
}

/** The lit part of the path as the screen shows it, 0 at the muzzle to 1 at the hit, how bright it is and how
 *  much of that is left at its tail. Sample the leading edge of this 60 Hz exposure: at close range the entire bolt can
 *  cross the room in less than one frame. */
export function exposure(a: Pulse, look: Look, age: number, arrival: number) {
  const head = arrival === 0 ? 1 : seenAt(a.distance, clamp((age + 1 / 60) / arrival));
  const burnt = clamp((age - 1 / 60) / (arrival + look.linger - 1 / 60));
  // The gun kicks off its line within two frames, so a path that hangs lets go of the barrel first.
  const root = clamp(1 - (age - 1 / 60) / 0.025);
  if (look.hangs) return { head, tail: 0, level: (1 - burnt) ** 2, root };
  return { head, tail: burnt ** 2 * head, level: burnt < 1 ? 1 : 0, root };
}

/** Half the width of the light `metres` from the eye: a far trail keeps a pixel or two of the screen. */
export const breadth = (look: Look, metres: number) => look.width * (0.008 + 0.0085 * metres);

/** How far each pellet lands to the right of the hit and above it, metres. */
export function spreadOf(a: Pulse, look: Look): (readonly [number, number])[] {
  return Array.from({ length: look.pellets }, (_, i) => {
    const turn = a.seed + i * 2.4,
      r = a.distance * 0.055 * Math.sqrt(i / look.pellets);
    return [r * Math.cos(turn), r * Math.sin(turn)] as const;
  });
}

/** What a shot sheds along its path: how far along the screen shows it, metres fallen, its size and its light. Jovian
 *  fluid breaks into drops that fall, and the resonance of a Saturnian beam runs down it in knots. */
export function motes(a: Pulse, look: Look, age: number, arrival: number) {
  const since = age - arrival,
    life = 0.1 + look.linger;
  if (since < 0 || since >= life || (a.kind !== 'Jovian' && a.kind !== 'Saturnian')) return [];
  const left = 1 - since / life,
    count = Math.round(3 + 2 * look.punch);
  return Array.from({ length: count }, (_, i) => {
    const roll = (a.seed * 0.618 + i * 0.755) % 1,
      along = (i + 0.35 + 0.6 * roll) / count;
    if (a.kind === 'Jovian') return [along, 5 * since * since * (0.5 + roll), 1.5 - 0.6 * roll, left * left] as const;
    return [(along + 5 * since) % 1, 0, 1.6, 0.8 * left] as const;
  });
}

/** Ten fragments spit out against the incoming direction and fall back. */
export function impactSparks(
  a: Pulse,
  look: Look,
  age: number,
  rod: (from: Point, to: Point, radius: number, color: string) => void,
) {
  if (age < 0 || age >= 0.3) return;
  const force = Math.sqrt(look.punch);
  for (let j = 0; j < 10; j++) {
    const spin = a.seed + j * 2.4;
    const yaw = a.yaw + Math.sin(spin) * 1.29;
    const speed = force * (3 + 3 * Math.cos(4 * spin));
    const h = force * (0.9 + 3.8 * Math.sin(2 * spin));
    const at = (t: number): Point => [
      a.x - t * speed * Math.sin(yaw),
      Math.max(0.02, a.y + t * (h - 9.8 * t)),
      a.z + t * speed * Math.cos(yaw),
    ];
    rod(at(age), at(Math.max(0, age - 0.024)), (1 - age / 0.3) * 0.013 * force, j % 3 ? look.color : hot);
  }
}
