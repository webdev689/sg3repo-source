// What the rules tell of a mission the player goes down to (`operation.rs`): a place to hold, open country or a fight
// for command posts, the way out of each, and what its ground has lost.
import type { CargoSlot } from '../../../shared/cargo.ts';
import type { FieldCargo } from '../../../shared/fieldCargo.ts';
import type { FieldOrder, FieldAction } from '../../../shared/war/cause.ts';
import type { Find } from '../../../shared/missionPay.ts';
import type { ArmourState, CrewState } from './vehicles.ts';
import type { Army, BossForm, GuardianStrain, MissionEnemy } from './enemies.ts';

/** The wall's clear span at the floor and between the two overhanging shoulders, in local metres. */
export interface Opening {
  readonly seed: number;
  readonly left: number;
  readonly right: number;
  readonly innerLeft: number;
  readonly innerRight: number;
  readonly shoulder: number;
  readonly high: number;
}

/** A gate of a place held: where it is, the way out through it, and its bars. The times are the hold's own clock. */
export interface HoldGate {
  readonly x: number;
  readonly z: number;
  readonly outX: number;
  readonly outZ: number;
  readonly inner: boolean;
  readonly bars: 'open' | 'shut' | 'broken';
  readonly braced?: boolean;
  readonly hp: number;
  readonly full: number;
  readonly struck: number | null;
  /** When a wave was last called at it. */
  readonly called: number | null;
}

/** The transmat pad out of a mission, and the ring it takes the squad from. */
export interface WayOut {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly phase: 'locked' | 'ready' | 'arriving' | 'closing' | 'gone';
  /** Seconds left of its arrival or its stay, and the whole of either. */
  readonly clock: number;
  readonly span: number;
}

/** Something on a mission's ground for the squad to take home, and when one of them took it. */
export type FoundThing = Find & {
  readonly taken: number | null;
  /** Original ore site, including when its remaining grid is shown as a satchel. Per commander. */
  readonly ore?: 'intact' | 'broken';
  readonly item?: CargoSlot;
  readonly target?: boolean;
  readonly searched?: boolean;
  /** No stock before the first search. A paper or crew vault seal can still be present. */
  readonly stripped?: boolean;
  /** Shared authorisations. Bit 0 is the desk and bit 1 the locker. */
  readonly seals?: number;
};
/** What a mission's ground had. */
export interface Finds {
  /** Present only in a survey with an intact crew vault. */
  readonly seals?: number;
  readonly finds: readonly FoundThing[];
  readonly cargo?: FieldCargo;
  /** The commander's own packs by pad, at debrief only. */
  readonly returned?: readonly (readonly CargoSlot[])[];
  /** What the whole squad's packs hold, for everyone who went once anyone gets out. At debrief only. */
  readonly alloy?: number;
  readonly shards?: number;
  /** What the player picked up of the Credits its enemies left, once there is any. */
  readonly credits?: number;
}

/** A mission to hold a place (`hold.rs`), while the run is on one. */
export interface HoldState extends Finds {
  readonly phase: 'ready' | 'held' | 'done';
  /** Seconds into the mission, left of its phase, and the whole of that phase. */
  readonly t: number;
  readonly clock: number;
  readonly span: number;
  readonly core: {
    readonly x: number;
    readonly z: number;
    readonly hp: number;
    readonly full: number;
    readonly struck: number | null;
  };
  readonly gates: readonly HoldGate[];
  /** The machine and gate jambs share a supply of kits and a single backup circuit. */
  readonly fort?: {
    readonly power: 'standby' | 'machine' | 'gates' | 'both';
    readonly kits: number;
    readonly outage?: number;
  };
  readonly exit: WayOut;
  readonly waves: number;
  /** What use does where the player stands: how long it has been held, and how long it takes. */
  readonly use: {
    readonly does:
      'open' | 'shut' | 'take' | 'call' | 'shield' | 'grid' | 'brace' | 'repair' | 'rebuild' | 'patch' | 'reset';
    readonly held: number;
    readonly seconds: number;
  } | null;
  /** How it ended: out, finished but left behind, the machine lost, or the player down. */
  readonly outcome: Ending | null;
}
export type Ending = 'out' | 'left' | 'lost' | 'down';

