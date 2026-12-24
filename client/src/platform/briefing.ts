// The briefing at a transmat pad, as the game's thread tells it to the page: the mission's map, where the squad lands
// on it and who goes. What the player picks comes back as choices.
import type { ArmoryChoice } from '../../../shared/armory.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';

/** Open country 800 m across, or a walled place to hold. */
export type MissionKind = 'open' | 'hold';

interface Point {
  readonly x: number;
  readonly z: number;
}
export type CampSize = 'post' | 'light' | 'medium' | 'heavy';
export type BriefJob = Point & { readonly name: string } & (
    | { readonly task: 'machine' | 'hold' }
    | { readonly task: 'nest'; readonly nests: number; readonly size: CampSize }
    | { readonly task: 'carry'; readonly to: Point & { readonly name: string } }
  );
/** A mission as its map shows it. Every place the enemy holds is in `camps`: only those who walk are not. */
export interface BriefMap {
  readonly kind: MissionKind;
  readonly level: number;
  readonly picture: ImageBitmap;
  /** The corner of the ground the picture starts at, and the metres it is across. */
  readonly west: number;
  readonly north: number;
  readonly metres: number;
  /** The part of it the mission is on: its middle, and how far from there the map shows. */
  readonly middle: Point;
  readonly reach: number;
  readonly jobs: readonly BriefJob[];
  readonly camps: readonly (Point & { readonly size: CampSize; readonly reach: number })[];
  readonly gates: readonly (Point & { readonly turn: number; readonly inner: boolean })[];
  readonly exit: Point;
  /** Seconds the way out takes to arrive. */
  readonly arrival: number;
}
/** Where a squad comes down that asked for a point. */
export interface BriefDrop extends Point {
  readonly asked: Point;
  /** How far that is from the point asked for, and why, where the squad cannot land there. */
  readonly moved: number;
  readonly why?: string;
  /** The nearest place the enemy holds, among the map's, and the metres to its middle. */
  readonly camp?: number;
  readonly near?: number;
  /** Nobody chose it, and nobody can. */
  readonly fixed?: boolean;
}
/** A soldier on a pad: who, and the gun they go down with. */
export interface Goer {
  readonly record: Starfarer;
  readonly gun: ArmoryChoice;
}
export interface BriefingMenu {
  readonly world: string;
  readonly site: string;
  readonly kind: MissionKind;
  readonly level: number;
  /** Whose crew stands on the pads, and whether this browser keeps it. */
  readonly commander: string;
  readonly localCrew: boolean;
  /** Who goes down for a commander with no crew, and the weapon they carry. */
  readonly soldier: { readonly name: string; readonly call: string; readonly record: Starfarer | null };
  readonly gun: { readonly name: string; readonly icon: number; readonly fit?: ArmoryChoice };
  readonly frags: number;
  readonly patches: number;
  readonly steady: boolean;
  readonly touch: boolean;
}
/** The briefing opened, its map made, where the squad would land or lands, and why there is no map. */
export type BriefingSaid =
  | { readonly open: BriefingMenu }
  | { readonly map: BriefMap; readonly drop: BriefDrop }
  | { readonly aim: BriefDrop }
  | { readonly drop: BriefDrop }
  | { readonly failed: string };
export type BriefingChoice =
  | { readonly action: 'leave' }
  /** Who goes down, the one the player is first; nobody named where there is no crew. */
  | { readonly action: 'go'; readonly squad: readonly Goer[] }
  | { readonly action: 'mission'; readonly mission: MissionKind; readonly level: number }
  /** A point of the map looked at, or picked to land on. */
  | { readonly action: 'aim' | 'drop'; readonly x: number; readonly z: number };
