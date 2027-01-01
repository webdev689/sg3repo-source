import type { MeleeId } from '../../../shared/crew/melee.ts';
import type { ArmoryChoice, ArmoryState, BladeState, Foundry } from '../../../shared/armory.ts';
// How the mission runs in the page: its own WebAssembly (`crates/mission-wasm`), one run per instance, made from the
// saved file, the settings and a seed, and stepped a tick at a time at the rules' 60 Hz, the same to the bit as the
// crate natively. JSON crosses both ways: the input a tick applies, the events it said, its state under logic.js's own
// names (`p.x`, `host[i].status`), and the file as the reference saves it. The module is held to the exports this
// build was made with before anything runs it.

import type { FieldSoldier } from '../../../shared/fieldSoldier.ts';
import type { LootHaul, MissionLoot } from '../../../shared/loot.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import type { Grenade, Supplies, SupplyTier, Throwable } from '../../../shared/crew/supplies.ts';
import type { MissionEnemy, Volley, Well } from './enemies.ts';
import type {
  ConquestState,
  ExpeditionState,
  FieldFront,
  HoldState,
  LandState,
  Opening,
  SortieState,
} from './operation.ts';
import type { DirectorSource } from './director.ts';
import type { MissionInput } from './input.ts';
import type { Crater, HeavyGun, OrdnanceEvent, OrdnanceState } from './ordnance.ts';
import type { DroneState, Kits, SquadState } from './squad.ts';
export type { DroneState } from './squad.ts';
import { inputJson, missionWasm } from './missionWasm.ts';
import type { MotorState } from './vehicles.ts';

/** A step of the mission, in the order the rules list them. */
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
  | 'repair'
  | 'depart'
  | 'chase'
  | 'tank'
  | 'axis'
  | 'boarding'
  | 'commission'
  | 'foundries'
  | 'pledge'
  | 'meeting'
  | 'orbit'
  | 'operation';

/** A deployed mission owns the field only after the opening and outside the ship. */
export const onOperation = (step: Step) => step === 'operation';

/** A gun: the four on the wreck's wall, one a Foundry, and those a commander calls down. */
export type Gun = 'Crimson' | 'Jovian' | 'Saturnian' | 'Dorset' | HeavyGun;

/** New expeditions keep the deployed soldier separate from the account and its commander. */
export interface IntroFile {
  readonly seed: number;
  readonly vessel: string;
  readonly livery: number;
  /** The coat on the steel inside (`platform/interiors.ts`): absent for the command room's own. */
  readonly interior?: number;
  /** The levels of its modules, two bits each (`platform/vesselModules.ts`): absent while all are basic. */
  readonly modules?: number;
  /** The rank bought of each piece of ordnance, by its id (`platform/ordnance.ts`): absent for none. */
  readonly ordnance?: Readonly<Record<string, number>>;
  /** The four pieces its commander brings, by id: absent for the four every vessel is issued. */
  readonly brought?: readonly string[];
  readonly commander: boolean;
  readonly kills?: number;
  /** An opened intake without a weapon choice resumes on the near side of the weld. */
  readonly intakeOpen?: true;
  readonly intakeCut?: number;
  readonly westCut?: number;
  /** Only the carried primary leaves a gap on the wall. */
  readonly rack?: number;
  /** Returned refits override the seeded kit for that variant. */
  readonly rackFits?: readonly ArmoryChoice[];
}

/** Search through the wreck. The room owns each interaction, hit and change of objective. */
export interface HollowState {
  readonly taken: boolean;
  readonly pickup: boolean;
  readonly canCut: boolean;
  readonly signal?: string;
  readonly cuts: number;
  readonly threats: number;
  readonly beat: number;
  readonly since: number;
  readonly target: { x: number; z: number };
  readonly seals: readonly {
    x: number;
    y: number;
    z: number;
    w: number;
    /** Mission time of the cut. Negative while intact. */
    broken: number;
  }[];
}

