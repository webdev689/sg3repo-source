// What the rules tell of the soldiers who go down beside the player (`crates/mission/src/squad`), and the guns they
// go down with.
import type { ArmoryChoice, ArmoryState } from '../../../shared/armory.ts';
import type { flightCargo } from '../../../shared/crew/flightCargo.ts';
import type { Drone } from '../../../shared/crew/supplies.ts';
import type { FieldRecord } from '../../../shared/crew/fieldSources.ts';
import type { Well } from './enemies.ts';
import type { Gun, MissionState } from './mission.ts';
import type { HeavyState } from './ordnance.ts';
import type { Start } from '../../../shared/rooms/rally.ts';
import type { Chair } from './vehicles.ts';

/** What a squad goes down with: the guns, the player's own soldier's, unless it is the one in their file, and the
 *  squadmates' by pad; and who each of them is, the player first. */
export interface Kits {
  readonly me: ArmoryChoice | null;
  readonly mates: readonly ArmoryChoice[];
  readonly soldiers?: readonly FieldRecord[];
  readonly cargo?: ReturnType<typeof flightCargo>;
}

/** How a soldier on the ground is, for how many seconds, and the pad of whoever is seeing to them. */
export interface Fall {
  readonly state: 'down' | 'lift' | 'carry' | 'lower' | 'revive';
  readonly age: number;
  readonly by: number | null;
}
export type SquadOrder = 'follow' | 'hold' | 'regroup';
/** What one of them says as it happens. */
export type SquadLine = SquadOrder | 'reviving' | 'carrying' | 'up' | 'down' | 'support' | 'moving' | 'focus';

/** The commanders of a shared mission by their seat, the player's own seat, and whose each soldier is. */
export interface Company {
  readonly borrowed?: boolean;
  /** Visiting AI can take a player's orders in a private squad but never bring back personal cargo. */
  readonly relief?: readonly number[];
  /** The AI commander who sent the starfarer on each pad. */
  readonly airRoster?: readonly ({
    id: string;
    name: string;
    tag?: string;
    reserve: boolean;
    style: string | undefined;
    level: number;
  } | null)[];
  readonly seat: number;
  readonly names: readonly string[];
  /** Optional authoritative Union tags, by the same seat as names. */
  readonly tags?: readonly string[] | undefined;
  readonly badges?: Start['badges'];
  readonly owners: readonly number[];
  /** How hard the mission is, 0 for Easy to 4 for Grim. */
  readonly level: number;
}

/** A flight owned and stepped by the room. The final shot can outlive the drone. */
export interface DroneState {
  readonly kind: Drone;
  readonly grade: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly remaining: number;
  readonly left: number;
  readonly healing?: boolean;
  readonly trace?: { readonly x: number; readonly y: number; readonly z: number; readonly born: number };
  readonly spent?: number;
}

type Support = NonNullable<MissionState['support']>;

/** A soldier the player does not control. Their body, gun and action go by the names the player's own go by. */
export interface Squadmate {
  readonly slot: number;
  readonly p: Omit<MissionState['p'], 'stam' | 'tired'> & {
    /** Their health when unhurt. */
    readonly most: number;
  };
  readonly fall: Fall | null;
  /** What is in their hands: a commander's may be an ordnance weapon. */
  readonly gun: Gun;
  readonly armory: ArmoryChoice &
    Pick<ArmoryState, 'weapon' | 'mag' | 'rounds' | 'interval' | 'reload' | 'shot' | 'edge'>;
  readonly action: MissionState['action'];
  readonly act: number;
  readonly aim: number;
  readonly sprint: boolean;
  readonly hurt: number;
  readonly order: SquadOrder;
  readonly focus?: number;
  readonly focusUntil?: number;
  readonly holdAt?: readonly [number, number, number];
  readonly evacuate?: true;
  /** The pad of the soldier they are going to, or carry. */
  readonly errand: number | null;
  readonly patches: number;
  readonly kills: number;
  readonly out: boolean;
  /** The vehicle they sit in. */
  readonly aboard?: number;
  /** The actual vehicle chair, independent of the commander's Company seat. */
  readonly chair?: Chair;
  /** Seconds they have been putting a Medpatch on. */
  readonly mending: number | null;
  readonly trace: MissionState['trace'];
  /** Of a commander's own soldier on a shared mission: their seat, whether their page is gone, so that nobody plays
   *  them for now, and what they called, throw and hold. Of one nobody plays, none of it is there. */
  readonly seat?: number;
  readonly away?: boolean;
  readonly automated?: boolean;
  readonly restricted?: boolean;
  readonly flight?: Support['flight'];
  readonly impact?: Support['impact'];
  readonly thrown?: MissionState['thrown'];
  readonly frag?: MissionState['frag'];
  readonly well?: Well;
  readonly patch?: number | null;
  /** A crewmate is raising a field device. A drone in flight is reported separately. */
  readonly device?: 'ammoCrate' | Drone;
  readonly drone?: DroneState;
  /** Their Repair Tool is running on a hull. */
  readonly repairing?: true;
  readonly blade?: MissionState['blade'];
  readonly melee?: MissionState['melee'];
  readonly meleeTier?: number;
  readonly meleePlus?: number;
  /** The Boost pack currently worn by this soldier, even when somebody else called it. */
  readonly boostPack?: true;
  /** The Ordnance Pack on their back, and the pressure behind a Flamethrower's trigger. */
  readonly heavy?: Pick<HeavyState, 'pack' | 'press'>;
  /** Seconds before a commander other than the one whose they are may go on as them in Last Stand. */
  readonly held?: number;
}

export interface SquadState {
  /** The pad of the soldier the player is, 0 to 3. */
  readonly me: number;
  /** The revives the squad has left, and all the mission gave. */
  readonly charges: number;
  readonly given: number;
  readonly out: boolean;
  /** The player's own soldier, on the ground. */
  readonly fall: Fall | null;
  readonly hot: boolean;
  /** The pad of the one the player looks straight at, whom an order is then for alone. */
  readonly pointed: number | null;
  readonly said: { readonly slot: number; readonly what: SquadLine; readonly born: number } | null;
  /** What E does for whoever lies in reach, how long it has been held, and how long it takes: 0 where it is a press. */
  readonly aid: {
    readonly does: 'revive' | 'carry' | 'lower';
    readonly slot: number;
    readonly held: number;
    readonly seconds: number;
  } | null;
  readonly mates: readonly Squadmate[];
}
