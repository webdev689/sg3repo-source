// What the survey's page asks of the worker that draws, and what it hears back.
import type { MissionType } from '../../client/src/mission/operations/deployments.ts';
import type { FieldDamage, Strike } from '../../client/src/mission/operations/fieldDamage.ts';
import type { Shape } from '../../client/src/mission/operations/geography.ts';
import type { Anim } from '../../client/src/mission/hostiles/anim.ts';
import type { XZ } from '../../client/src/mission/operations/land.ts';
import type { Camera } from '../../client/src/mission/render/g.ts';
import type { Input, Kind } from './skirmish.ts';

/** Half the width of a region: 4.19 or 8.67 square kilometres. */
export type Extent = 1024 | 1472;
/** A creature's cels in one PNG: each `w` by `h`, `cols` to a row, and each body's clips by `<action>_<dir>`. */
export interface Sheet {
  png: string;
  w: number;
  h: number;
  cols: number;
  clips: Record<string, Anim>[];
}
/** The files the build puts into the page, in base64. */
export interface Assets {
  mission: string;
  herbarium: string;
  convoy: string;
  creatures: Record<Kind, Sheet>;
  /** What the game's own loader fetches for the hands and the gun, by the address it asks for. */
  files: Record<string, string>;
  /** The HUD's faces, by family. */
  faces: Record<string, string>;
  /** What the game's own menus and chart fetch, by the address they ask for. */
  art: Record<string, string>;
}
/** The mission prototype's frame: which mission, how long since the last, and what the soldier does. */
export interface MissionAsk {
  run: number;
  seed: number;
  landing: XZ;
  /** Seconds the way out takes to arrive. */
  arrival: number;
  dt: number;
  input: Input;
  hud: [number, number];
  touch: boolean;
  steady: boolean;
  /** What the use key is called. */
  use: string;
  /** The soldier's call sign. */
  who: string;
}
export interface MissionFrame extends XZ {
  run: number;
  t: number;
  ran: number;
  downs: number;
  kills: number;
  outcome: 'out' | 'left' | 'lost' | undefined;
  /** When each job was done. */
  done: (number | undefined)[];
  /** How much of the machine is left, 0 to 1, and how each gate stands. */
  hold?: { left: number; gates: ('open' | 'shut' | 'broken')[] };
}
export interface Hit {
  kind: Strike | 'restore';
  /** Where in the picture, from its top left corner to 1, 1. */
  aim: [number, number];
}
export interface Draw {
  type: 'draw';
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
  mission?: MissionAsk | undefined;
}
/** The transmat's scan, `age` seconds in. */
export interface ScanAsk {
  type: 'scan';
  age: number;
  width: number;
  height: number;
  steady: boolean;
}
export type Ask =
  (Assets & { type: 'start'; canvas: OffscreenCanvas; hud: OffscreenCanvas; front: OffscreenCanvas }) | Draw | ScanAsk;

export interface Frame {
  type: 'frame';
  cam: Camera;
  visibility: number;
  front: number;
  feedback: string;
  damage: FieldDamage['state'];
  /** The wall bays and shutters that are down. */
  gaps: string[];
  walk: boolean;
  epoch: number;
  mission?: MissionFrame | undefined;
}
/** `scanned` once a scan is on the screen. */
export type Answer = { type: 'ready' } | { type: 'error'; why: string } | { type: 'scanned'; age: number } | Frame;