/** Only revealed wall mounts cross the simulation boundary. */
export interface RackState {
  readonly opening?: Opening;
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

/** The pilot's file. One of practice, never kept, has `practice`, `drill` and `steel`; `vaultFrags` is the vault's. */
export interface MissionFile {
  readonly intro?: IntroFile;
  readonly rescueDone?: true;
  /** Points on the deployed soldier’s service record. Legacy recruits start at zero. */
  readonly soldierServicePoints?: number;
  readonly haul?: LootHaul;
  /** What the crew bought for every mission, which only the file a mission is begun with says. */
  readonly supplies?: Supplies;
  readonly version: 3;
  readonly seenVault: boolean;
  readonly alias: string;
  readonly look: Readonly<Record<LookPart, number>>;
  readonly origin: number;
  readonly path: number;
  readonly starter: Foundry | '';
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
  /** Who the player is on a mission, which the page says of its own run: no file keeps it. */
  readonly pilot?: Starfarer;
  /** The headwear and outfits bought, a bit each: absent before the first. */
  readonly wardrobe?: Readonly<Record<'headset' | 'outfit', number>>;
  /** The title the commander chose, by its number (`commanderCareer.ts`): absent for none. */
  readonly title?: number;
}

/** Something the run said, in the order logic.js calls its hooks: a sound (no voice plays nothing), a scene, a save
 *  (the file's JSON, to keep unless it is practice), a line for screen readers, the crossing's end, the debrief, a
 *  defeat, player damage at an impact, sparks for the page to make from their seed, and every spark gone. */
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
      readonly kind: 'damage';
      readonly id: number;
      readonly born: number;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      /** Health actually lost, in the Armory's damage units. */
      readonly amount: number;
      readonly result: 'hit' | 'weak' | 'break' | 'kill';
    }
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
  | OrdnanceEvent
  | { readonly kind: 'clear' };

export interface RescueState {
  readonly phase: 'find' | 'lift' | 'carry' | 'lower' | 'blast' | 'aid' | 'revive' | 'loss' | 'done';
  readonly age: number;
}

/** What the utility slot has, in the hand or a press away, and how many: a consumable, and the milliseconds it is into
 *  its part of the film, or the Repair Tool, how it runs and the machine it is held to. */
export interface UtilityState {
  readonly held: boolean;
  readonly stock: number;
  readonly item:
    | {
        readonly kind: 'medkit' | 'ammoCrate' | DroneState['kind'];
        readonly grade: number;
        readonly phase: 'idle' | 'enter' | 'use';
        readonly ms: number;
      }
    | {
        readonly kind: 'repairTool';
        readonly grade: number;
        readonly near?: number | null;
        readonly target: {
          readonly mechanical: true;
          readonly category: 'vehicle';
          readonly bent?: true;
          readonly hp: number;
          readonly max: number;
        } | null;
        readonly approved: boolean;
        readonly contact?: number | null;
        readonly up: number;
        readonly advance: number;
        readonly rest: number;
        readonly spin: number;
        readonly braced: number;
      };
}

/** A brood pod: where it surfaces, where its root runs from, when it hatches, and how it ended. */
export interface Pod {
  readonly id: number;
  readonly kind: 'pod';
  readonly x: number;
  readonly z: number;
  readonly fromX: number;
  readonly fromZ: number;
  readonly born: number;
  readonly hatch: number;
  readonly hatched: number | null;
  readonly cancelled: number | null;
  readonly shot: boolean;
}

/** The run's state, every field logic.js's `r` holds that the pictures and the sounds read, under its names. `dead`
 *  is a flag where the reference kept 0 or 1. */
