// What a mind says of itself (`speaks.ts`), as numbers and codes: whoever speaks for it makes the sentences. What there
// is nothing to is left out, and what is there comes with how sure they are of it and how often they have seen it.
//
// How sure: 0 is somebody who has never met it, and 1 somebody who has no doubt. Once seen is about 0.4, three times
// 0.7, and from 0.9 on they know. Whoever was only told of something is never past 0.5. To be sure of somebody is not
// to read them: of one who comes every other time they are quite sure, at evens, and still never know (`off`).

import type { Came } from '../../../shared/minds/door.ts';

/** What was so. */
export interface So {
  /** By the numbers in `CUES`, and never anybody's. None at all is "whatever else is so". */
  readonly cues: readonly number[];
  /** Whether the player they speak to was in it. Other players go unnamed, so nobody may be said to have been alone. */
  readonly you: boolean;
  /** The AI commanders in it, by pilot id, for whoever checks that they may be named. */
  readonly cites: readonly string[];
  /** Who of them lay on the ground, by pilot id, or `you`. */
  readonly lying: readonly string[];
}
/** What they guess will come of something. */
export interface Guess {
  /** What it costs them, what it gains and how their own fare: one is a life, a task done, a friend saved. */
  readonly came: Came;
  /** That as one number, by what matters to them: above nought is good. */
  readonly worth: number;
  /** How much of `worth` is there because of what is so. */
  readonly beside: number;
  /** How much better or worse they think of it than everybody is born to. Near nought, nobody had to teach them. */
  readonly unlike: number;
  readonly sure: number;
  /** How far off such a guess usually is. */
  readonly off: number;
  /** How often they have done it, or seen it done, by anybody and however things were. Never, and still not what
   *  everybody is born to think (`unlike`): then others told them. */
  readonly times: number;
}
/** Something they expect, by its act in `ACTS`. */
export interface Expectation extends So, Guess {
  readonly act: number;
}
/** What they expect somebody to do. */
export interface Deed {
  /** Of `ACTS`. `STANDS` and the side after it: 0 is ahead as they come up to a place, and on round it by sixths. */
  readonly act: number;
  /** How much of the time, from 0 to 1. */
  readonly chance: number;
  /** How much more often than they would expect it of somebody they had never met, or less. */
  readonly beside: number;
  readonly sure: number;
  /** How far off they usually are about this one: below 0.3 they read them, and above 0.42 they never know. Only once
   *  they are sure enough to tell, and not for the small things they just see, which are too small to tell by. */
  readonly off?: number;
  /** Of `COMES`: how much of the time they expect this one to come where it is they who lie there. Part of it they know
   *  from others who came for them or did not, so only a moment with `MINE` in it says that this one ever had to. */
  readonly mine?: Pick<Deed, 'chance' | 'sure'>;
  /** How often they have seen anybody do it or fail to, and how often this one at the least. */
  readonly times: number;
  readonly least: number;
}
/** A moment they remember. */
export interface Moment extends So {
  /** In hours since 1970. */
  readonly when: number;
  readonly act: number;
  readonly came: Came;
  /** How much better or worse it went than they had guessed, by what matters to them. */
  readonly turn: number;
  /** How strongly they remember it. */
  readonly mark: number;
  /** Of something they did themselves in a fight: what they would rather do there now, if that is something else. */
  readonly rather?: number;
  /** And what now speaks for what they did, or against it, the weightiest first. */
  readonly why?: readonly Reason[];
}
/** A moment that changed what they expect of the same again, by what matters to them. */
export interface Change extends Moment {
  readonly before: number;
  readonly now: number;
}
/** Between what they choose: in a fight, with somebody on the ground, with somebody on their shoulders, as a squad. */
export type Among = 'fight' | 'aid' | 'load' | 'squad';
/** What speaks for something where something is so, or against it, and how much. */
export interface Reason extends So {
  readonly says: number;
  readonly sure: number;
}
/** Something they do in a fight, and why: for and against it beside what else they know to do there, the most first. */
export interface Way {
  readonly act: number;
  readonly among: Among;
  readonly times: number;
  readonly when: readonly Reason[];
  readonly not: readonly Reason[];
  /** The time they remember most that they did it. */
  readonly moment?: Moment;
}
/** What they would do in a fight where something is so, and what they think next best of. */
export interface Choice extends So {
  readonly among: Among;
  readonly act: number;
  readonly over?: number;
  /** How much better it looks than anything else, and how much of that is because of what is so. */
  readonly lead: number;
  readonly says: number;
  readonly sure: number;
  readonly times: number;
  /** What everybody is born to do there. Where it is something else, this is a way of their own. */
  readonly others?: number;
}
/** What they hold of somebody. */
export interface Known {
  readonly deeds: readonly Deed[];
  /** What changes for them where this one is about, or lies there, the most first: how flights go, what they do. */
  readonly together: readonly Expectation[];
  /** The three moments with them they remember most, and all they remember of the last hour they had any. It may well
   *  be older than the last mission: of one that went as expected nothing is remembered. */
  readonly moments: readonly Moment[];
  readonly last: readonly Moment[];
  readonly changed: readonly Change[];
}
/** Somebody who is gone for good, and what they most go on expecting of them. */
export interface Missed {
  readonly who: string;
  /** How much good they still look for from them, in all. */
  readonly much: number;
  readonly act: number;
  readonly sure: number;
}
/** What every mind but the galaxy's can say of itself. */
export interface Own {
  /** Whether life has lately been better or worse than they guessed. A night halves it. */
  readonly mood: number;
  readonly fears: readonly Expectation[];
  readonly likes: readonly Expectation[];
  /** What they remember most, and what lately changed their mind, the newest first. */
  readonly moments: readonly Moment[];
  readonly changed: readonly Change[];
  /** Everything they have done in a fight since they were born, and what they would do where. */
  readonly ways: readonly Way[];
  readonly picks: readonly Choice[];
  /** Two things nobody is born knowing to go together, which make the best of something they do. */
  readonly trick?: Expectation;
}
/** An AI commander. What is in `you` is not in `moments` and `changed` as well. */
export interface LifeSaid extends Own {
  readonly you?: Known;
  readonly comrades: readonly (Known & { readonly who: string })[];
  readonly missed: readonly Missed[];
}
/** A Union: how the flights, the rallies and the flights with another Union go that it knows best, and what was so of
 *  them. */
export interface UnionSaid extends Own {
  readonly flights?: Expectation;
  readonly rallies?: Expectation;
  readonly allies?: Expectation;
}
/** The galaxy: how fronts moved that nobody had guessed, and the planets where nobody can. */
export interface WarSaid {
  readonly strange: readonly Moment[];
  readonly unsure: readonly (Expectation & { readonly planet: string })[];
}
