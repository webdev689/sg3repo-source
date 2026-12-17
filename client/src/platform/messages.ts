import type { Answered, Asked } from './call.ts';
import type { InputEvent, Pad } from './input.ts';
import type { Line } from './words.ts';

/** The canvas's size as the page lays it out: device pixels each way, and the device pixels a CSS pixel spans. */
export interface View {
  readonly width: number;
  readonly height: number;
  readonly ratio: number;
}

/** What the game starts from: the canvas to draw on, handed over, and the page as it stands. */
export interface Start {
  readonly canvas: OffscreenCanvas;
  readonly view: View;
  /** Whether the page's address asks for the performance readout (`?perf`). */
  readonly perf: boolean;
  /** The page's address's query, which says where the game plays. */
  readonly search: string;
}

/** How the start went: the game runs, or it was refused with the line that says why. */
export type Started = { readonly kind: 'started' } | { readonly kind: 'refused'; readonly why: Line };

/** What the page asks the game's thread, and what each is answered. */
export type GameCalls = { readonly start: { readonly ask: Start; readonly answer: Started } };

/** The page's audio clock as the page read it: its time, seconds; when it read it, as `performance.timeOrigin +
 *  performance.now()` (each thread's own `performance.now()` counts from its own start); whether the clock runs; and
 *  how far it moves at once, seconds. */
export interface ClockSaid {
  readonly time: number;
  readonly at: number;
  readonly running: boolean;
  readonly step: number;
}

/** What the game asks of the mission's score, The Hollow Orbit's `Score`: change to the cue `name`; play the effect
 *  `voice` at `pan`, from -1, left, to 1; pause the score, or play on; set its volume, from 0 to 1. */
export type ScoreCommand =
  | { readonly kind: 'cue'; readonly name: string }
  | { readonly kind: 'fx'; readonly voice: string; readonly pan: number }
  | { readonly kind: 'pause'; readonly paused: boolean }
  | { readonly kind: 'volume'; readonly level: number };

/** What the game asks of the page's sound: play the sound named `sound` at `at` on the page's audio clock, or what
 *  the mission's score is asked. */
export type SoundCommand = { readonly kind: 'play'; readonly sound: string; readonly at: number } | ScoreCommand;

/** The link to the room as the game measures it: its smoothed lag and how much that strays, milliseconds, and the
 *  share of snapshots lost, from 0 to 1. */
export interface LinkSaid {
  readonly lagMs: number;
  readonly strayMs: number;
  readonly lost: number;
}

/** What the game's frames cost, averaged over the readout's last frames: the time between frames and its worst, the
 *  game's own work in each, and the GPU's, or null where the device has no clock to time it. Milliseconds. With them,
 *  the link to the room. */
export interface PerfSaid {
  readonly frameMs: number;
  readonly worstMs: number;
  readonly cpuMs: number;
  readonly gpuMs: number | null;
  readonly link?: LinkSaid;
}

/** Every message the page sends the game's thread. */
export type ToGame =
  | Asked<GameCalls>
  | { readonly kind: 'view'; readonly view: View }
  /** The input since the last, and the pad where it changed: null as the last pad goes. */
  | { readonly kind: 'input'; readonly events: readonly InputEvent[]; readonly pad?: Pad | null }
  | { readonly kind: 'clock'; readonly clock: ClockSaid };

/** Every message the game's thread sends the page. */
export type ToPage =
  | Answered
  /** The game wants the pointer locked to the canvas, or let go. */
  | { readonly kind: 'lock'; readonly want: boolean }
  | { readonly kind: 'sound'; readonly commands: readonly SoundCommand[] }
  | { readonly kind: 'perf'; readonly perf: PerfSaid }
  /** The graphics device was lost after the game started: nothing is left to draw with. */
  | { readonly kind: 'lost'; readonly why: string }
  /** The line the player reads about the room now, or null once there is nothing to say. */
  | { readonly kind: 'say'; readonly line: Line | null }
  /** The room speaks a protocol this build does not: the page reloads, once for this build's `protocol`. */
  | { readonly kind: 'outdated'; readonly protocol: number }
  /** Something failed on the game's thread that nothing caught: what it was, for the console. */
  | { readonly kind: 'fault'; readonly what: string };

/**
 * The default of a switch over every kind of message. The compiler refuses the switch while a kind is missed, and a
 * message no case knows, from a page of another version, throws here instead of passing unseen.
 */
export function unhandled(kind: never): never {
  throw new Error(`no case handles a message of kind ${JSON.stringify(kind)}`);
}
