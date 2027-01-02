// What a commander's life teaches them between missions: what came of each flight, whether a player did what they had
// agreed to, and what others tell them. What they did on the ground they learned there.

import type { Checkup } from '../../../shared/crew/medical.ts';
import type { Extraction } from '../../../shared/crew/sortie.ts';
import { ACTS, CUES, planetCue } from '../../../shared/minds/cues.ts';
import type { Mind, Minds } from '../../../shared/minds/door.ts';
import { PLAIN } from '../../../shared/minds/natures.ts';
import { about, playerNumber } from '../../../shared/minds/people.ts';
import type { Assignment } from '../commandEncounter.ts';
import { HOUR } from '../limits.ts';

/** What became of somebody's soldier. */
export type Fate = 'fit' | 'hurt' | 'dead' | 'left';

export const fateOf = (status: Extraction, outcome: Checkup['outcome']): Fate =>
  status === 'left' ? 'left' : outcome === 'dead' || outcome === 'fit' ? outcome : 'hurt';

/** A flight as the one it is told for had it. */
export interface Flight {
  /** The receipt everybody on it shares. */
  readonly id: string;
  /** When it ended, in milliseconds since 1970. */
  readonly at: number;
  /** A mission a player was on, and not a flight of the watch. */
  readonly real: boolean;
  readonly won: boolean;
  readonly region?: string | undefined;
  readonly order?: Assignment | undefined;
  readonly level?: number | undefined;
  /** Level 3 or more, where that is all anybody knows of it. */
  readonly hard?: boolean | undefined;
  /** The cue for who came for the place. */
  readonly foe?: number | undefined;
  readonly own: Fate;
  /** Everybody else on it, by the number they have at home: a player's is `PILOT_LIMIT` or more, and null is nobody
   *  this commander knows. */
  readonly others: readonly { readonly who: number | null; readonly fate: Fate }[];
}

const KIND: Partial<Record<Assignment, number>> = {
  Defense: CUES.DEFENSE,
  Conquest: CUES.CONQUEST,
  Expedition: CUES.EXPEDITION,
};

/** What is so of a flight before it goes: where to, what for, against whom, and how hard it is. */
export const cuesOf = ({
  region,
  order,
  level,
  hard,
  foe,
}: Pick<Flight, 'region' | 'order' | 'level' | 'hard' | 'foe'>): number[] =>
  [
    region !== undefined ? planetCue(region) : undefined,
    order && KIND[order],
    level !== undefined ? CUES.LEVEL + level : undefined,
    (hard ?? (level ?? 0) >= 3) ? CUES.HARD : undefined,
    foe,
  ].filter((cue) => cue !== undefined);

/** What a flight costs whoever it ends like this for. */
export const HARM: Record<Fate, number> = { fit: 0, hurt: 0.5, dead: 1, left: 1.5 };

/** What came of a flight: what it cost them, whether it was won, and who else came to harm. */
export const cameOf = ({ own, won, others }: Pick<Flight, 'own' | 'won' | 'others'>) =>
  [HARM[own], Number(won), -0.5 * others.filter(({ fate }) => fate !== 'fit').length] as const;

/** They learn a flight as a whole, by whoever was on it with them. */
export function fly(mind: Mind, flight: Flight): void {
  // Two players can share a number, and a cue said twice would count twice.
  const company = new Set(flight.others.flatMap(({ who }) => (who === null ? [] : [about(who)])));
  mind.learn(Math.floor(flight.at / HOUR), ACTS.FLY, cameOf(flight), [...cuesOf(flight), ...company]);
}

/** They see whether a player flew what the two of them had agreed on. */
export const seeKept = (mind: Mind, when: number, player: number, kept: boolean) =>
  mind.learn(Math.floor(when / HOUR), ACTS.KEEPS, [0, Number(kept), 0], [about(player)]);

/** The most nights anybody sleeps at once. */
const MOST_NIGHTS = 7;

/** They sleep every night from one hour to another, by the day and not by how long it is: whoever is asked after every
 *  hour sleeps too. */
export function sleep(mind: Mind, from: number, to: number): void {
  const nights = Math.floor(to / 24) - Math.floor(from / 24);
  if (nights > 0) mind.rest(Math.min(MOST_NIGHTS, nights));
}

/** What somebody has to teach: all they have found, and nothing of anybody they know. */
export const lessonsOf = (door: Minds, text: string): string | undefined =>
  door.open(text, PLAIN, (mind) => mind.sent({ seats: [], gone: [] }))?.said;

/** Tells somebody what another has to teach, as far as they trust them, from 0 to 1. */
export function tell(door: Minds, lessons: string | undefined, pupil: Mind, trust: number): void {
  if (lessons !== undefined) door.open(lessons, PLAIN, (teacher) => teacher.teach(pupil, trust));
}

/** Lives on in the mind of a Union, of the galaxy or of the Lattice, by its text, and gives the new one. Whoever has
 *  none yet is born, each a little unlike the others. So is whoever nobody can read, alone. */
export function liveOn(door: Minds, who: string, text: string | undefined, use: (mind: Mind) => void): string {
  const lived = text === undefined ? null : door.open(text, PLAIN, use);
  if (lived) return lived.text;
  if (text !== undefined) console.error('Nobody can read the mind of ' + who + ', which is born again.');
  return door.open('born', PLAIN, (mind) => {
    mind.stir(playerNumber(who));
    use(mind);
  })!.text;
}
