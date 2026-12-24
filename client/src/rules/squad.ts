// What the rules tell of the soldiers who go down beside the player (`crates/mission/src/squad`), and the guns they
// go down with.
import type { ArmoryChoice, ArmoryState } from '../../../shared/armory.ts';
import type { Gun, MissionState } from './mission.ts';

/** The guns a squad goes down with: the player's own soldier's, unless it is the one in their file, and the
 *  squadmates' by pad. */
export interface Kits {
  readonly me: ArmoryChoice | null;
  readonly mates: readonly ArmoryChoice[];
}

/** How a soldier on the ground is, for how many seconds, and the pad of whoever is seeing to them. */
export interface Fall {
  readonly state: 'down' | 'lift' | 'carry' | 'lower' | 'revive';
  readonly age: number;
  readonly by: number | null;
}
export type SquadOrder = 'follow' | 'hold' | 'regroup';
/** What one of them says as it happens. */
export type SquadLine = SquadOrder | 'reviving' | 'carrying' | 'up' | 'down';

/** A soldier the player does not control. Their body, gun and action go by the names the player's own go by. */
export interface Squadmate {
  readonly slot: number;
  readonly p: Omit<MissionState['p'], 'stam' | 'tired'>;
  readonly fall: Fall | null;
  readonly gun: Gun;
  readonly armory: Pick<ArmoryState, 'foundry' | 'variant' | 'sight' | 'weapon' | 'mag' | 'rounds'> &
    Pick<ArmoryState, 'interval' | 'reload' | 'shot'>;
  readonly action: MissionState['action'];
  readonly act: number;
  readonly aim: number;
  readonly sprint: boolean;
  readonly hurt: number;
  readonly order: SquadOrder;
  /** The pad of the soldier they are going to, or carry. */
  readonly errand: number | null;
  readonly patches: number;
  readonly kills: number;
  readonly out: boolean;
  /** Seconds they have been putting a Medpatch on. */
  readonly mending: number | null;
  readonly trace: MissionState['trace'];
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
