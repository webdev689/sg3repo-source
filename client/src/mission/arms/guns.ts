import type { ArmoryState, BladeState } from '../../platform/armory.ts';
// The guns and the hands' release points, as The Hollow Orbit's `arms/arms.js` carries them. The rules read the same
// figures; the drawing reads them with each gun's clips, the sheets' timing, which come with the art.

import type { Projected } from '../render/g.ts';
import type { HeavyState } from '../../rules/ordnance.ts';
import type { Player } from '../run.ts';
import type { LobSight } from './lobber.ts';

/** A clip of a weapon sheet: each cel's milliseconds, the sheet's columns, its length and whether it loops; the fire
 *  clips' recoil and events; the fluid gun's reservoir texels, `[texel, level, colour]` per cel. */
export interface Clip {
  ms: number[];
  columns: number;
  durationMs: number;
  loop: boolean;
  fluid?: number[][];
  recoilPx?: [number, number][];
  events?: { id: string; frame: number; atMs: number }[];
  sceneOffset?: [number, number][];
}

/** A gun: its name, magazine, seconds between shots, reload and its commit (when the rounds count), sound, icon cel,
 *  feed, zoom and kind; its clips by name, filled in as `Arms.ready` settles. */
export interface Gun {
  name: string;
  mag: number;
  interval: number;
  reload: number;
  fx: string;
  icon: number;
  feed: string;
  zoom: number;
  type: string;
  commit: number;
  clips: Record<string, Clip>;
}

// The ordnance weapons go by the Gatling's own timing. Their pictures come from `ordnanceArt.ts`.
const lasting = (ms: number[], loop = false): Clip => ({
  ms,
  columns: ms.length,
  durationMs: ms.reduce((sum, one) => sum + one, 0),
  loop,
});
const even = (count: number, ms: number) => Array<number>(count).fill(ms);
const carried: Record<string, Clip> = {
  Idle: lasting([360, 290, 320, 350, 330, 300], true),
  Walk: lasting(even(8, 110), true),
  AimWalk: lasting(even(8, 110), true),
  ADS: lasting([100], true),
  Reload: lasting(even(68, 40)),
  Raise: lasting(even(10, 20)),
  Lower: lasting(even(8, 20)),
  Sprint: lasting(even(8, 80), true),
};

/** The guns, by their key. */
export const guns: Record<string, Gun> = {
  Crimson: {
    name: 'Claret',
    mag: 24,
    interval: 0.32,
    reload: 1.52,
    fx: 'plasma',
    icon: 0,
    feed: 'heat',
    zoom: 1,
    type: 'rifle',
    commit: 1.12,
    clips: {},
  },
  Jovian: {
    name: 'Horizon',
    mag: 24,
    interval: 0.32,
    reload: 1.41,
    fx: 'gun',
    icon: 4,
    feed: 'fluid',
    zoom: 1,
    type: 'rifle',
    commit: 0.93,
    clips: {},
  },
  Saturnian: {
    name: 'Furrow',
    mag: 24,
    interval: 0.27,
    reload: 1.312,
    fx: 'beam',
    icon: 8,
    feed: 'charge',
    zoom: 1.12,
    type: 'rifle',
    commit: 1.006,
    clips: {},
  },
  Dorset: {
    name: 'Sentry',
    mag: 24,
    interval: 0.32,
    reload: 1.56,
    fx: 'auto',
    icon: 12,
    feed: 'magazine',
    zoom: 1,
    type: 'rifle',
    commit: 1.064,
    clips: {},
  },
  Gatling: {
    name: 'Gatling',
    mag: 72,
    interval: 0.12,
    reload: 2.72,
    fx: 'gatling',
    icon: 16,
    feed: 'drum',
    zoom: 1.4,
    type: 'gatling',
    commit: 2.12,
    clips: {},
  },
  Flamethrower: {
    name: 'Flamethrower',
    mag: 352,
    interval: Infinity,
    reload: 2.72,
    fx: 'flameStart',
    icon: 100,
    feed: 'fuel',
    zoom: 1,
    type: 'flamethrower',
    commit: 1.92,
    clips: carried,
  },
  Lobber: {
    name: 'Lobber',
    mag: 6,
    interval: 0.56,
    reload: 2.72,
    fx: 'lobFire',
    icon: 101,
    feed: 'grenades',
    zoom: 1,
    type: 'lobber',
    commit: 1.92,
    clips: carried,
  },
};

/** Where the beacon leaves the hand: logical pixels of the 768×432 view, and its depth. */
export const release = { x: 328, y: 228, depth: 0.765 };

/** Where the frag leaves the hand: logical pixels of the 768×432 view, and its depth. */
export const fragRelease = { x: 490, y: 134, depth: 0.73 };

/** What the hands show of an ordnance weapon beside its rounds. */
export interface HeavyHands extends HeavyState {
  /** How brightly fires near the hands light them, and how fast their owner goes sideways. */
  lit: number;
  lean: number;
  sight?: LobSight | undefined;
  /** The Lobber's marks under the reticle, for how far a shot has dropped, and whether one fired now would reach an
   *  enemy. */
  ticks?: readonly number[];
  reach?: boolean;
}

/** The game's snapshot of the player's hands, as `Arms.draw` and `Arms.muzzle` read it. */
export interface WeaponState {
  armory?: ArmoryState;
  blade?: BladeState;
  motion?: Player['motion'];
  bloom?: number;
  gripPoint?: Projected;
  gun: string | null;
  heavy?: HeavyHands;
  /** The seconds the player still burns. */
  alight?: number;
  action: string;
  aim: number;
  age?: number;
  ammo?: number;
  walk?: number;
  sprint?: boolean;
  stepPhase?: number;
  time?: number;
  steady?: boolean;
  tone?: string | number;
  skin?: string | number;
  hud?: boolean;
  hp?: number;
  lagHp?: number;
  maxHp?: number;
  maxStamina?: number;
  /** Whoever carries the gun keeps count, and it runs low. */
  counted?: boolean;
  stamina?: number;
  tired?: boolean;
  orbitalWrist?: number;
  secondary?: string | null;
  secondaryAmmo?: number;
  hit?: number;
  fatal?: boolean;
  hurt?: number;
  fromAngle?: number;
  yaw?: number;
  contrast?: boolean;
  ordnance?: string;
  ordnanceAge?: number;
}
