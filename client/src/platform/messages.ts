import type { AmendNews, PlayerNews } from './playerNews.ts';
import type { InspectionRequest, InspectionPicture } from './inspection.ts';
import type { UnionChoice, UnionSaid } from './union.ts';
import type { MeleeId } from '../../../shared/crew/melee.ts';
import type { CustomKeys, KeyPreset, OrdnanceMode } from './keyBindings.ts';
import type { MailSaid } from './mail.ts';
import type { CourtReply, CourtRequest } from './courtPulse.ts';
import type { AttackCue } from './attackCue.ts';
import type { FieldCargo } from '../../../shared/fieldCargo.ts';
import type { AccountAsk, AccountSaid, Commanders, DiscordCame } from './accountMessages.ts';
import type { ArmoryChoice, ArmoryState, Foundry } from './armory.ts';
import type { BriefingChoice, BriefingSaid } from './briefing.ts';
import type { CommanderProgress } from '../../../shared/crew/commanderCareer.ts';
import type { Answered, Asked } from './call.ts';
import type { EvidenceSaid } from './fieldEvidence.ts';
import type { WatchRequest, WatchReply } from './deckRoster.ts';
import type { CrewAsk, CrewSaid, Enlist } from './crewSaid.ts';
import type { DesktopAsk } from './desktop.ts';
import type { FoundryMenu, FoundryFilm } from './foundry.ts';
import type { RecruitFaction } from '../../../shared/crew/recruitRoster.ts';
import type { EnvoyMenu, MarketSignal } from './envoys.ts';
import type { ServiceReadings } from './fieldSoldier.ts';
import type { InputEvent, Pad } from './input.ts';
import type { CommandBank, LootBalance, LootHaul } from './loot.ts';
import type { OperationsMenu, RefitChoice, ShipWindow } from './operations.ts';
import type { FrontNews, Outcome } from './outcome.ts';
import type { PlanetMusic } from './planetMusic.ts';
import type { PerfSaid } from './perf.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import type { Drone, SupplyTier, Throwable } from '../../../shared/crew/supplies.ts';
import type { ChatAnswer, ChatAsk, ChatState } from './chat.ts';
import type { SocialAction, SocialSnapshot } from './social.ts';
import type { FallSound, RescueSound, SurveyCue } from './soundSaid.ts';
import type { HeldSound, StrikeSound } from './strikeSounds.ts';
import type { Line } from './words.ts';
import type { WeaponEffect } from './weaponEffects.ts';
import type { Wardrobe } from './wardrobe.ts';

/** The canvas's size as the page lays it out: device pixels each way, and the device pixels a CSS pixel spans; and
 *  the screen's safe area, where the page knows it. */
export interface View {
  readonly width: number;
  readonly height: number;
  readonly ratio: number;
  readonly safe?: Insets;
}

/** How far the safe area, clear of a notch, rounded corners and a home bar, lies in from each edge of the screen: top,
 *  right, bottom and left, CSS pixels. */
export type Insets = readonly [number, number, number, number];

/** What the game starts from: the canvas to draw on, handed over, and the page as it stands. */
export interface Start {
  readonly canvas: OffscreenCanvas;
  /** The 2D layer's canvas, ChatGPT's `#overlay`, which the page stacks over the game's and the browser draws. */
  readonly overlay: OffscreenCanvas;
  /** The crossing and transfer draw above the title and HUD, without copying the 2D layer. */
  readonly foreground: OffscreenCanvas;
  readonly view: View;
  /** Whether the page's address asks for the performance readout (`?perf`). */
  readonly perf: boolean;
  /** The page's address's query, which says where the game plays. */
  readonly search: string;
  /** Whether the title's start was given already, at the opening's title: the run begins its crossing at once. */
  readonly begun: boolean;
  /** What a Discord sign-in sent the page back with, or null for any other visit. */
  readonly came: DiscordCame | null;
}

/** How the start went: the game runs, or it was refused with the line that says why. */
export type Started = { readonly kind: 'started' } | { readonly kind: 'refused'; readonly why: Line };

/** What the page asks the game's thread, and what each is answered. */
export type GameCalls = { readonly start: { readonly ask: Start; readonly answer: Started } };

