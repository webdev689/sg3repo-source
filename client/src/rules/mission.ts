import type { ArmoryChoice, ArmoryState, BladeState, Foundry } from '../../../shared/armory.ts';
// How the mission runs in the page: its own WebAssembly (`crates/mission-wasm`), one run per instance, made from the
// saved file, the settings and a seed, and stepped a tick at a time at the rules' 60 Hz, the same to the bit as the
// crate natively. JSON crosses both ways: the input a tick applies, the events it said, its state under logic.js's own
// names (`p.x`, `host[i].status`), and the file as the reference saves it. The module is held to the exports this
// build was made with before anything runs it.

import type { LootHaul, MissionLoot } from '../../../shared/loot.ts';
import { exportsUnlike, takeOut } from '../../../shared/doors.ts';

/** A step of the mission, in the order the campaign plays them. */
export type Step =
  | 'title'
  | 'crossing'
  | 'account'
  | 'survey'
  | 'descent'
  | 'wake'
  | 'create'
  | 'eyes'
  | 'history'
  | 'radio'
  | 'search'
  | 'breach'
  | 'survivors'
  | 'throw'
  | 'inbound'
  | 'heavy'
  | 'vault'
  | 'awaken'
  | 'boss'
  | 'exit'
  | 'emerge'
  | 'pad'
  | 'siege'
  | 'strafe'
  | 'extract'
  | 'transit'
  | 'commission'
  | 'boarding'
  | 'meeting'
  | 'orbit';

/** A gun: the four a history issues, and the heavy one the beacon brings. */
export type Gun = 'Crimson' | 'Jovian' | 'Saturnian' | 'Dorset' | 'Gatling';

/** New expeditions keep the deployed soldier separate from the account and its commander. */
export interface IntroFile {
  readonly seed: number;
  readonly vessel: string;
  readonly livery: number;
  readonly commander: boolean;
  readonly kills?: number;
  /** An opened intake without a weapon choice resumes on the near side of the weld. */
  readonly intakeOpen?: true;
  /** Only the carried primary leaves a gap on the wall. */
  readonly rack?: number;
  /** Returned refits override the seeded kit for that variant. */
  readonly rackFits?: readonly ArmoryChoice[];
}

/** Only revealed wall mounts cross the simulation boundary. */
export interface RackState {
  readonly broken: number;
  readonly supply: { x: number; z: number };
  readonly slots: readonly { foundry: Gun; variant: number; sight: number; weapon: string; x: number; z: number }[];
  readonly near: number;
  readonly taken: number;
}

/** A part of the pilot's look, each a choice by its number. */
export type LookPart = 'face' | 'skin' | 'hair' | 'beard' | 'color' | 'headset' | 'outfit';

/** The settings: aim assistance, the gentler damage, and the steadier camera and shorter films. */
export interface MissionOptions {
  readonly assist: boolean;
  readonly story: boolean;
  readonly steady: boolean;
}

/** The pilot's file, as the reference saves it. `practice`, `drill` and `steel` are on a practice file only, which is
 *  never kept; `vaultFrags` once the vault is reached. */
export interface MissionFile {
  readonly intro?: IntroFile;
  readonly rescueDone?: true;
  /** Points on the deployed soldier’s service record. Legacy recruits start at zero. */
  readonly soldierServicePoints?: number;
  readonly haul?: LootHaul;
  readonly version: 3;
  readonly seenVault: boolean;
  readonly tags: number;
  readonly alias: string;
  readonly look: Readonly<Record<LookPart, number>>;
  readonly origin: number;
  readonly path: number;
  readonly starter: Exclude<Gun, 'Gatling'> | '';
  readonly armory?: ArmoryChoice;
  readonly pledge: Foundry | null;
  readonly planet: string;
  readonly save: Step;
  readonly cleared: boolean;
  readonly practice?: true;
  readonly drill?: true;
  readonly steel?: boolean;
  readonly vaultFrags?: number;
  readonly boostPack?: boolean;
}

/** A key's ask of the run. */
export type MissionCommand =
  | 'selectGatling'
  | 'selectSupply'
  | 'selectStrike'
  | 'cancelOrbital'
  | 'selectBoost'
  | 'skip'
  | 'frag'
  | 'ordnance'
  | 'use'
  | 'reload'
  | 'switch'
  | 'primary'
  | 'secondary'
  | 'jump'
  | 'crouch'
  | 'blade'
  | 'quick'
  | 'utility';