interface Point {
  readonly x: number;
  readonly z: number;
}
/** A job of an open mission. A machine has seconds left of the whole of its run, and runs with a soldier within
 *  `beside` metres of it. */
export type SortieJob = Point & {
  readonly state: 'open' | 'running' | 'done';
  readonly locked?: boolean;
  readonly contested?: boolean;
  readonly fallback?: boolean;
  /** A moving crew, a marked target or a ramp entrance. */
  readonly mark?: Point;
} & (
    | { readonly task: 'station' }
    | { readonly task: 'machine'; readonly left: number; readonly span: number; readonly beside: number }
    | { readonly task: 'nest'; readonly camp: number }
    | {
        readonly task: 'carry';
        readonly to: Point;
        /** Where it was last on the ground. */
        readonly cell: Point;
        /** Whether the player has it. */
        readonly held: boolean;
        /** The pad of the other commander's soldier who has it. */
        readonly by?: number;
      }
  );
/** A place the enemy holds: a post is only guards, and a camp has nests. */
export interface SortieCamp extends Point {
  readonly size: 'post' | 'light' | 'medium' | 'heavy';
  readonly radius: number;
  readonly guards: number;
  /** Whether it is in the run, as it is with a soldier near. */
  readonly awake: boolean;
  /** When it fell. */
  readonly cleared: number | null;
  readonly nests: readonly (Point & { readonly left: number })[];
}
/** A mission over open country (`sortie.rs`), while the run is on one. */
export interface SortieState extends Finds {
  readonly trace?: Point & { readonly floor: number; readonly cleared: boolean; readonly left?: number };
  readonly order?: number;
  readonly offered?: number;
  readonly t: number;
  /** 0 for Easy to 4 for Grim. */
  readonly level: number;
  readonly jobs: readonly SortieJob[];
  readonly camps: readonly SortieCamp[];
  readonly caches: readonly (Point & { readonly opened: number | null })[];
  readonly exit: WayOut;
  /** Whether anything is after the soldier. */
  readonly hunted: boolean;
  /** The one that calls for more, by its place in `host`'s ids, and the seconds until it is heard. */
  readonly call: { readonly id: number; readonly left: number; readonly span: number } | null;
  /** The ground open under those it called: the seconds until it is, below nought those since, how many are still down
   *  there, and every place they come up. */
  readonly breach: {
    readonly left: number;
    readonly span: number;
    readonly below: number;
    readonly mouths: readonly Point[];
  } | null;
  readonly use: {
    readonly does: 'start' | 'station' | 'lift' | 'load' | 'put' | 'open' | 'take' | 'call';
    readonly held: number;
    readonly seconds: number;
  } | null;
  readonly outcome: Ending | null;
}

/** A command post: the circle it is taken in, who has it, and how far it is a side's: the squad's own at 1, the
 *  enemy's at -1. */
export interface ConquestPost extends Point {
  readonly radius: number;
  readonly holder: 'ours' | 'theirs' | null;
  readonly hold: number;
  /** How many soldiers of each side's army stand in it, the squad apart. */
  readonly near: readonly [ours: number, theirs: number];
  /** When it last changed hands. */
  readonly changed: number | null;
}
/** What a side has left to send, of how many, and how far it is through the time it must hold every post to win. */
export interface ConquestArmy {
  readonly strength: number;
  readonly full: number;
  readonly sweep: number;
}
export interface Theater {
  readonly phase: number;
  readonly variant: number;
  readonly roles: readonly number[];
  readonly scars: number;
  readonly damaged: number;
  readonly blocked: number;
  readonly event: number;
  readonly target: number;
  readonly serial: number;
  readonly started: number;
  readonly ends: number;
  readonly x: number;
  readonly z: number;
  readonly sector: number;
  readonly held: number;
  readonly beachhead: boolean;
  /** Staged objectives only. All required flags must be clear, with a squad member at any rally flag. Bit zero is A. */
  readonly required?: number;
  readonly rally?: number;
  readonly duration?: number;
  readonly counter?: boolean;
  readonly secured?: boolean;
  readonly present?: boolean;
  readonly rescues?: readonly { helper: number; patient: number; side: 'ours' | 'theirs' }[];
  readonly groups: readonly {
    x: number;
    z: number;
    side: 'ours' | 'theirs';
    count: number;
    alive?: number;
    goal: number;
    fromX: number;
    fromZ: number;
    moved: number;
    fired: number;
    tx: number;
    tz: number;
  }[];
}
export interface FieldAsset {
  kind:
    | 'transport'
    | 'convoy'
    | 'gunship'
    | 'flak'
    | 'howitzer'
    | 'turret'
    | 'barrier'
    | 'repair'
    | 'smoke'
    | 'antiTank'
    | 'closure';
  side: 'ours' | 'theirs';
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  tx: number;
  ty: number;
  tz: number;
  hp: number;
  action: number;
  eta: number;
}

