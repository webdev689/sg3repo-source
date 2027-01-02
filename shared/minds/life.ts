// What the accounts and the rooms hand each other of an AI commander's own life: the mind they go down with, and what a
// mission made of it. It stays between the two Workers. A page gets only what the mission's rules need, by seat.

import { MOST_PEOPLE, type Party } from './people.ts';

/** Who they are for good, their mind as it is now, and the hour it was so. */
export interface Life {
  readonly mind: string;
  readonly nature: string;
  readonly hour: number;
}

/** What they come home with: what the mission made of their mind, who had which seat, the hour they went down with it
 *  and the cue for who came for the place. */
export interface Lived {
  readonly mind: string;
  readonly party: Party;
  readonly hour: number;
  readonly foe?: number;
}

/** No mind is longer: a full one is about 16,000 characters. */
export const MOST_MIND = 24_000;

/** Whether this is a mind written down, as far as anybody can tell without reading it. */
export const mindLike = (text: unknown): text is string =>
  typeof text === 'string' && text.length <= MOST_MIND && /^b\.[0-9a-z.-]+$/.test(text);

/** What came from a room, if it is whole. Anything else is left out, and never stops a payment. */
export function livedIn(value: unknown): Lived | undefined {
  const { mind, party, hour, foe } = (value ?? {}) as Partial<Lived>;
  const whole = (number: unknown, most: number): number is number =>
    Number.isInteger(number) && (number as number) >= 0 && (number as number) < most;
  const people = (all: unknown, many: number): all is (number | null)[] =>
    Array.isArray(all) && all.length === many && all.every((one) => one === null || whole(one, MOST_PEOPLE));
  if (!mindLike(mind) || !whole(hour, 1e8) || (foe !== undefined && !whole(foe, 256))) return undefined;
  if (!people(party?.seats, 4) || !people(party?.gone, 2)) return undefined;
  return { mind, party: { seats: party.seats, gone: party.gone }, hour, ...(foe !== undefined && { foe }) };
}