/** What a tick applies before it steps, in order: a command, or what the shell's buttons and forms enter. Each is
 *  refused where the shell would not offer it. */
export type MissionAct =
  | MissionCommand
  | 'begin'
  | 'boardVessel'
  | 'practiceVault'
  | 'throwDrill'
  | 'steel'
  | 'pause'
  | { readonly armory: ArmoryChoice }
  | { readonly account: string }
  | { readonly look: Readonly<Record<LookPart, number>> }
  | { readonly wardrobe: { readonly outfit: number; readonly headset: number } }
  | { readonly commission: { readonly name: string; readonly livery: number } }
  | { readonly pledge: { readonly origin: number; readonly path: number; readonly foundry: number } }
  | { readonly history: { readonly origin: number; readonly path: number } }
  | { readonly editLook: { readonly origin: number; readonly path: number } }
  | { readonly retry: boolean }
  | { readonly options: MissionOptions }
  | { readonly title: boolean };

/** What the player holds through a tick (moves and turns from -1 to 1, absent as 0), the look the mouse or a finger
 *  left the player at, as `[yaw, pitch]` radians, which the run takes where play is under way, and what it applies
 *  first. */
export interface MissionInput {
  readonly x?: number;
  readonly z?: number;
  readonly turn?: number;
  readonly tilt?: number;
  readonly sprint?: boolean;
  readonly aim?: boolean;
  readonly fire?: boolean;
  /** Continuous input, separate from the one-shot Use command. */
  readonly interact?: boolean;
  readonly look?: readonly [number, number];
  readonly acts?: readonly MissionAct[];
}

/** Something the run said, in the order logic.js calls its hooks: a sound (no voice plays nothing), a scene, a save
 *  (the file's JSON, to keep unless it is practice), a line for screen readers, the crossing's end, the debrief, a
 *  defeat, sparks for the page to make from their seed, and every spark gone. */
export type MissionEvent =
  | {
      readonly kind: 'fx';
      readonly name: string;
      readonly pan: number;
      readonly voice: string | null;
      /** Where an enemy makes it. */
      readonly at?: readonly [x: number, z: number];
    }
  | { readonly kind: 'scene'; readonly step: Step; readonly prev: Step }
  | { readonly kind: 'save'; readonly profile: string }
  | { readonly kind: 'announce'; readonly text: string }
  | { readonly kind: 'cross' }
  | { readonly kind: 'finish' }
  | { readonly kind: 'defeat' }
  | {
      readonly kind: 'burst';
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly color: string;
      readonly count: number;
      readonly speed: number;
      readonly born: number;
      readonly seed: number;
    }
  | { readonly kind: 'clear' };

/** A point on the floor. */
interface Spot {
  readonly x: number;
  readonly z: number;
}

/** The Bulwark's volley: its tracks, each from and to, its phase, reach, power and clock. */
interface Volley {
  readonly tracks: readonly (readonly [Spot, Spot])[];
  readonly phase: number;
  readonly radius: number;
  readonly power: number;
  readonly start: number;
  readonly finish: number;
}

/** The relay encounter adds these to the actor, without expanding the wreck roster. */
export interface SoldierState {
  /** Ballistics from the simulation. Never re-aim a fired round to follow the camera. */
  rifle?: {
    aim: [number, number, number];
    tracer: [number, number, number];
    fired: number | null;
    reloading: boolean;
    suppressed: number;
    facing: number;
    heading?: number;
    step?: number;
    burst?: number;
    rounds?: number;
  };
  fall?:
    | 'chest'
    | 'gut'
    | 'back'
    | 'neck'
    | 'head'
    | 'arm'
    | 'elbow'
    | 'leg'
    | 'knee'
    | 'cross'
    | 'blast'
    | 'gib'
    | 'reach'
    | 'crawl'
    | 'clutch'
    | 'sky';
  limp?: boolean;
  finishSide?: -1 | 1;
  finishAt?: number;
  finishZone?: 'head' | 'chest' | 'gut' | 'arm' | 'leg' | 'blast';
  downYaw?: number | null;
}