/** A fight for command posts (`conquest.rs`), while the run is on one. The enemy's soldiers are the run's `host`. */
export interface ConquestState<Soldier = MissionEnemy> extends Finds {
  readonly theater?: Theater;
  readonly combined?: {
    readonly assets: readonly FieldAsset[];
    readonly board?: {
      readonly id: number;
      readonly model: string;
      readonly capture: boolean;
      readonly seats: number;
      readonly aboard: number;
    };
  };
  readonly t: number;
  /** 0 for Easy to 4 for Grim. */
  readonly level: number;
  readonly ours: Army;
  readonly theirs: Army;
  readonly attacks: boolean;
  readonly posts: readonly ConquestPost[];
  /** A friendly section's active doctrine order. Both indices start at zero. */
  readonly directive?: { readonly section: number; readonly post: number };
  /** Friendly orders, measured from the centre of each section to its next crossing. */
  readonly maneuvers?: readonly {
    readonly task: 'flank' | 'support' | 'screen';
    readonly section: number;
    readonly count: number;
    readonly x: number;
    readonly z: number;
    readonly toX: number;
    readonly toZ: number;
    readonly post: number;
  }[];
  readonly armies: readonly [ours: ConquestArmy, theirs: ConquestArmy];
  /** The soldiers who fight beside the squad. */
  readonly friends: readonly Soldier[];
  /** Whom of the squad, by pad, one of those is on his way to or over, to bring them back. */
  readonly medics: readonly number[];
  /** When the field was won. */
  readonly won: number | null;
  readonly exit: WayOut;
  readonly hunted: boolean;
  readonly use: {
    readonly does: 'call' | 'man' | 'leave' | 'take';
    readonly held: number;
    readonly seconds: number;
  } | null;
  readonly armour: ArmourState;
  readonly outcome: Ending | null;
}

/** What a mission's own ground has lost since the player landed on it: its broken solids, by their place in the bytes
 *  it was read from. */
export interface LandState {
  readonly print: number;
  readonly contact?: { readonly id: number; readonly x: number; readonly y: number; readonly z: number };
  readonly parts: readonly {
    readonly id: number;
    readonly hp: number;
    readonly at: number;
    readonly dx: number;
    readonly dz: number;
    readonly scar: number;
    readonly opening?: Opening;
  }[];
  /** The buildings and parked cars struck so far, by their first solid, once any has been: how far down each is (0
   *  whole, 1 torn open, 2 fallen), what it has left, when it last came down a stage and the way it was pushed. */
  readonly buildings?: readonly {
    readonly id: number;
    readonly stage: 0 | 1 | 2;
    readonly left: number;
    readonly at: number;
    readonly dx: number;
    readonly dz: number;
  }[];
}

/** A section, survivor or side action on the way between the squad's objectives. A clock of zero is untimed. */
export interface FieldSite extends Point, FieldAction {
  readonly id: number;
  readonly actor: number | null;
  readonly hull: number | null;
  readonly left: number;
  readonly near: number;
  readonly alarm: boolean;
  /** Authoritative presence checks. Older recordings only carry the wider alarm. */
  readonly covered?: boolean;
  readonly contested?: boolean;
  readonly escorted?: boolean;
  readonly recorder?: boolean;
  readonly progress: number;
}

/** One living patrol member's current assignment, station and actual facing in radians. */
export interface PatrolDuty {
  readonly id: number;
  readonly order:
    | 'sentry'
    | 'flank'
    | 'rear'
    | 'respond'
    | 'search'
    | 'rally'
    | 'guide'
    | 'escort'
    | 'regroup'
    | 'spot'
    | 'cover'
    | 'withdraw';
  readonly bearing: number;
  readonly to: readonly [number, number];
  /** A stationary lookout can be displaced from its assigned position by a hull. */
  readonly moving?: boolean;
  readonly contact?: true;
}

