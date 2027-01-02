// A Union's mind is made of its people: every flight one of them flies is felt by it, and whoever comes home from a
// mission with a player tells it what they found. That is how it fights, and it tells them its own way back. It holds
// lessons and other Unions, and nobody by name. One that a player leads lives the same, and calls nobody anywhere.

import { PILOT_LIMIT } from '../../../shared/commanders.ts';
import { ACTS } from '../../../shared/minds/cues.ts';
import type { Mind } from '../../../shared/minds/door.ts';
import { about, commanderNumber, playerNumber } from '../../../shared/minds/people.ts';
import type { House, Registry } from '../../../shared/union/state.ts';
import { politics } from '../commandSociety.ts';
import { HOUR } from '../limits.ts';
import { snapshot } from '../unionStore.ts';
import { cuesOf, type Flight, HARM, lessonsOf, liveOn, sleep, tell } from './lives.ts';
import { type Kept, MINE, type Row, unionKey } from './store.ts';
import { change, type Turn } from './turn.ts';
import { frontCues } from './war.ts';

/** What another Union is called in a Union's own mind, where nobody else has such a number. */
export const unionNumber = (house: Pick<House, 'tag' | 'born'>): number => playerNumber(unionKey(house));

/** How much a Union takes from one of its people, were their name as good as it can be, and they from it. */
const HEARD = 0.3;
const WAY = 0.15;

/** What the board has counted: rallies called, and who went to them and won. */
interface Counts {
  readonly calls: number;
  readonly sent: number;
  readonly won: number;
}
/** What the turn keeps beside a Union's mind: what its board had counted, and the rally it is out on, with the counts
 *  it began by. */
export interface UnionNote extends Partial<Counts> {
  readonly rally?: Counts & { readonly cues: readonly number[] };
}

type Board = ReturnType<typeof politics>[number];
/** A flight as a Union had it: what it cost each of its own on it, how many of them came to harm, and which other
 *  Unions were on it. */
interface Deed {
  readonly flight: Flight;
  readonly harm: number;
  readonly lost: number;
  readonly beside: readonly number[];
}

/** The flights learned this turn, by the Union whose people flew them, each once and in the order they ended. */
function deedsOf({ awake }: Turn, { members, unions }: Registry): Map<string, Deed[]> {
  const deeds = new Map<string, Deed[]>();
  for (const [pilot, { flights }] of awake) {
    const tag = members[pilot]?.tag;
    if (!tag) continue;
    const self = commanderNumber(pilot);
    for (const flight of flights) {
      const crew = [{ who: self, fate: flight.own }, ...flight.others].flatMap(({ who, fate }) =>
        who !== null && who < PILOT_LIMIT ? [{ who, fate, tag: members['p' + who]?.tag }] : [],
      );
      const ours = crew.filter((one) => one.tag === tag);
      // One of them tells it for all, the same one whenever the others learn of it.
      if (ours.some(({ who }) => who < self)) continue;
      const others = new Set(crew.flatMap((one) => (one.tag && one.tag !== tag ? [one.tag] : [])));
      const deed = {
        ...{ flight, lost: ours.filter(({ fate }) => fate !== 'fit').length },
        harm: ours.reduce((sum, { fate }) => sum + HARM[fate], 0) / ours.length,
        beside: [...others].map((other) => unionNumber(unions[other]!)),
      };
      deeds.set(tag, [...(deeds.get(tag) ?? []), deed]);
    }
  }
  const order = ({ flight: a }: Deed, { flight: b }: Deed) => a.at - b.at || (a.id < b.id ? -1 : 1);
  for (const list of deeds.values()) list.sort(order);
  return deeds;
}

/** It feels a flight of its people: what was won, and what it cost them. It tells them of harm as they meet it
 *  themselves, or it would talk everybody out of their fear of where they die. */
function feel(mind: Mind, { flight, harm, lost, beside }: Deed): void {
  const when = Math.floor(flight.at / HOUR);
  const came = [harm, Number(flight.won), -0.5 * lost] as const;
  mind.learn(when, ACTS.FLY, came, cuesOf(flight));
  for (const union of beside) mind.learn(when, ACTS.AIDS, came, [about(union)]);
}