/** A solo room resumes from the game's store. The page keeps the crew and returns only bought outfit IDs. */
export type PageCalls = {
  readonly outfits: {
    readonly ask: { readonly slot: number; readonly alias: string; readonly faction: RecruitFaction | null };
    readonly answer: readonly number[];
  };
};

export type VoiceMood =
  'relaxed' | 'nervous' | 'aggressive' | 'panicked' | 'injured' | 'exhausted' | 'whispering' | 'relieved';

/** A spoken line. Face track times are relative to its caption and use the crew’s mouth shapes. */
export interface BlurbLine {
  /** Stable cast or roster key. Caption labels can change without recasting the voice. */
  readonly identity?: string;
  readonly mood?: VoiceMood;
  /** Fixed for the lifetime of this utterance, including seeks and interruptions. */
  readonly take?: number;
  readonly room?: 'open' | 'cabin' | 'cavern' | 'helmet';
  readonly obstruction?: number;
  readonly interference?: number;
  /** Unexpanded script for a performed line. The visible caption can change mid-playback. */
  readonly script?: string;
  readonly alias?: string;
  readonly speaker: string;
  readonly text: string;
  readonly duration: number;
  readonly channel: 'near' | 'radio' | 'recording';
  readonly beats?: readonly (readonly [number, number, string])[];
}

/** A point on the ground, [x, z], metres. */
export type Spot = readonly [x: number, z: number];

/** A shot on the mission clock. A spatial report carries its squad slot when available. */
export type ShotTime = number | { readonly time: number; readonly slot: number | null };

/** The room round the player on an Expedition, as the rules name it. */
export type Reflection = 'duct' | 'steel' | 'hold' | 'tunnel' | 'stone' | 'chamber';