/** A local garrison and the action around it, on the same clock as the operation or defence. */
export interface FieldFront<Soldier = MissionEnemy> extends FieldOrder {
  readonly crews: readonly (Omit<CrewState, 'side'> & {
    readonly order?: 'park' | 'watch' | 'supply' | 'escort' | 'intercept' | 'cover' | 'return' | 'blocked';
  })[];
  readonly duties?: readonly PatrolDuty[];
  readonly approach?: Point & { readonly left: number };
  readonly coverLeft?: number;
  readonly t: number;
  readonly phase: 'quiet' | 'contact' | 'surge' | 'evac';
  readonly friends: readonly Soldier[];
  readonly sites: readonly FieldSite[];
  /** A single real section or crew has the net until helped or its bonus lapses. */
  readonly distress?: { readonly site: number; readonly left: number };
  readonly flight?: Point & { readonly y: number; readonly yaw: number; readonly broken: boolean };
  readonly answered?: number;
  readonly engineers?: boolean;
  readonly use: {
    readonly does: 'rescue' | 'intel' | 'escort';
    readonly recorder?: boolean;
    readonly held: number;
    readonly seconds: number;
  } | null;
  readonly strike: (Point & { readonly left: number; readonly radius: number }) | null;
  readonly saved: number;
  readonly lost: number;
  readonly radio: { readonly text: string; readonly left: number } | null;
}

/** What the room has accepted of the squad's recovery work aboard or below ground. */
export interface ExpeditionState extends Finds {
  /** Paired claw marks follow an old, noisy step across the deck. */
  readonly trace?: Point & { readonly toX: number; readonly toZ: number; readonly age: number };
  readonly contract?: {
    readonly kind: number;
    readonly phase: number;
    readonly completed: boolean;
    readonly objective: Point;
    readonly other?: Point;
    readonly action: number;
    readonly alternative: number;
    readonly offered: number;
    readonly progress: number;
    readonly mask: number;
    readonly survivor: boolean;
    readonly power: number;
    readonly clock: number;
    readonly flood: number;
    readonly leak?: Point;
    readonly loss: number;
    readonly depth: number;
    readonly rescue?: Point;
  };
  readonly acoustics?: 'duct' | 'steel' | 'hold' | 'tunnel' | 'stone' | 'chamber';
  readonly returnLine?: {
    readonly seconds: number;
    readonly strength: number;
    readonly low?: Point;
    readonly cleared: boolean;
    readonly linked: boolean;
    readonly full: boolean;
  };
  readonly lift?: number;
  /** Old patrol recordings lack a circuit. The shutter is separate from relay power. */
  readonly incident?: {
    readonly job: 0 | 1 | 2 | 3;
    readonly panel?: Point;
    readonly isolated: boolean;
    readonly intake: boolean;
    readonly spent: boolean;
    readonly age?: number;
  };
  readonly t: number;
  readonly powered: boolean;
  readonly recovered: boolean;
  readonly opened: boolean;
  readonly shortcut: boolean;
  readonly charge: number | null;
  /** Only while charging. Older recordings have no defender information. */
  readonly relayGuard?: 'self' | 'mate' | null;
  /** The room checks the sightline. Older recordings omit the guard, while null means nobody can block it. */
  readonly warning:
    | (Point & {
        readonly clock: number;
        readonly guard?: 'self' | 'mate' | null;
        readonly guardian?: BossForm;
        readonly strain?: GuardianStrain;
        readonly intercept?: boolean;
        readonly hatch?: boolean;
        readonly elite?: boolean;
        readonly rally?: boolean;
        readonly alone?: boolean;
        /** Start of the mine drop, metres above the landing. */
        readonly ceiling?: number;
      })
    | null;
  readonly exit: WayOut;
  readonly use: {
    readonly does: 'site' | 'drain' | 'panel' | 'send' | 'relay' | 'roll' | 'box' | 'release' | 'call' | 'take';
    readonly held: number;
    readonly seconds: number;
  } | null;
  readonly outcome: Ending | null;
}