// The room clips both the tell and the live beam. Coordinates are world points, including deck height.
export interface FlickerState {
  state: 'listen' | 'idle' | 'walk' | 'charge' | 'fire' | 'shift' | 'recover' | 'stun' | 'death';
  tick: number;
  ready?: number;
  yaw: number;
  locked: boolean;
  demo: boolean;
  invulnerable: boolean;
  burst: boolean;
  backing: boolean;
  ray?: [number, number, number];
  shift?: { from: [number, number, number]; to: [number, number, number] };
}

export type BladeCut = 'left' | 'right' | 'rise' | 'plunge';

/** An enemy, as logic.js keeps it. */
export interface MissionEnemy extends SoldierState {
  readonly bladeCut?: BladeCut;
  readonly flicker?: FlickerState;
  readonly wounds?: readonly { readonly born: number; readonly j: number }[];
  readonly kind: 'skitter' | 'husk' | 'bulwark' | 'soldier';
  readonly x: number;
  readonly z: number;
  readonly id: number;
  readonly t: number;
  readonly appearance: number;
  readonly lift?: number;
  readonly contact?: 'scout' | 'vent' | 'rush';
  readonly stumble?: number;
  readonly hp: number;
  readonly full: number;
  readonly status: 'walk' | 'idle' | 'attack' | 'death';
  readonly age: number;
  readonly hurt: number;
  readonly cool: number;
  readonly mask: number;
  readonly parts: readonly [number, number, number];
  readonly round: number;
  readonly wind: boolean;
  readonly dealt: boolean;
  readonly volley: Volley | null;
  readonly echo: readonly ({ readonly was: number; readonly born: number } | null)[] | null;
  readonly shattered: number | null;
  readonly lastBreak: number | null;
  readonly downAt: number | null;
  readonly killAt: number | null;
}

/** The run's state, every field logic.js's `r` holds that the pictures and the sounds read, under its names. `dead`
 *  is a flag where the reference kept 0 or 1; `random` and `scatter` are the run's two generators. */
export interface RescueState {
  readonly phase: 'find' | 'lift' | 'carry' | 'lower' | 'blast' | 'aid' | 'revive' | 'loss' | 'done';
  readonly age: number;
}