export interface MissionState extends MotorState, OrdnanceState {
  readonly land?: LandState;
  /** Room time in seconds and the world bearing back inside the deployment area. */
  readonly returnToArea?: { readonly left: number; readonly span: number; readonly bearing: number };
  readonly hold?: HoldState;
  readonly expedition?: ExpeditionState;
  readonly sortie?: SortieState;
  readonly conquest?: ConquestState;
  readonly front?: FieldFront;
  /** The worlds whose supplies the squad's side of the war has, on a mission (`worlds.rs`). */
  readonly worlds?: readonly string[];
  /** The soldiers of a mission, the player's own among them. */
  readonly squad?: SquadState;
  /** The opening's low panels: their bounds, and what has been shot off them. */
  readonly cover: readonly {
    readonly x: number;
    readonly z: number;
    readonly high: number;
    readonly side: boolean;
    readonly hp: number;
    readonly at: number;
    readonly dx: number;
    readonly dz: number;
    readonly scar: number;
  }[];
  /** What blasts have dug out of the open ground. */
  readonly craters: readonly Crater[];
  readonly rack?: RackState;
  readonly hollow?: HollowState;
  readonly blade?: BladeState;
  readonly melee?: MeleeId;
  readonly meleeTier?: number;
  readonly meleePlus?: number;
  readonly armory?: ArmoryState;
  /** The holstered conventional gun. While a support weapon is in hand, armory retains the last selected gun. */
  readonly otherArmory?: ArmoryState;
  readonly soldier?: FieldSoldier;
  readonly well?: Well;
  readonly rescue?: RescueState | null;
  readonly loot?: MissionLoot;
  readonly utility?: UtilityState;
  readonly utilityEmpty?: true;
  readonly drone?: DroneState;
  /** What the slot last gave, and when. */
  readonly utilityConfirmation?: { readonly kind: 'medkit' | 'ammoCrate'; readonly at: number };
  readonly furthestZ?: number;
  readonly bridge?: number;
  readonly fallAt?: number;
  readonly scoutAge?: number;
  readonly step: Step;
  readonly t: number;
  readonly age: number;
  readonly act: number;
  readonly action: 'idle' | 'fire' | 'reload' | 'equip' | 'throw' | 'frag' | 'fill' | 'orbitals';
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
    readonly stam: number;
    readonly vx: number;
    readonly vz: number;
    readonly bob: number;
    readonly tired: boolean;
    /** Whether this soldier is in boarding range, including the room's height check. */
    readonly inRing?: boolean;
    readonly motion?: {
      readonly kind: 'ground' | 'jump' | 'fall' | 'slide' | 'mantle' | 'climb' | 'boost';
      /** While grounded after a jump, the clock counts from actual contact. */
      readonly landing?: 'jump' | 'boost';
      readonly clipped?: boolean;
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
      /** The ticks a boost charges for, and the stamina it takes, where the pack's rank sets them. */
      readonly recharge?: number;
      readonly takes?: number;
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
    readonly fracture?: boolean;
    readonly base?: number;
    readonly opening?: Opening;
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
  /** Interleaved Fletcher rounds on the two rotary guns, null for an unmodified fire lane. */
  readonly fletcher?: readonly (readonly [x: number, z: number] | null)[];
  readonly brood: readonly Pod[];
  readonly note: {
    readonly who: string;
    readonly text: string;
    readonly end: number;
    readonly born: number;
  } | null;
  readonly wave: number;
  readonly shake: number;
  readonly hit: number;
  readonly hurt: number;
  readonly hitKind: '' | 'hit' | 'kill' | 'guard';
  readonly incoming?: readonly { readonly born: number; readonly bearing: number; readonly loss: number }[];
  readonly from: number | null;
  readonly marks: readonly {
    readonly x: number;
    readonly z: number;
    readonly type: 'ichor' | 'fracture' | 'scorch' | 'seep';
    readonly radius: number;
    readonly level: number;
    readonly seed: number;
    readonly born: number;
  }[];
  /** The Bulwark's rupture flash. `y` is its height. */
  readonly discharge: { readonly x: number; readonly y: number; readonly z: number; readonly born: number } | null;
  /** A Bulwark strike landing, and where its two middle claws struck the deck; `contactMask` skips a broken side. */
  readonly shock:
    | (Volley & {
        readonly born: number;
        readonly contactX: number;
        readonly contactZ: number;
        readonly contactMask: number;
        readonly clawHits: readonly [readonly [number, number], readonly [number, number]];
      })
    | null;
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
  readonly support?: {
    selected: number;
    available: boolean[];
    cooldown: number[];
    strikes: number;
    flight: null | { slot: number; age: number; x: number; z: number; reach?: number };
    /** The landed supply crate; `near` once it is in the player's reach. */
    crate: null | { x: number; z: number; near: boolean };
    /** The others that lie there for the player, where more than one commander calls them. */
    crates?: readonly { readonly x: number; readonly z: number }[];
    target: null | { x: number; z: number; covered?: true; reach?: number };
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
  /** From the simulation. The next bore relative to input, the last fired direction in world space
   * and the same handling multiplier that the crew, attachments and weapon perks contributed. */
  readonly kick?: {
    readonly yaw: number;
    readonly pitch: number;
    readonly shotYaw: number;
    readonly shotPitch: number;
    readonly power: number;
  };
  readonly walk: number;
  readonly door: number;
  readonly kills: number;
  readonly alarm: number;
  readonly used: Readonly<Record<string, number>>;
  readonly repair: number;
  readonly amount: number | null;
  readonly frag: {
    /** Frags omit kind. Common Frags omit grade too. */
    readonly kind?: Grenade;
    readonly grade?: SupplyTier;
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
  /** The next to be thrown, or the one in the hand: absent for a Common Frag. */
  readonly grenade?: { readonly kind: Throwable; readonly grade: SupplyTier };
  /** While a tutorial seal is closed, the room reports whether it would accept a throw now. */
  readonly canFrag?: boolean;
  readonly entry: { readonly yaw: number; readonly pitch: number } | null;
  readonly profile: MissionFile;
  readonly options: MissionOptions;
  readonly saved: MissionFile | null;
}

/** A run of the mission. */
export interface Mission extends DirectorSource {
  /** A run at the title, in place of any before: `saved` is the file the crossing resumes, as `JSON.parse` read it
   *  (anything that is no file is none), and `seed` (a whole number to 2³²) seeds its generators. Throws if the
   *  module refuses it, keeping the run before. */
  make(saved: unknown, options: MissionOptions, seed: number): void;
  /** Puts the run's player down on a mission's own ground, `land`, to hold the place `orders` give, both the whole
   *  numbers `land.rs` and `hold.rs` read, with the squad of `kits` beside them or alone. Throws if they are not a
   *  mission, the run as it was. */
  deploy(land: Uint8Array, orders: Uint8Array, kits?: Kits): void;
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

/** What a make and a tick answer, by their numbers. */
const MADE = ['made', 'not a start', 'busy'];
const DEPLOYED = ['deployed', 'no run', 'not a mission'];
const TICKED = ['ticked', 'no run', 'not an input', 'busy'];

/** The mission of the compiled `mission-wasm` module. Throws if the module is not its door: other exports. */
export function missionFrom(module: WebAssembly.Module, developer = false): Mission & { separate: () => Mission } {
  const { exports, lent, handed, read, state, director } = missionWasm(module, developer);
  return {
    // Share compiled code only. Practice never borrows the campaign instance or its event queue.
    separate: () => missionFrom(module, developer),
    make(saved, options, seed) {
      const made = handed({ saved, options, seed }, (address, length) => exports.mission_make(address, length));
      if (made !== 0) throw new Error(`mission.wasm refused the run: ${MADE[made] ?? String(made)}`);
    },
    tick(input = {}) {
      const ticked = lent(inputJson(input), (address, length) => exports.mission_tick(address, length));
      if (ticked !== 0) throw new Error(`mission.wasm refused a tick: ${TICKED[ticked] ?? String(ticked)}`);
    },
    deploy(land, orders, kits) {
      const squad = kits ? new TextEncoder().encode(JSON.stringify(kits)) : new Uint8Array();
      const deployed = lent(land, (...ground) =>
        lent(orders, (...sent) => lent(squad, (...guns) => exports.mission_deploy(...ground, ...sent, ...guns))),
      );
      if (deployed !== 0) throw new Error(`mission.wasm refused to deploy: ${DEPLOYED[deployed] ?? String(deployed)}`);
    },
    events: () => read(exports.mission_events()) as MissionEvent[],
    director: director(exports.mission_director),
    state: () => state(exports.mission_state()),
    profile: () => read(exports.mission_profile()) as MissionFile | null,
    fingerprint: () => BigInt.asUintN(64, exports.mission_fingerprint()),
    agreement: () => BigInt.asUintN(64, exports.mission_agreement()),
  };
}

/** The mission's module did not download or compile: the connection's doing, or a cache's, not the module's. */
export class MissionNotLoaded extends Error {}

/** How long a download that failed is left before it is asked for again, milliseconds. */
const AGAIN_MS = 2000;

/** The mission's module, fetched and compiled, and asked for once more where that fails. Throws `MissionNotLoaded`
 *  where it fails again. */
export function loadModule(): Promise<WebAssembly.Module> {
  const url = new URL('../../../generated/wasm/mission.wasm', import.meta.url);
  const compiled = () => WebAssembly.compileStreaming(fetch(url));
  return compiled()
    .catch(() => new Promise((again) => setTimeout(again, AGAIN_MS)).then(compiled))
    .catch((error: unknown) => {
      throw new MissionNotLoaded(`${url.pathname.split('/').at(-1)} did not load: ${String(error)}`);
    });
}

/** The mission, loaded as the page starts. */
export const loadMission = async () => missionFrom(await loadModule());