/** Where its board stands now, and what has come of the rally it was out on, if that is over. */
function rallied({ war }: Turn, board: Board | undefined, note: UnionNote) {
  // With a player in the chair there is no board, and what one had begun is not told any further.
  if (!board) return { note: {} };
  const now: Counts = { calls: board.offensives, sent: board.deployments, won: board.victories };
  const { rally, ...then } = note;
  const same = rally?.calls === now.calls;
  if (rally && same && board.target) return { note: { ...now, rally } };
  const sent = now.sent - (rally?.sent ?? 0);
  // Where another was called before anybody heard how this one went, nobody can tell the two apart.
  const over = rally && same ? { cues: rally.cues, share: sent > 0 ? (now.won - rally.won) / sent : 0 } : undefined;
  const front = war?.fronts.find(({ region, opened }) => region === board.target && opened === board.opened);
  if (!war || !front) return { note: now, over };
  // Whoever went in its first hour is counted already, if the turn before this one saw the board without it.
  const first = !rally && then.calls === now.calls - 1;
  const from = { calls: now.calls, sent: first ? then.sent! : now.sent, won: first ? then.won! : now.won };
  return { note: { ...now, rally: { ...from, cues: frontCues(war, front) } }, over };
}

/** Every Union with an AI commander in it lives the hour. `lessons` is what whoever came home has to tell. */
export async function unionsLive(turn: Turn, lessons: ReadonlyMap<string, string>, stamp: string): Promise<Kept> {
  const { database, door, now, hour, records, rows: known } = turn;
  const kept = [...known.keys()].filter((who) => who.startsWith('u'));
  if (!kept.length && !records.some(({ union }) => union)) return { rows: [], writes: [] };
  const { state, revision } = await snapshot(database, now, true);
  // Nobody is in a Union before the register has opened.
  if (!revision) return { rows: [], writes: [] };
  const { results } = await database
    .prepare("SELECT who,hour,through,note,body FROM command_minds WHERE who GLOB 'u*'")
    .all<Row>();
  const stored = new Map(results.map((row) => [row.who, row]));
  const deeds = deedsOf(turn, state);
  const boards = new Map(politics([...records]).map((board) => [board.key, board]));
  const told = new Map<string, string[]>();
  for (const pilot of lessons.keys()) {
    const tag = state.members[pilot]?.tag;
    if (tag) told.set(tag, [...(told.get(tag) ?? []), pilot]);
  }

  const houses = Object.values(state.unions);
  const rows = houses.flatMap((house): Row[] => {
    if (!house.ids.some((id) => state.members[id]?.ai)) return [];
    const who = unionKey(house);
    const row = stored.get(who);
    const flown = deeds.get(house.tag) ?? [];
    const tellers = told.get(house.tag) ?? [];
    const { note: next, over } = rallied(turn, boards.get(house.tag), JSON.parse(row?.note ?? '{}') as UnionNote);
    const note = JSON.stringify(next);
    if (!flown.length && !tellers.length && !over && note === (row?.note ?? '{}')) return [];
    const lived = liveOn(door, who, row?.body, (mind) => {
      sleep(mind, row?.hour ?? hour, hour);
      for (const deed of flown) feel(mind, deed);
      if (over) mind.learn(hour, ACTS.RALLY, [0, over.share, 0], over.cues);
    });
    // It and they both say what they knew before either heard the other.
    const way = tellers.length ? lessonsOf(door, lived) : undefined;
    for (const pilot of tellers) change(turn, pilot, (mind) => tell(door, way, mind, WAY));
    const body = tellers.length
      ? liveOn(door, who, lived, (mind) => {
          for (const pilot of tellers)
            tell(door, lessons.get(pilot), mind, (HEARD * records[commanderNumber(pilot)]!.temper!.reputation) / 100);
        })
      : lived;
    return [{ who, hour, through: 0, note, body }];
  });
  const living = new Set(houses.map(unionKey));
  return {
    rows,
    writes: kept.some((who) => !living.has(who))
      ? [
          database
            .prepare(
              `DELETE FROM command_minds WHERE who GLOB 'u*' AND who NOT IN (SELECT value FROM json_each(?2))
               AND ${MINE}`,
            )
            .bind(stamp, JSON.stringify([...living])),
        ]
      : [],
  };
}
