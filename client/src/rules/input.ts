// What a tick asks of the run: the keys held through it, and the commands and choices it applies first.

import type { ArmoryChoice } from '../../../shared/armory.ts';
import type { LookPart, MissionOptions } from './mission.ts';

/** A key's ask of the run. */
export type MissionCommand =
  | 'selectGatling'
  | 'selectSupply'
  | 'selectStrike'
  | 'cancelOrbital'
  | 'selectBoost'
  | 'refill'
  /** Into a Panther's other seats, or out of them. */
  | 'seatGun'
  | 'seatLeft'
  | 'seatRight'
  | 'fuse'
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
  | 'utility'
  | 'follow'
  | 'holdPosition'
  | 'regroup'
  | 'revive';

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
  | { readonly wearTitle: number }
  | { readonly commission: { readonly name: string; readonly livery: number; readonly interior?: number } }
  | { readonly warp: string }
  | { readonly module: { readonly module: number; readonly level: number } }
  | { readonly ordnance: { readonly id: string; readonly rank: number } }
  /** Asks the vessel for one of the pieces brought, by its id. */
  | { readonly call: string }
  /** Which piece is brought in each of the four places. */
  | { readonly bring: { readonly place: number; readonly id: string } }
  | { readonly pledge: { readonly origin: number; readonly path: number; readonly foundry: number } }
  | { readonly history: { readonly origin: number; readonly path: number } }
  | { readonly editLook: { readonly origin: number; readonly path: number } }
  | { readonly retry: boolean }
  /** An order for the pack or what is open beside it, in one word (`fieldCargo.ts`). */
  | { readonly cargo: number }
  /** The squadmate the player goes on as in Last Stand, by their pad. */
  | { readonly take: number }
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
  /** At the wheel of a vehicle: its brake, and its repair where it stands. */
  readonly brake?: boolean;
  readonly mend?: boolean;
  /** Reading the orbital list occupies the gun hand before a beacon is selected. */
  readonly orbitals?: boolean;
  readonly look?: readonly [number, number];
  readonly acts?: readonly MissionAct[];
}