export interface MissionState {
  readonly rack?: RackState;
  readonly blade?: BladeState;
  readonly armory?: ArmoryState;
  readonly rescue?: RescueState | null;
  readonly loot?: MissionLoot;
  readonly furthestZ?: number;
  readonly bridge?: number;
  readonly fallAt?: number;
  readonly scoutAge?: number;
  readonly step: Step;
  readonly t: number;
  readonly age: number;
  readonly act: number;
  readonly action: 'idle' | 'fire' | 'reload' | 'equip' | 'throw' | 'frag';
  readonly paused: boolean;
  readonly dead: boolean;
  readonly ammo: Readonly<Partial<Record<Gun, number>>>;
  readonly gun: Gun | null;
  readonly p: {
    readonly x: number;
    readonly z: number;
    readonly y: number;
    readonly yaw: number;
    readonly pitch: number;
    readonly hp: number;
    readonly lag: number;
    readonly regen: number;
    readonly stam: number;
    readonly vx: number;
    readonly vz: number;
    readonly bob: number;
    readonly tired: boolean;
    readonly motion?: {
      readonly kind: 'ground' | 'jump' | 'fall' | 'slide' | 'mantle' | 'climb' | 'boost';
      readonly tick: number;
      readonly height: number;
      readonly velocity?: number;
      readonly low: boolean;
      readonly crouch: number;
      readonly ledge: number;
      readonly from?: readonly [number, number, number];
      readonly to?: readonly [number, number, number];
      readonly impact: number;
      readonly armed: boolean;
      readonly charge: number;
    };
  };
  readonly contactClosed?: boolean;
  readonly ramps: readonly { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }[];
  readonly walls: readonly {
    x: number;
    z: number;
    w: number;
    d: number;
    high: number;
    kind: 'hull' | 'frag' | 'mantle' | 'climb';
    readonly turbine?: boolean;
    broken: number;
  }[];
  readonly sites: readonly {
    readonly x: number;
    readonly z: number;
    readonly radius: number;
    readonly alerted: boolean;
    readonly linked: boolean;
    readonly progress: number;
  }[];
  readonly host: readonly MissionEnemy[];
  readonly note: {
    readonly who: string;
    readonly text: string;
    readonly end: number;
    readonly born: number;
    readonly tag: number | null;
  } | null;
  readonly wave: number;
  readonly shake: number;
  readonly hit: number;
  readonly hurt: number;
  readonly hitKind: '' | 'hit' | 'kill' | 'guard';
  readonly incoming?: readonly { readonly born: number; readonly bearing: number; readonly loss: number }[];
  readonly from: number | null;
  readonly n: number;
  readonly marks: readonly {
    readonly x: number;
    readonly z: number;
    readonly type: 'ichor' | 'fracture' | 'scorch' | 'seep';
    readonly radius: number;
    readonly level: number;
    readonly seed: number;
    readonly born: number;
  }[];
  readonly discharge: { readonly x: number; readonly y: number; readonly z: number; readonly born: number } | null;
  readonly shock: (Volley & { readonly born: number }) | null;
  readonly trace: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly born: number;
    readonly beam: boolean;
    readonly kind: Gun;
    readonly impact: boolean;
    readonly organic: boolean;
  } | null;
  readonly sprint: boolean;
  readonly lastTag: number;
  readonly support?: {
    selected: 0 | 1 | 2 | 3 | 4;
    available: boolean[];
    cooldown: number[];
    strikes: number;
    flight: null | { slot: number; age: number; x: number; z: number };
    /** The landed supply crate; `near` once it is in the player's reach. */
    crate: null | { x: number; z: number; near: boolean };
    target: null | { x: number; z: number };
    impact: null | { slot: 2 | 3 | 4; x: number; z: number; age: number };
  };
  readonly ordnance: 'locked' | 'ready' | 'inbound' | 'spent';
  readonly thrown: {
    readonly origin: readonly [number, number, number];
    readonly fromX: number;
    readonly fromZ: number;
    readonly x: number;
    readonly z: number;
    readonly yaw: number;
    readonly pitch: number;
    readonly reach: number;
  } | null;
  readonly respawn: Step;
  readonly aim: number;
  readonly recoil: number;
  readonly walk: number;
  readonly stepTimer: number;
  readonly door: number;
  readonly kills: number;
  readonly alarm: number;
  readonly used: Readonly<Record<string, number>>;
  readonly repair: number;
  readonly amount: number | null;
  readonly chain: number;
  readonly lastKill: number;
  readonly frag: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly vx: number;
    readonly vy: number;
    readonly vz: number;
    readonly origin: readonly [number, number, number];
    readonly yaw: number;
    readonly pitch: number;
    readonly age: number;
    readonly born: number;
    readonly hits: readonly {
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly age: number;
      readonly born: number;
      readonly impulse: number;
    }[];
    readonly ticks: number;
    readonly out: boolean;
    readonly seed: number;
  } | null;
  readonly frags: number;
  readonly entry: { readonly yaw: number; readonly pitch: number } | null;
  readonly profile: MissionFile;
  readonly options: MissionOptions;
  readonly saved: MissionFile | null;
  readonly random: number;
  readonly scatter: number;
}

/** A run of the mission. */
export interface Mission {
  /** A run at the title, in place of any before: `saved` is the file the crossing resumes, as `JSON.parse` read it
   *  (anything that is no file is none), and `seed` (a whole number to 2³²) seeds its generators. Throws if the
   *  module refuses it, keeping the run before. */
  make(saved: unknown, options: MissionOptions, seed: number): void;
  /** Steps the run a tick of 1/60 s with `input`. Throws, the run not stepped, if there is no run or the module
   *  refuses the input. */
  tick(input?: MissionInput): void;
  /** What the run said since the last call, oldest first. */
  events(): MissionEvent[];
  /** The run's state now; null before a run is made. */
  state(): MissionState | null;
  /** The run's file now; null before a run is made. */
  profile(): MissionFile | null;
  /** A fingerprint of the run's state, every number by its bits: 0 before a run is made. */
  fingerprint(): bigint;
  /** The fingerprint of the mission's scripted campaign, pinned in `crates/mission/agreed.txt`. */
  agreement(): bigint;
}

