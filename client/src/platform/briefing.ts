// A mission planned at the galaxy console, as the game's thread tells it to the page: its map, where the squad lands on
// it and who goes. What the player picks comes back as choices.
import type { ArmoryChoice } from '../../../shared/armory.ts';
import type { CargoGrid } from '../../../shared/cargo.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import type { Supplies } from '../../../shared/crew/supplies.ts';
import type { MissionKind, Rally, Soldier, Where } from '../../../shared/rooms/rally.ts';
import type { FieldOrder, Sides } from '../../../shared/war/cause.ts';
import type { Perk } from '../../../shared/war/perks.ts';

export type { MissionKind };

interface Point {
  readonly x: number;
  readonly z: number;
}
/** One of the enemy's places: whoever stands guard over a job or elsewhere, or a camp by its size. */
export type CampSize = 'job' | 'post' | 'light' | 'medium' | 'heavy';
interface Named extends Point {
  readonly name: string;
}
export type BriefJob =
  | (Named & { readonly task: 'contract'; readonly action: string; readonly mode?: 'choice' | 'extra' })
  | (Named & { readonly task: 'machine' | 'hold' | 'relay' | 'roll' | 'recorder' | 'circuit' | 'feed' | 'transmit' })
  | (Point & { readonly task: 'nest'; readonly nests: number; readonly size: CampSize })
  | (Named & { readonly task: 'carry'; readonly to: Named });
export interface BriefPost extends Named {
  readonly letter: string;
  readonly holder: 'ours' | 'theirs' | null;
}
/** A mission as its map shows it. Every place the enemy holds is in `camps`: only those who walk are not. */
export interface BriefMap {
  readonly operation?: number;
  readonly after?: number;
  readonly variant?: number;
  readonly scars?: number;
  /** The local force and its situation, as surveyed for this mission. */
  readonly field?: FieldOrder;
  readonly kind: MissionKind;
  readonly interior?: {
    name: string;
    site: string;
    rooms: number;
    district?: string;
    floors?: number;
    sequence?: number;
    contract?: { title: string; summary: string; note: string };
  };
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
  /** The command posts two factions fight for, and who has each as the squad lands. */
  readonly posts: readonly BriefPost[];
  /** The two armies of the surveyed fight, even when the Company defends or the front has since moved. */
  readonly sides?: Pick<Sides, 'ours' | 'theirs'>;
  /** The orbital contest assigned by the room, when this front has one. */
  readonly fleet?: Sides['fleet'];
  readonly blockade?: Sides['blockade'];
  /** The forward post surveyed the ground. Some fields have no clear alternative. */
  readonly supply?: string;
  readonly flank?: Point & { readonly post: number };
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
  /** The post it is beside, among the map's. */
  readonly post?: number;
  readonly flank?: boolean;
  /** Nobody chose it, and nobody can. */
  readonly fixed?: boolean;
}
/** A soldier on a pad, with their fitted gun and packed supplies. */
export interface Goer {
  readonly record: Starfarer;
  readonly gun: ArmoryChoice;
  readonly pack?: CargoGrid;
}
/** The player's Company, whoever chooses the mission first. */
export interface BriefCompany {
  readonly mates: readonly {
    readonly name: string;
    readonly tag?: string;
    readonly leads: boolean;
    readonly at: Where;
    readonly ready: boolean;
    readonly down: boolean;
    /** Where they would land, as they marked it on the map. */
    readonly mark: Point | null;
    readonly squad: readonly Soldier[];
    readonly relief?: readonly Soldier[];
  }[];
  /** Which of them the player is. */
  readonly you: number;
  readonly plan: {
    readonly world: string;
    readonly site: string;
    readonly kind: MissionKind;
    readonly level: number;
  } | null;
  /** Whoever leads has locked it in. */
  readonly locked: boolean;
  /** Why the mission chosen cannot be begun. */
  readonly refused: Rally['refused'];
  /** Whose the mission under way is: one the player has a place on, or one the others went on without them. */
  readonly flown: 'yours' | 'theirs' | null;
}
/** The front a mission is flown on, as the war has it now. */
export interface BriefFront {
  /** The missions it has. */
  readonly kinds: readonly MissionKind[];
  readonly title: string;
  /** The two sides, by name and color: whose attack it is, how far it has got (0 to 1), and whom it is against. */
  readonly sides: readonly [attack: BriefSide, defense: BriefSide];
  readonly bar: number;
  /** Until it closes, where it does. */
  readonly left: string | null;
}
interface BriefSide {
  readonly name: string;
  readonly color: string;
  /** The player's own. */
  readonly own: boolean;
}
/** What the war gives a mission: its front, null where there is none now, and what the squad's planets send. */
export interface BriefWar {
  readonly front: BriefFront | null;
  readonly perks: readonly Perk[];
}
export interface BriefingMenu {
  /** The mission is a room's, the Company's or the player's own: how it stands there is told in `company`. */
  readonly shared: boolean;
  /** Whether it is the player's to choose, as far as is known before the room is heard. */
  readonly leads: boolean;
  /** Undefined for a page with no war to go by, whose missions are for nothing. */
  readonly war?: BriefWar;
  /** The region in view on the chart. */
  readonly world: string;
  readonly site: string;
  readonly kind: MissionKind;
  readonly level: number;
  /** The player's own level, which opens the harder difficulties to whoever leads. */
  readonly commanderLevel: number;
  /** The player has it locked in, which stands until they change something. */
  readonly locked: boolean;
  /** Who the player last put on their pads for it, by id, nobody for the crew's own squad. */
  readonly squad: readonly string[];
  /** Whose crew stands on the pads, and whether this browser keeps it. */
  readonly commander: string;
  readonly localCrew: boolean;
  /** Who goes down for a commander with no crew, and the weapon they carry. */
  readonly soldier: { readonly name: string; readonly call: string; readonly record: Starfarer | null };
  readonly gun: { readonly name: string; readonly icon: number; readonly fit?: ArmoryChoice };
  /** What the player brings to call down, by name, in the order it is called. */
  readonly support: readonly string[];
  readonly steady: boolean;
  readonly reduced?: boolean;
  readonly touch: boolean;
}
/** The screen opened, how the Company stands, null while its room is not heard, the map made, where the squad would
 *  land or lands, and why there is no map. At a pad, with no screen: who the locked squad is now is asked, by id, and
 *  the seconds until they go down are sounded, none once that is stopped. */
export type BriefingSaid =
  | { readonly open: BriefingMenu }
  | { readonly company: BriefCompany | null }
  | { readonly war: BriefWar }
  | { readonly map: BriefMap; readonly drop: BriefDrop }
  | { readonly aim: BriefDrop }
  | { readonly drop: BriefDrop }
  | { readonly failed: string }
  | { readonly gather: readonly string[] }
  | { readonly count: number };
export type BriefingChoice =
  | { readonly action: 'leave' }
  /** Everything is decided, with who stands on the player's pads, by id. */
  | { readonly action: 'lock'; readonly squad: readonly string[] }
  /** Who goes down of those asked, the one the player is first, and with what; nobody where there is no crew. */
  | { readonly action: 'go'; readonly squad: readonly Goer[]; readonly supplies: Supplies }
  /** Who stands on the player's own pads now, by id. */
  | { readonly action: 'stand'; readonly squad: readonly string[] }
  | { readonly action: 'mission'; readonly mission: MissionKind; readonly level: number }
  /** A point of the map looked at, picked to land on by whoever chooses, or marked by the rest for them to see. */
  | { readonly action: 'aim' | 'drop' | 'mark'; readonly x: number; readonly z: number }
  | { readonly action: 'unmark' };
