// How each gun's shot looks at the muzzle and where it lands, for a field discharge and a range recording alike. The
// maker sets its colour and how soon it lands, the class how heavy it is. Nothing is drawn on its way, and the room has
// already resolved the hit.
import { weaponClass, type ArmoryState } from '../../platform/armory.ts';
import type { Point } from '../render/g.ts';
import type { Gun } from '../run.ts';
import type { Pulse } from './kick.ts';

export interface Look {
  color: string;
  /** The muzzle's light and the blow it lands, against a rifle's. */
  punch: number;
  pellets: number;
  /** Where each barrel stands from the bore, in cel pixels: at the hip, and down the sights. */
  barrels: readonly (readonly [hip: readonly [number, number], aim: readonly [number, number]])[];
}

/** Each class's punch. */
const classes: Record<string, number> = { rifle: 1, lmg: 1.2, sniper: 2, shotgun: 1.8, handgun: 1.35 };
const makers: Record<Gun, { color: string; speed: number }> = {
  Crimson: { color: '#ff4a3c', speed: 1500 },
  Jovian: { color: '#ffb54e', speed: 1500 },
  Saturnian: { color: '#2cee86', speed: Infinity },
  Dorset: { color: '#ff9a42', speed: 350 },
  Gatling: { color: '#ffb24c', speed: 350 },
  // Their fuel and grenades fly by the rules, and are drawn where they are.
  Flamethrower: { color: '#ffb24c', speed: 350 },
  Lobber: { color: '#ffb24c', speed: 350 },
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
const hot = '#fffaea';

export function lookOf(gun: Gun, armory?: Pick<ArmoryState, 'foundry' | 'weapon' | 'variant'>): Look {
  const kit = armory?.foundry === gun ? armory : undefined;
  const type = kit ? weaponClass(kit.variant) : gun === 'Gatling' ? 'lmg' : 'rifle';
  return {
    color: kit?.weapon === 'Oracle' || kit?.weapon === 'Undertow' ? blue : makers[gun].color,
    punch: classes[type]!,
    pellets: kit?.variant === 7 ? 8 : 1,
    barrels: kit?.weapon === 'Sickle' ? twin : single,
  };
}

/** The muzzle stands this far from the eye, metres. */
const reach = 0.55;

/** Seconds from the shot to its strike. */
export function arrivalOf(a: Pulse) {
  return a.beam ? 0 : Math.max(0, a.distance - reach) / makers[a.kind].speed;
}

/** How far each pellet lands to the right of the hit and above it, metres. */
export function spreadOf(a: Pulse, look: Look): (readonly [number, number])[] {
  return Array.from({ length: look.pellets }, (_, i) => {
    const turn = a.seed + i * 2.4,
      r = a.distance * 0.055 * Math.sqrt(i / look.pellets);
    return [r * Math.cos(turn), r * Math.sin(turn)] as const;
  });
}

/** Both the field and the range project this same contact into their own camera.
 * Only a hard surface shows the separate pellet strikes. */
export function impactLight(shot: Pulse, look: Look, age: number, steady: boolean) {
  if (!shot.impact || age < 0 || age >= 0.12) return;
  const power = 1 - age / 0.12;
  return {
    color: shot.organic ? '#fa5851' : look.color,
    strength: power * (steady ? 0.24 : 0.92),
    radius: (0.32 + 0.63 * power) * Math.sqrt(look.punch),
    pellets: look.pellets > 1 && !shot.organic ? spreadOf(shot, look) : undefined,
    pelletRadius: 0.24,
  };
}

/** Ten fragments spit out against the incoming direction and fall back. */
export function impactSparks(
  a: Pulse,
  look: Look,
  age: number,
  rod: (from: Point, to: Point, radius: number, color: string) => void,
  count = 10,
) {
  if (age < 0 || age >= 0.3) return;
  const force = Math.sqrt(look.punch);
  for (let j = 0; j < count; j++) {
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
