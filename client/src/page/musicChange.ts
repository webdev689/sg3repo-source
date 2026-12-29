// When one piece of the album's music gives way to the next, from which of its bars, and over how long.
import { MUSIC } from '../platform/soundSheet.ts';
import { BAR, BEAT, sameEncounter } from './scoreTables.ts';
import type { Loop } from './scoreMixer.ts';

/** A fight's piece as it dies away: the clock it keeps, and when it has gone. */
export interface Dying {
  readonly cue: string;
  readonly loop: Loop;
  readonly epoch: number;
  readonly gone: number;
}
/** What the change is made in the middle of. */
export interface Now {
  /** The cue that plays, and when its first bar was, or null before there was any. */
  readonly from: string;
  readonly epoch: number | null;
  /** Whether a piece is heard, and not only the room. */
  readonly sounding: boolean;
  readonly dying: Dying | null;
  /** The soonest a sound can start, and the first frame of the film that asked. */
  readonly earliest: number;
  readonly begin: number;
  /** The same cue again, for what of it is missing. */
  readonly repairing: boolean;
  /** Nothing plays in the new place but its room. */
  readonly silent: boolean;
  /** The planet's own music plays there, which keeps a clock of its own. */
  readonly planet: boolean;
}
export interface Change {
  /** The new clock, when the piece starts, and how far into it. */
  readonly epoch: number;
  readonly t: number;
  readonly phase: number;
  /** Seconds the old piece takes to go and the new one to come up. */
  readonly fade: number;
  readonly rise: number;
  /** The same recording is already fading out in phase with this one. */
  readonly rejoin?: boolean;
}

/** A fight's piece has two halves, eight bars each, that open on the album's home chord, as the quiet pieces do. */
const HALF = 8 * BAR;

export function changeTo(to: string, now: Now): Change {
  const [cue, was] = [MUSIC[to]!, MUSIC[now.from]],
    { earliest, sounding, dying, repairing } = now;
  let { epoch } = now;
  // The two musics of one place, the quiet and the fight, turn into each other over a bar.
  const turns = !repairing && !now.planet && sameEncounter(now.from, to) && !!was?.fight !== !!cue.fight,
    joins = turns && !!cue.fight;
  // A fight that starts again before its music has gone goes on with it, in step.
  if (joins && dying?.cue === to && dying.gone > earliest) {
    // Retrace as much of the bar as has faded. A late return needs nearly a full bar too.
    const fade = Math.max(0.55, BAR - (dying.gone - earliest));
    return { epoch: dying.epoch, t: earliest, phase: earliest - dying.epoch, fade, rise: fade, rejoin: true };
  }
  // A fight comes in on the next beat; what follows one waits until it has played its bar out.
  const starts = repairing ? undefined : turns ? (joins ? 'beat' : 'bar') : cue.starts,
    beat = was?.beat ?? BEAT,
    // The planet's worker kept its own beat. Only its album fallback has a clock here.
    offPlanet = to === 'vessel' && was?.mood,
    wait = !sounding && (joins || offPlanet) ? 0 : starts === 'bar' ? 4 * beat : starts === 'beat' ? beat : 0;
  if (epoch !== null && wait) epoch += Math.ceil((earliest - epoch) / wait) * wait;
  // A film's piece that comes late joins its picture where it has got to.
  else if (epoch === null || starts) epoch = starts === 'film' ? now.begin : earliest;
  // A passage's piece plays from its first bar, so it waits for the bar line of the music it follows.
  const steps = cue.once && sounding ? 1 / BAR : 5,
    phase = starts ? Math.max(0, earliest - epoch) : Math.ceil((earliest - epoch) * steps) / steps,
    t = epoch + phase,
    fade = cue.fade ?? (now.silent ? 1.6 : 0.55),
    // A fight's last chord rings on under whatever quiet follows it, but a film's.
    dies = !!was?.fight && !cue.fight && !repairing && starts !== 'film';
  if (joins) {
    const half = now.epoch === null ? 0 : (Math.floor((t - now.epoch) / HALF) % 2) * HALF;
    return { epoch: t - half, t, phase: half, fade: BAR, rise: BAR };
  }
  return {
    ...{ epoch, t, phase },
    fade: dies ? Math.max(BAR, fade) : fade,
    rise: cue.whole ? 0.02 : turns ? BAR : fade,
  };
}

type Returns = NonNullable<(typeof MUSIC)[string]['returns']>;

/** Seconds into the deck's music where it answers how the mission ended. */
export function entrance(
  returns: Returns,
  beat: number,
  { length, sampleRate }: Pick<AudioBuffer, 'length' | 'sampleRate'>,
  result: 'mission.won' | 'mission.lost',
): number {
  const bar = 4 * beat * sampleRate;
  // An earlier cut of this recording has different phrases. Start it at the top like a fresh boarding.
  return Math.abs(length - Math.round(returns.bars * bar)) <= 1 ? Math.round(returns[result] * bar) / sampleRate : 0;
}
