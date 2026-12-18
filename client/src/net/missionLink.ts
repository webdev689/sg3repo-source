// The seam between the game and its room for The Hollow Orbit: the room makes the player's run from the file their
// account saved and a seed, and steps it with the inputs the page sends; the page makes its own the same way and
// predicts with it.
// shortcut: the game loop's stand-in until the room's own link lands. It joins no room: it plays the room's part
// alone, with its own run made from the file the store keeps, stepped with each input, its saves kept in the store
// and its fingerprint held to the page's. Replace it with the room's link.
import type { Clock } from '../../../shared/rooms/clock.ts';
import type { Store } from '../platform/platform.ts';
import { loadMission, type Mission, type MissionInput, type MissionOptions } from '../rules/mission.ts';
import type { Dial } from './channels.ts';
import type { Measured } from './linkMeasure.ts';
import type { Said } from './roomLink.ts';

/** What the room made the player's run from: the file it resumes (`null` for none) and the seed. */
export interface MissionStart {
  readonly saved: string | null;
  readonly seed: number;
}

export interface MissionLink {
  /** `started` hears each welcome: the first, and each after a rejoin. The page makes its run anew from it. */
  onStart(started: (start: MissionStart) => void): void;
  /** One tick's input, as the page stepped its own run with it, and that run's fingerprint after it. */
  ticked(input: MissionInput, fingerprint: bigint): void;
  /** The link's measures, for the perf readout. */
  readonly measured: Measured;
  /** The page's network came back: rejoin now rather than at the next wait's end. */
  networkBack(): void;
  /** The player signed in to another account: leave the room and join again at once, so the room loads that
   *  account's file (heard by `onStart`). */
  rejoin(): void;
}

/** The game's key, under which the file is kept. */
const GAME_KEY = 'hollow-orbit.3';
const STILL: Measured = { lagMs: 0, strayMs: 0, lost: 0 };

/** Joins the room `dial` reaches with `options`, saying its lines through `said`, timed by `clock`; the stand-in
 *  keeps the file in `store`. */
export function openMissionLink(
  _dial: Dial,
  options: MissionOptions,
  _said: Said,
  _clock: Clock,
  store?: Store,
): MissionLink {
  let heard: ((start: MissionStart) => void) | null = null;
  let room: Mission | null = null;
  let told = false;
  const join = async (): Promise<void> => {
    room ??= await loadMission();
    const kept = await store?.read(GAME_KEY);
    const saved = typeof kept === 'string' ? kept : null;
    let file: unknown = null;
    try {
      file = JSON.parse(saved ?? 'null');
    } catch {
      // A file it cannot read is none.
    }
    room.make(file, options, 1);
    room.events();
    heard?.({ saved, seed: 1 });
  };
  return {
    onStart(started) {
      heard = started;
      void join();
    },
    ticked(input, fingerprint) {
      if (!room) return;
      room.tick(input);
      for (const event of room.events())
        if (event.kind === 'save' && !(JSON.parse(event.profile) as { practice?: boolean }).practice)
          void store?.keep(GAME_KEY, event.profile);
      if (room.fingerprint() !== fingerprint && !told) {
        told = true;
        console.warn('The page and its room disagree; the room would close the page here.');
      }
    },
    measured: STILL,
    networkBack: () => undefined,
    rejoin: () => void join(),
  };
}
