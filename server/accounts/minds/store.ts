// The minds' own table: how the turn claims it, what it keeps there, and how it finds who knows somebody. Nobody but
// the turn writes here (`turn.ts`), and everything it writes goes in together or not at all.

import { about, lying, missing } from '../../../shared/minds/people.ts';
import type { House } from '../../../shared/union/state.ts';
import type { Db, Statement } from '../database.ts';

/** A mind as it is kept: how far they have lived, and the last of their reports they took in. */
export interface Row {
  readonly who: string;
  readonly hour: number;
  readonly through: number;
  readonly note: string;
  readonly body: string;
}

/** What a Union's row is called: a tag that is free again can be founded anew, and is another Union then. */
export const unionKey = ({ tag, born }: Pick<House, 'tag' | 'born'>): string => `u${tag}.${born}`;

/** What a part of the turn leaves to be kept with all the rest: minds, and other writes that ask for the stamp. */
export interface Kept {
  readonly rows: readonly Row[];
  readonly writes: readonly Statement[];
}

/** Whoever wrote their stamp on the galaxy's row has this turn, and every write of it asks for that stamp, `?1`. */
export const MINE = "EXISTS(SELECT 1 FROM command_minds WHERE who='war' AND stamp=?1)";

/** The first statement of a turn: it changes one row, or none where another turn has been since. */
export const claim = (database: Db, stamp: string, before: string): Statement =>
  database.prepare("UPDATE command_minds SET stamp=?1 WHERE who='war' AND stamp=?2").bind(stamp, before);

/** The most characters of minds in one statement, as for the vessels (`unload`). */
const PAGE = 450_000;

export function keep(database: Db, stamp: string, rows: Iterable<Row>): Statement[] {
  const pages: string[][] = [[]];
  let size = 0;
  for (const { who, hour, through, note, body } of rows) {
    const row = JSON.stringify([who, hour, through, note, body]);
    if (size && size + row.length > PAGE) {
      pages.push([]);
      size = 0;
    }
    pages.at(-1)!.push(row);
    size += row.length;
  }
  const write = database.prepare(
    `INSERT INTO command_minds (who,hour,through,note,body)
     SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),json_extract(value,'$[3]'),
       json_extract(value,'$[4]') FROM json_each(?2) WHERE ${MINE}
     ON CONFLICT(who) DO UPDATE SET hour=excluded.hour,through=excluded.through,note=excluded.note,body=excluded.body`,
  );
  return pages.filter((page) => page.length).map((page) => write.bind(stamp, `[${page.join(',')}]`));
}

/** Takes out of the reports after one and up to another what came home in them of a mind, and who was there: their
 *  commander has it all by now, and a player who is forgotten is to stand nowhere. */
export const takenIn = (
  database: Db,
  stamp: string,
  through: readonly (readonly [pilot: string, after: number, last: number])[],
): Statement =>
  database
    .prepare(
      `UPDATE command_sorties SET result=json_remove(result,'$.payment.life') WHERE ${MINE} AND json_valid(result)
       AND seq IN (SELECT sortie.seq FROM json_each(?2) AS home CROSS JOIN command_sorties AS sortie
         ON sortie.pilot=json_extract(home.value,'$[0]') AND sortie.seq>json_extract(home.value,'$[1]')
         AND sortie.seq<=json_extract(home.value,'$[2]'))`,
    )
    .bind(stamp, JSON.stringify(through.filter(([, after, last]) => last > after)));

/** What a mind's text calls a person: about, gone, and lying there. */
export const calls = (person: number): string[] =>
  [about(person), missing(person), lying(person)].map((cue) => cue.toString(36));

/** Which commanders' minds expect something of any of these cues, and of which. What something promises stands in a
 *  text as seven numbers each, after the first two: an act, its cue and what they know of them. Further on a number
 *  can stand for something else, so whoever is found may know nobody: to look is all that costs. */
export async function holders(database: Db, numbers: readonly string[]): Promise<[string, string][]> {
  if (!numbers.length) return [];
  // A body that is no mind has no numbers in it, and must not stop the turn for everybody else.
  const words = `'["'||replace(iif(mind.body GLOB '*[^0-9a-z.-]*','',mind.body),'.','","')||'"]'`;
  const { results } = await database
    .prepare(
      `SELECT DISTINCT mind.who AS who,word.value AS word FROM command_minds AS mind,json_each(${words}) AS word
       WHERE mind.who GLOB 'p*' AND word.value IN (SELECT value FROM json_each(?1)) AND word.key%7=3`,
    )
    .bind(JSON.stringify(numbers))
    .all<{ who: string; word: string }>();
  return results.map(({ who, word }) => [who, word]);
}