/** The module's exports, as the mission is called. */
interface Exports {
  readonly memory: WebAssembly.Memory;
  reserve(length: number): number;
  release(address: number, length: number): void;
  mission_make(address: number, length: number): number;
  mission_tick(address: number, length: number): number;
  mission_events(): bigint;
  mission_state(): bigint;
  mission_profile(): bigint;
  mission_fingerprint(): bigint;
  mission_agreement(): bigint;
}

/** Every export the module must have, and no other, each with its kind: the compiler holds it to `Exports`. */
const KINDS: Record<keyof Exports, 'function' | 'memory'> = {
  memory: 'memory',
  reserve: 'function',
  release: 'function',
  mission_make: 'function',
  mission_tick: 'function',
  mission_events: 'function',
  mission_state: 'function',
  mission_profile: 'function',
  mission_fingerprint: 'function',
  mission_agreement: 'function',
};

/** What a make and a tick answer, by their numbers. */
const MADE = ['made', 'not a start', 'busy'];
const TICKED = ['ticked', 'no run', 'not an input', 'busy'];

/** `value`, or 0 where it is a number that is not finite. */
const finiteOr0 = (value: unknown): unknown => (typeof value === 'number' && !Number.isFinite(value) ? 0 : value);

/** The mission of the compiled `mission-wasm` module. Throws if the module is not its door: other exports. */
export function missionFrom(module: WebAssembly.Module): Mission {
  const problems = exportsUnlike(module, KINDS);
  if (problems.length > 0) throw new Error(`mission.wasm is not the mission's door: it ${problems.join(', ')}`);
  const exports = new WebAssembly.Instance(module, {}).exports as unknown as Exports;
  /** Hands `value` to `call` as JSON in memory reserved for the call, each value through `kept`: the call's answer. */
  const handed = (
    value: unknown,
    call: (address: number, length: number) => number,
    kept: (value: unknown) => unknown = (same) => same,
  ): number => {
    const bytes = new TextEncoder().encode(JSON.stringify(value, (_key, each: unknown) => kept(each)));
    const address = exports.reserve(bytes.length);
    try {
      new Uint8Array(exports.memory.buffer, address, bytes.length).set(bytes);
      return call(address, bytes.length);
    } finally {
      exports.release(address, bytes.length);
    }
  };
  /** What an export handed over, parsed. */
  const read = (packed: bigint): unknown => JSON.parse(new TextDecoder().decode(takeOut(exports, packed)));
  return {
    make(saved, options, seed) {
      const made = handed({ saved, options, seed }, (address, length) => exports.mission_make(address, length));
      if (made !== 0) throw new Error(`mission.wasm refused the run: ${MADE[made] ?? String(made)}`);
    },
    tick(input = {}) {
      // A number that is not finite reads as 0, as the rules read it; JSON would make it a null they refuse. A look
      // with one is no look, as the room reads it.
      const { look, ...rest } = input;
      const taken = look?.every(Number.isFinite) === false ? rest : input;
      const ticked = handed(taken, (address, length) => exports.mission_tick(address, length), finiteOr0);
      if (ticked !== 0) throw new Error(`mission.wasm refused a tick: ${TICKED[ticked] ?? String(ticked)}`);
    },
    events: () => read(exports.mission_events()) as MissionEvent[],
    state: () => read(exports.mission_state()) as MissionState | null,
    profile: () => read(exports.mission_profile()) as MissionFile | null,
    fingerprint: () => BigInt.asUintN(64, exports.mission_fingerprint()),
    agreement: () => BigInt.asUintN(64, exports.mission_agreement()),
  };
}

/** The mission's module did not download or compile: the connection's doing, or a cache's, not the module's. */
export class MissionNotLoaded extends Error {}

/** The mission, fetched and compiled as the page starts. Throws `MissionNotLoaded` where the module does not download
 *  or compile. */
export async function loadMission(): Promise<Mission> {
  const module = await WebAssembly.compileStreaming(
    fetch(new URL('../../../generated/wasm/mission.wasm', import.meta.url)),
  ).catch((error: unknown) => {
    throw new MissionNotLoaded(`mission.wasm did not load: ${String(error)}`);
  });
  return missionFrom(module);
}
