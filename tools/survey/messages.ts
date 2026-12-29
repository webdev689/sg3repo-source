import type { Journey } from './crossing.ts';
import type { Impact, RecordHit } from './journal.ts';
import type { Control, Contact } from './juniperCrossing.ts';
import type { Exercise } from './fireLine.ts';
import type { VisualTier } from '../../client/src/mission/fieldPace.ts';
// What the survey's page asks of the worker that draws, and what it hears back.
import type { RegionCopy } from '../../client/src/mission/operations/regionCopy.ts';
import type { MotionInput, MotionState } from './movement.ts';
import type { MissionType } from '../../client/src/mission/operations/deployments.ts';
import type { FieldDamage, Strike } from '../../client/src/mission/operations/fieldDamage.ts';
import type { Shape } from '../../client/src/mission/operations/geography.ts';
import type { Camera } from '../../client/src/mission/render/g.ts';

/** Half the width of a region: 4.19 or 8.67 square kilometres. */
export type Extent = 1024 | 1472;
/** The files the build puts into the page, in base64. */
export interface Assets {
  actors?: string;
  meerkat?: string;
  grip?: string;
  wheel?: readonly [skin: string, table: string];
  pictures?: Record<string, string>;
  panther: string;
  armour: string;
  cabin: string;
  crew: string;
  speed: string;
  firearms: string;
  mission: string;
  herbarium: string;
  trees: string;
  understory: string;
  study: boolean;
  convoy: string;
}
export interface Hit {
  kind: Strike | 'restore';
  /** Where in the picture, from its top left corner to 1, 1. */
  aim: [number, number];
}
export interface Draw {
  crossing?: Control;
  magazine?: { ammo: number; reload: number; age: number };
  type: 'draw';
  /** Changes on a new map request even when a cached landing is revisited. */
  generation: number;
  journey?: number;
  history?: Impact[];
  economy?: boolean;
  tier?: VisualTier | undefined;
  exercise?: Exercise | undefined;

  survey?: RegionCopy | undefined;
  motion?: MotionInput | undefined;
  gun: boolean;
  aim: boolean;
  hour?: number | undefined;
  cockpit?: boolean;

  width: number;
  height: number;
  world: number;
  seed: number;
  shape: Shape;
  extent: Extent;
  /** The region is one with a walled place to hold. */
  held: boolean;
  mode: MissionType;
  missionSeed: number;
  /** The road that is closed, or -1. */
  closed: number;
  view: string;
  /** How far through the view's own slow move, 0 to 1. */
  along: number;
  cam?: Camera | undefined;
  /** Changes with the view, so a frame of the last one is not taken for this one's. */
  epoch: number;
  time: number;
  fieldTime: number;
  weather: number;
  still: boolean;
  steady: boolean;
  walk: boolean;
  hit?: Hit | undefined;
}
export type Ask =
  | (Omit<Assets, 'pictures'> & {
      type: 'start';
      baseline?: boolean;
      crossing?: boolean;
      canvas: OffscreenCanvas;
      arms: OffscreenCanvas;
    })
  | Draw;

export interface Frame {
  battle?: Contact;
  cpu?: number;
  gpu?: number;
  serial?: number;
  type: 'frame';
  journey?: Journey | undefined;
  edit?: RecordHit | undefined;
  generation: number;
  elapsed: number;
  tier?: VisualTier;
  traces?: ReturnType<FieldDamage['traces']['stats']>;

  motion?: MotionState | undefined;
  cam: Camera;
  visibility: number;
  front: number;
  feedback: string;
  damage: FieldDamage['state'];
  /** The wall bays and shutters that are down. */
  gaps: string[];
  walk: boolean;
  epoch: number;
}
export type Answer = { type: 'ready'; fallback: boolean } | { type: 'error'; why: string } | Frame;
