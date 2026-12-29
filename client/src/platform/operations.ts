// What passes between the vessel's large screen on the page and the game behind it.
import type { CommandBank } from '../../../shared/loot.ts';
import type { ShipPart } from './vesselModules.ts';

/** The large screen open over the deck: the ship and its ordnance as the commander's file has them, and what they have
 *  to spend. Said again as any of it changes. */
export interface OperationsMenu {
  readonly kind: 'operations';
  readonly reviewOrdnance?: boolean;
  readonly planet: string;
  readonly name: string;
  readonly livery: number;
  /** The coat on the steel inside (`interiors.ts`). */
  readonly interior: number;
  /** The levels of its modules, two bits each (`vesselModules.ts`). */
  readonly modules: number;
  /** The rank bought of each piece of ordnance, by its id: one still as it was issued is not in it. */
  readonly ordnance: Readonly<Record<string, number>>;
  /** The four pieces they bring to a mission, by id, in the order the call menu keeps. */
  readonly brought: readonly string[];
  readonly commander: string;
  /** Whether the accounts keep their crew, whose Credits are what is left of the bank's. */
  readonly online: boolean;
  readonly bank: CommandBank;
  /** Whether the room has answered for what was last bought or saved: until then it may yet be lost with the link. */
  readonly settled: boolean;
  readonly touch: boolean;
  readonly pad: boolean;
}

/** The ship as the player tries it on the screen, and the part of it they look at. Nothing of it is saved. */
export interface ShipShown {
  readonly part: ShipPart | 'inside';
  readonly livery: number;
  readonly interior: number;
  readonly vessel: string;
  readonly modules: number;
}

/** What the player does there, besides saving a name and paint, which is a commissioning. */
export type RefitChoice =
  | ({ readonly kind: 'refit' } & ShipShown)
  | { readonly kind: 'module'; readonly module: number; readonly level: number }
  | { readonly kind: 'ordnance'; readonly id: string; readonly rank: number }
  | { readonly kind: 'bring'; readonly place: number; readonly id: string };

/** The page's window on the ship, which the game draws into, at the size the page shows it, in device pixels. */
export interface ShipWindow {
  readonly canvas: OffscreenCanvas;
  readonly width: number;
  readonly height: number;
}