/** Where the player hears from: their feet, and the way they look. */
export interface Ear {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

/** What the game asks of the mission's score, The Hollow Orbit's `Score`: speak or clear a blurb, change cue, play
 *  `voice` at `pan`, from -1, left, to 1, at `gain` times its level where it sounds from far off, or from `at` in the
 *  world, heard from the `ear`; pause the score, or play on; set its volume, from 0 to 1. */
export type ScoreCommand =
  | {
      readonly kind: 'blurb';
      readonly line: BlurbLine | null;
      readonly offset: number;
      readonly gain?: number;
      readonly pan?: number;
    }
  | { readonly kind: 'blurbMove'; readonly gain: number; readonly pan: number; readonly obstruction?: number }
  /** `prepare` readies the flight down to the city and the city, `court` the city alone. A number is a position in the
   *  flight's score, in seconds. */
  | { readonly kind: 'home'; readonly action: 'prepare' | 'court' | 'transmit' | 'stop' | number }
  | { readonly kind: 'cue'; readonly name: string }
  /** The planet a mission is on, whose music is made ready; or none any more. */
  | { readonly kind: 'planet'; readonly planet: PlanetMusic | null }
  | {
      readonly kind: 'fx';
      readonly voice: string;
      readonly pan: number;
      readonly gain?: number;
      readonly at?: Spot;
      readonly shot?: ShotTime;
      readonly attack?: AttackCue;
      /** How many times its own speed. A gun's reload comes sooner or later by it, and is not pitched. */
      readonly rate?: number;
    }
  | { readonly kind: 'reflections'; readonly mode: Reflection | null }
  | { readonly kind: 'ear'; readonly ear: Ear }
  /** The guns in play have these sounds: they are readied before the first is heard. */
  | { readonly kind: 'guns'; readonly names: readonly string[] }
  | { readonly kind: 'foundryShot'; readonly id: number; readonly voice: string; readonly at: number }
  | { readonly kind: 'survey'; readonly cues: readonly SurveyCue[] }
  /** Every held sound there is now: one left out ends. */
  | { readonly kind: 'held'; readonly sounds: readonly HeldSound[] }
  | { readonly kind: 'panthers'; readonly offset: number | null; readonly pan: number; readonly rear?: boolean }
  /** A strike's sound; or all of them readied, or cut off. */
  | { readonly kind: 'strike'; readonly sound: StrikeSound | 'prepare' | null }
  | { readonly kind: 'rescue'; readonly cue: RescueSound | null }
  | { readonly kind: 'aftermath'; readonly cue: FallSound | 'prepare' | null }
  | { readonly kind: 'pause'; readonly paused: boolean }
  | ({ readonly kind: 'volume'; readonly level: number } & MixLevels);

// User gains live after source trim and below master. Omitted channels play at full level.
export interface MixLevels {
  readonly speech?: number;
  readonly music?: number;
  readonly effects?: number;
  readonly ambience?: number;
}

/** The player's settings, as The Hollow Orbit's pause menu sets them and the page keeps them in its browser. */
export interface Prefs extends MixLevels {
  /** Reduced motion. */
  readonly steady: boolean;
  /** Aim assistance. */
  readonly assist: boolean;
  /** Reduced damage. */
  readonly story: boolean;
  /** From 0 to 1. */
  readonly volume: number;
  readonly restoreVolume?: number;
  /** Device-only tuning. Older records inherit the original camera, aim and effects. */
  readonly keyPreset?: KeyPreset;
  readonly customKeys?: CustomKeys;
  readonly ordnanceMode?: OrdnanceMode;
  readonly invertY?: boolean;
  readonly adsSens?: number;
  readonly padSens?: number;
  readonly hitMarkers?: boolean;
  readonly damageNumbers?: boolean;
  readonly shake?: number;
  readonly damageFlash?: number;
  readonly blood?: boolean;
  readonly largeCaptions?: boolean;
  /** The mouse's speed, from .25 to 2. */
  readonly sens: number;
  /** The frame cap, shown as battery saver on a touch screen: the game draws at most 30 frames a second. */
  readonly saver: boolean;
}

/** The recruit's look: for each of the crew's options, by its name (`face`, `skin`, ...), the index of the one worn. */
export type Look = Readonly<Record<string, number>>;

/** A gun as a menu names it: its name, its row in the weapon icons, its magazine and what it feeds on. */
export interface Gun {
  readonly name: string;
  readonly icon: number;
  readonly mag: number;
  readonly feed: string;
}

/** A gun the recruit carries, as the pause menu's Loadout shows it: its rounds, whether it is in hand, and what the
 *  hand does (`reload`, `equip`, ...). */
export interface GunCarried extends Gun {
  readonly foundry?: Foundry;
  readonly armory?: ArmoryState;
  readonly effects?: readonly WeaponEffect[];
  /** Authoring times in seconds for the equipment inspector. */
  readonly interval?: number;
  readonly reload?: number;
  readonly ammo: number;
  readonly active: boolean;
  readonly action: string;
}

/** The pack of the soldier played, and what they search, which `label` names. */
export interface CargoView extends FieldCargo {
  readonly label: string;
  /** Every grenade to throw and which is next, and the Medpatches issued, by bin: a Company's mission changes them
   *  under an open menu. */
  readonly frags: number;
  readonly grenade?: Paused['grenade'];
  readonly medkit: readonly number[];
  readonly device?: Paused['device'];
}

/** A visit to a Sol Relay terminal: the commander drawn in each outfit the shop can sell. */
export interface RelayVisit {
  readonly reviewShop?: boolean;
  readonly outfits: readonly ImageData[];
}

/** The pause menu's one look at the run: the step, the profile's and the run's fields it shows, as they stand. */
export interface Paused extends Partial<ServiceReadings> {
  readonly terminal?: RelayVisit;
  /** The pack of a deployment, while its soldier is up. */
  readonly cargo?: CargoView;
  /** Presentation route for this visit. Older snapshots have no deployment authority. */
  readonly context?: 'intro' | 'city' | 'vessel' | 'deployment';
  /** The action available for this commander's local guide in Sol Court or aboard the vessel. */
  readonly firstWatch?: 'start' | 'stop' | 'resume' | 'replay';
  /** Where a mission other than the intro is. */
  readonly place?: string;
  /** A mission its room runs, which goes on behind the menu, or waits for a player who is on it alone. */
  readonly shared?: true;
  readonly alone?: true;
  /** The room keeps counting down behind a shared menu. */
  readonly returnIn?: string | null;
  /** Open the equipped weapon's effects on a direct HUD tap. */
  readonly inspectBuffs?: boolean;
  readonly kind: 'paused';
  readonly social?: SocialSnapshot;
  /** An explicit request for Social, independent of the current roster snapshot. */
  readonly openSocial?: boolean;
  /** Whether an account keeps the run, as Settings then says; absent alone. */
  readonly online?: true;
  /** Inspect the field utility on entry, leaving the carried stack untouched. */
  readonly focus?: 'utility';
  readonly step: string;
  readonly alias: string;
  /** A mission-assigned Starfarer takes precedence over a local roster preview. */
  readonly soldier?: Starfarer;
  readonly fieldTeam?: string;
  readonly anonymous?: boolean;
  readonly vesselName?: string;
  /** The Union frigate underfoot, which the city's menus otherwise take for Sol Court. */
  readonly frigate?: { readonly name: string; readonly planet: string };
  /** The commander's own saved appearance, separate from the member in the field. */
  readonly commanderLook?: Look;
  /** Campaign allegiance can be verified without access to a local crew. */
  readonly pledge?: RecruitFaction;
  /** Whether the current location allows the Commander to change outfits. */
  readonly canDress?: boolean;
  /** What the Commander has to wear: what they start with, and what they bought. */
  readonly wardrobe?: Wardrobe;
  /** The current session's selection may be newer than the stored preference. */
  readonly glyph?: number;
  /** Account and slot grants. Never infer entitlement from the selected glyph. */
  readonly earnedGlyphs?: readonly number[];
  /** The commander's level, and the title they chose by its number, 0 for none, which it may not have earned. */
  readonly commanderProgress?: CommanderProgress;
  readonly title?: number;
  /** The checkpoint the profile is saved at. */
  readonly save: string;
  readonly practice: boolean;
  readonly drill: boolean;
  /** Whether the player last played by touch, or by pad. */
  readonly touch: boolean;
  readonly pad: boolean;
  readonly origin: number;
  readonly path: number;
  /** While Hale is down this replaces the search and equipment orders. */
  readonly rescue?: { readonly order: string; readonly action: string; readonly hint: string };
  /** The starting gun and the ordnance weapon, each null while not carried. */
  readonly primary: GunCarried | null;
  readonly secondary?: GunCarried;
  readonly melee?: MeleeId;
  readonly meleeTier?: number;
  readonly meleePlus?: number;
  readonly support: GunCarried | null;
  /** The beacon's state: `ready`, `inbound`, `spent` or another. */
  readonly ordnance: string;
  /** Personal calls followed by any field support issued on deployment. */
  readonly brought?: readonly number[];
  /** The room's issued utility, even after the last box or launch. */
  readonly device?: {
    readonly kind: 'ammoCrate' | Drone;
    readonly grade: SupplyTier;
    readonly stock: number;
    readonly flying: boolean;
  };
  /** The player carries a Repair Tool. */
  readonly tool?: true;
  readonly utilityEmpty?: true;
  /** Squadmates can receive aid even when none takes orders from this player. */
  readonly squad?: true;
  readonly canOrder?: boolean;
  readonly frags: number;
  /** What the next one to throw is, unless it is a Common Frag. */
  readonly grenade?: { readonly kind: Throwable; readonly grade: SupplyTier };
  readonly time: number;
  /** The two ledgers as of this pause. Field pickups only transfer on extraction. */
  readonly haul?: LootHaul;
  /** Secured balances outside a mission. The field pack is only shared in a mission. */
  readonly commandBank?: CommandBank;
  /** Pack charge in percent or null if the pack has not been recovered. */
  readonly boost: number | null;
  /** A weapon can be drawn or reloaded on resume. */
  readonly canOperate: boolean;
  readonly hp: number;
  readonly stamina: number;
  readonly tired: boolean;
  /** Damage, aim and completed healing at the instant gameplay paused. */
  readonly hurt?: number;
  readonly aim?: number;
  readonly repair?: number;
  readonly amount?: number;
  readonly dead?: number;
}

/** A menu The Hollow Orbit shows, with the state it shows. */
export type Menu =
  | { readonly kind: 'welcome' }
  | FoundryMenu
  /** Registration. `discord`: Discord keeps the account already, so its callsign alone is asked. */
  | { readonly kind: 'account'; readonly online: boolean; readonly discord: boolean }
  | OperationsMenu
  /** Registry values are provisional until the player commissions the ship. */
  | {
      readonly kind: 'commission';
      readonly recruit: string;
      readonly name: string;
      readonly livery: number;
    }
  /** Character creation: each option of the crew's look, by its name, in the order its rows are shown. */
  | {
      readonly kind: 'create';
      readonly vesselName?: string;
      readonly alias: string;
      readonly look: Look;
      readonly options: Readonly<Record<string, readonly string[]>>;
    }
  /** The commander's background is independent of the recruit's field loadout. */
  | {
      readonly kind: 'history';
      readonly alias: string;
      readonly origin: number;
      readonly path: number;
      readonly vesselName?: string;
      /** Only pre-registry campaigns still use the legacy history issue. */
      readonly issue?: readonly (Gun | null)[];
    }
  | Commanders
  | Paused
  /** The step a retry returns to. */
  | { readonly kind: 'defeat'; readonly respawn: string }
  | Outcome
  | {
      readonly kind: 'complete';
      readonly practice: boolean;
      readonly vesselName: string;
      readonly bank?: LootBalance;
    };

/** The scene control also offers an exit while the deck is waiting for Sol Court. */
export type SkipLabel = 'scene' | 'cancel' | 'keys' | 'pad' | 'touch';

/** What covers the stage while the game cannot be played: its signal sought, or a failure and why. */
export type Loading = { readonly kind: 'signal' } | { readonly kind: 'failed'; readonly why: string };

/** What the player chose in a menu, sent as the menu's control is used. */
export type Choice =
  | UnionChoice
  | CourtReply
  | { readonly kind: 'welcome'; readonly guide: boolean }
  | ChatAsk
  | { readonly kind: 'envoy'; readonly action: 'leave' | 'next' | 'browse' }
  | MarketSignal
  | { readonly kind: 'briefing'; readonly asked: BriefingChoice }
  | { readonly kind: 'armory'; readonly selection: ArmoryChoice }
  /** A menu's button was pressed: its click is heard, before what it chose. */
  | { readonly kind: 'click' }
  /** A pilot named on this device, only when the room runs locally. */
  | { readonly kind: 'localPilot'; readonly alias: string }
  /** Registration's entry, checked as the reference checks it; the accounts may still refuse it (`accountRefused`). */
  | { readonly kind: 'register'; readonly alias: string; readonly password: string }
  /** A returning player's sign-in, checked as registration's entry is; the accounts may refuse it. */
  | { readonly kind: 'signIn'; readonly alias: string; readonly password: string }
  | { readonly kind: 'account'; readonly ask: AccountAsk }
  | InspectionRequest
  /** The Social tab asks something of a player, numbered for its answer (`socialAnswer`). */
  | { readonly kind: 'social'; readonly ask: number; readonly action: SocialAction; readonly id: string }
  | CrewAsk
  /** A live paint preview never writes into the campaign. */
  | { readonly kind: 'livery'; readonly livery: number; readonly vessel: string }
  | RefitChoice
  | { readonly kind: 'commission'; readonly name: string; readonly livery: number; readonly interior?: number }
  /** The look as character creation changed it, each time it changes. */
  | { readonly kind: 'look'; readonly look: Look }
  | { readonly kind: 'turnCommander'; readonly direction: -1 | 0 | 1 }
  /** Clothes to wear, or only to show on the figure (`trying`). The local crew host supplies its owner when it relays
   *  edits from Sol Court. */
  | {
      readonly kind: 'wardrobe';
      readonly outfit: number;
      readonly headset: number;
      readonly owner?: string;
      readonly trying?: boolean;
    }
  | { readonly kind: 'wearGlyph'; readonly glyph: number }
  | { readonly kind: 'wearTitle'; readonly title: number }
  | { readonly kind: 'confirmLook' }
  /** The history as it changed, each time it changes. */
  | { readonly kind: 'history'; readonly origin: number; readonly path: number }
  | { readonly kind: 'editLook' }
  | { readonly kind: 'confirmHistory' }
  | { readonly kind: 'signPledge'; readonly faction: RecruitFaction }
  /** The pause menu closes: Resume, its Escape or P, or the pad's B or Start. */
  | { readonly kind: 'resume' }
  /** Apply only the action offered at pause time, then return to play. */
  | { readonly kind: 'firstWatch'; readonly action: NonNullable<Paused['firstWatch']> }
  /** An order on the pack, as the one word that the mission's rules read (`cargoCommand`). */
  | { readonly kind: 'cargo'; readonly command: number }
  /** Resume the mission with a request for the carried weapon. */
  | { readonly kind: 'packAction'; readonly action: 'primary' | 'secondary' | 'reload' }
  /** The pause menu's Back to title. */
  | { readonly kind: 'saveTitle' }
  /** Save, and back to the title's commander screen for another commander. */
  | { readonly kind: 'switchCommander' }
  /** On the commander screen: a slot chosen, its commander played (a new one for an empty slot) or deleted, the slots
   *  asked for again, or the way back to the title. */
  | {
      readonly kind: 'commander';
      readonly glyph?: number;
      readonly action: 'choose' | 'play' | 'delete' | 'retry' | 'back';
      readonly slot: number;
    }
  | { readonly kind: 'retry' }
  /** Reopen the saved command bay after the return to Sol Court. */
  | { readonly kind: 'board' }
  /** The end's Back to title. */
  | { readonly kind: 'finish' }
  | { readonly kind: 'skip' }
  /** A pointer went down on a menu or the skip button: a finger, or not. */
  | { readonly kind: 'pointer'; readonly touch: boolean };

/** The title film as the page plays it (The Hollow Orbit's `video#film`): how far it has loaded (the media element's
 *  `readyState`), its time, seconds, and its picture now, when there is a new one. */
export interface FilmSaid {
  readonly readyState: number;
  readonly currentTime: number;
  readonly frame: ImageBitmap | null;
}

/** Every message the page sends the game's thread. */
export type ToGame =
  | WatchReply
  | { readonly kind: 'foundryFilm'; readonly film: FoundryFilm | null }
  /** The large screen's window on the ship: its canvas as it opens, its size as that changes, null as it closes. */
  | { readonly kind: 'shipWindow'; readonly window: ShipWindow | Omit<ShipWindow, 'canvas'> | null }
  /** Read-only local crew projection for the ship. No roster or request crosses the room link. */
  | {
      readonly kind: 'crewPledge';
      readonly commander: string;
      readonly slot: number;
      readonly request: number;
      readonly faction: RecruitFaction | null;
    }
  | Asked<GameCalls>
  | Answered
  /** Before the start: whether the opening's film can spare the link for what the game boots with. */
  | { readonly kind: 'preload'; readonly comes: boolean }
  | { readonly kind: 'view'; readonly view: View }
  /** The input since the last, and the pad where it changed: null as the last pad goes. */
  | { readonly kind: 'input'; readonly events: readonly InputEvent[]; readonly pad?: Pad | null }
  /** The settings as the page read them from its browser at its start, and as a menu changes them. */
  | { readonly kind: 'prefs'; readonly prefs: Prefs }
  | { readonly kind: 'choice'; readonly choice: Choice }
  /** The page was hidden, or shown again. */
  | { readonly kind: 'shown'; readonly hidden: boolean }
  | { readonly kind: 'film'; readonly film: FilmSaid };

/** What the game tells the page's menus and the stage around them. */
export type MenuSaid =
  | InspectionPicture
  | UnionSaid
  | CourtRequest
  | MailSaid
  | ChatState
  | ChatAnswer
  | Enlist
  | WatchRequest
  | CrewSaid
  | EvidenceSaid
  | { readonly kind: 'envoy'; readonly data: EnvoyMenu | null }
  | { readonly kind: 'briefing'; readonly said: BriefingSaid | null }
  /** Opens `menu`, in place of any open, with the settings as the game has them; null closes the menu. */
  | { readonly kind: 'menu'; readonly menu: Menu | null; readonly prefs: Prefs }
  /** The recruit's portrait as the game last painted it, for the open menu's picture. */
  | { readonly kind: 'portrait'; readonly picture: ImageBitmap }
  /** The pack as it changed under the open pause menu. */
  | { readonly kind: 'cargoView'; readonly cargo: CargoView }
  /** Only the live countdown changes, preserving focus, tabs and the inventory the player is inspecting. */
  | { readonly kind: 'returnClock'; readonly reading: string | null }
  /** The equipped character in the pause hangar. */
  | { readonly kind: 'pauseActor'; readonly picture: ImageBitmap; readonly soldier?: boolean }
  /** Who is there and whom the player is tied to now, for the open pause menu. */
  | { readonly kind: 'roster'; readonly social: SocialSnapshot }
  /** What the Social tab's ask numbered `ask` came to: null once done, else why not, in words for the player. */
  | { readonly kind: 'socialAnswer'; readonly ask: number; readonly refused: string | null }
  /** A line for the player while they play, shown a while; empty takes it away. */
  | { readonly kind: 'news'; readonly text: string; readonly front?: FrontNews; readonly player?: PlayerNews }
  | AmendNews
  /** The player's account as it is now, and what was just done to it, in words, where something was. */
  | { readonly kind: 'account'; readonly account: AccountSaid; readonly done: string }
  /** The accounts refused what the player asked of them, or the browser to keep a save, in words for the player. */
  | { readonly kind: 'accountRefused'; readonly why: string }
  /** What a screen reader is told. */
  | { readonly kind: 'announce'; readonly text: string }
  /** The skip button, or null where none is shown. */
  | { readonly kind: 'skip'; readonly label: SkipLabel | null }
  /** What covers the stage, or null once the game is played. */
  | { readonly kind: 'loading'; readonly loading: Loading | null }
  /** The title, or the player takes the controls, in the throw drill, aboard the vessel or on Raum: the canvas is
   *  named for it, and focused as the player takes the controls, as the reference does. */
  | { readonly kind: 'playing'; readonly where: 'title' | 'drill' | 'orbit' | 'raum' | 'mission' | 'court' }
  /** The pointer over the canvas, as the step has it. */
  | { readonly kind: 'cursor'; readonly cursor: 'pointer' | 'crosshair' | 'default' };

/** Every message the game's thread sends the page. */
export type ToPage =
  | { readonly kind: 'readPledge'; readonly commander: string; readonly slot: number; readonly request: number }
  | Asked<PageCalls>
  | Answered
  | MenuSaid
  /** The game wants the pointer locked to the canvas, or let go. */
  | { readonly kind: 'lock'; readonly want: boolean }
  /** The page goes to Discord, to come back as another visit. */
  | { readonly kind: 'leave'; readonly to: string }
  /** The title film plays, or pauses. */
  | { readonly kind: 'film'; readonly play: boolean }
  | { readonly kind: 'sound'; readonly commands: readonly ScoreCommand[] }
  | { readonly kind: 'perf'; readonly perf: PerfSaid }
  /** The graphics device was lost after the game started: nothing is left to draw with. */
  | { readonly kind: 'lost'; readonly why: string }
  /** The line the player reads about the room now, or null once there is nothing to say. One that `ends` the play here
   *  stops the game: no room plays it any more, so none of it would be kept. */
  | { readonly kind: 'say'; readonly line: Line | null; readonly ends?: boolean }
  /** The room speaks a protocol this build does not: the page reloads, once for this build's `protocol`. */
  | { readonly kind: 'outdated'; readonly protocol: number }
  /** Something failed on the game's thread that nothing caught: what it was, for the console. */
  | { readonly kind: 'fault'; readonly what: string }
  /** What the game asks of the desktop app, passed on by the page, which alone has the bridge: nothing in a browser. */
  | { readonly kind: 'desktop'; readonly ask: DesktopAsk };

/**
 * The default of a switch over every kind of message. The compiler refuses the switch while a kind is missed, and a
 * message no case knows, from a page of another version, throws here instead of passing unseen.
 */
export function unhandled(kind: never): never {
  throw new Error(`no case handles a message of kind ${JSON.stringify(kind)}`);
}
