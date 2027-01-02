// The numbers people go by in a mind (`crates/mind/src/party.rs`). At home a person has one number for good. On a
// mission there are only seats, so nobody who reads what a commander went down with learns whom else they know.

import { PILOT_LIMIT } from '../commanders.ts';

/** How many go on a mission together, and how many of those who are gone they may still miss there. */
const SEATS = 4;
const MISSED = 2;
/** At home a person has three cues from here on: that they are about, that they are gone, and that they lie there. */
export const PEOPLE = 256;
/** The most people there are numbers for. */
export const MOST_PEOPLE = Math.floor((32768 - PEOPLE) / 3);

/** Who has which seat on a mission, and who is missed there. A seat with nobody anybody knows in it has no number. */
export interface Party {
  readonly seats: readonly (number | null)[];
  readonly gone: readonly (number | null)[];
}

/** An AI commander's number: `p12` is 12. */
export const commanderNumber = (pilot: string): number => Number(pilot.slice(1));

/** A player's number, drawn from their account, above every commander's. Two players share one now and then, and then
 *  a commander takes the one for the other: with the few dozen anybody flies with, hardly ever. */
export function playerNumber(account: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < account.length; i++) hash = Math.imul(hash ^ account.charCodeAt(i), 0x01000193);
  return PILOT_LIMIT + ((hash >>> 0) % (MOST_PEOPLE - PILOT_LIMIT));
}

/** What a mind calls a person: that they are about, that they are gone, or that they lie on the ground. */
export const about = (person: number): number => PEOPLE + person * 3;
export const missing = (person: number): number => PEOPLE + person * 3 + 1;
export const lying = (person: number): number => PEOPLE + person * 3 + 2;
/** Whose a cue is, or null where it is nobody's. */
export const whose = (cue: number): number | null =>
  cue >= PEOPLE && cue < PEOPLE + MOST_PEOPLE * 3 ? Math.floor((cue - PEOPLE) / 3) : null;

/** A party as the mind's door reads it. */
export function partyText({ seats, gone }: Party): string {
  const line = (all: readonly (number | null)[], most: number) =>
    Array.from({ length: most }, (_unused, index) => all[index] ?? '-').join(',');
  return line(seats, SEATS) + ' ' + line(gone, MISSED);
}
