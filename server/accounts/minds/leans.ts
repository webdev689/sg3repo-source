// Where commanders and their Unions would rather go, by what their own minds expect of each front and what they would
// like to find out. It is one more term beside all those a posting and a rally go by, held so that it never decides
// over the war's own needs alone. What is read here is asked and let go of: no mind is ever put on a career.

import type { Registry } from '../../../shared/union/state.ts';
import { ACTS, planetCue } from '../../../shared/minds/cues.ts';
import { type Link, type Mind, type Minds, minds } from '../../../shared/minds/door.ts';
import { type Nature, PLAIN } from '../../../shared/minds/natures.ts';
import type { Front, War } from '../../../shared/war/war.ts';
import type { Db } from '../database.ts';
import { natureOf } from './natures.ts';
import { type Row, unionKey } from './store.ts';
import { frontCues } from './war.ts';

/** How much more, or less, somebody is drawn to a front than to the others on offer. */
export type Lean = (front: Front) => number;
type Guess = Omit<Link, 'act' | 'cue'>;

/** The most it ever adds or takes, and how much one whole life, task or friend more says. */
export const MOST_LEAN = 12;
const SAYS = 24;
/** By how many things most fronts are told apart. Of a front with fewer there is not the less to find out. */
const TOLD_BY = 4;
/** How much a front nobody in the galaxy can foretell draws the curious, beside what they do not know themselves. */
const RIDDLE = 0.5;
/** How many minds one statement reads. */
const PAGE = 40;

const STORED = 'SELECT who,body FROM command_minds WHERE';
type Text = Pick<Row, 'who' | 'body'>;

/** The minds one try at the commanders' watch goes by: read once, and the same for every hour it plays. */
export class Leans {
  readonly #database: Db;
  readonly #door: Minds;
  readonly #texts: Map<string, string>;
  readonly #asked = new Set<string>();
  /** What somebody guessed of something, by who, the act and its cues: most fronts stand for many hours. */
  readonly #guesses = new Map<string, Guess>();
  /** How wrong the galaxy usually is about each planet, by its cue. */
  #riddles: ReadonlyMap<number, number> | undefined;

  constructor(database: Db, door: Minds, texts: readonly Text[]) {
    [this.#database, this.#door] = [database, door];
    this.#texts = new Map(texts.map(({ who, body }) => [who, body]));
  }

  /** Reads the minds of whoever leads these flights. Whoever cannot be read leans nowhere. */
  async know(groups: readonly (readonly number[])[]): Promise<void> {
    const wanted = [...new Set(groups.map(([first]) => 'p' + first))].filter((who) => !this.#asked.has(who));
    if (!wanted.length) return;
    try {
      const pages = Array.from({ length: Math.ceil(wanted.length / PAGE) }, (_page, index) =>
        this.#database
          .prepare(`${STORED} who IN (SELECT value FROM json_each(?1))`)
          .bind(JSON.stringify(wanted.slice(index * PAGE, (index + 1) * PAGE))),
      );
      const answers = await this.#database.batch<Text>(pages);
      for (const { who, body } of answers.flatMap(({ results }) => results)) this.#texts.set(who, body);
      for (const who of wanted) this.#asked.add(who);
    } catch (error) {
      console.error('Nobody could ask the AI commanders where they would rather go:', error);
    }
  }

  /** What a mind says, or undefined where there is nobody to ask. */
  #ask<T>(who: string, nature: Nature, use: (mind: Mind) => T): T | undefined {
    const text = this.#texts.get(who);
    if (text === undefined) return undefined;
    try {
      const answer = this.#door.open(text, nature, use);
      // Whoever nobody can read is born again at the next turn, which says so.
      if (!answer) this.#texts.delete(who);
      return answer?.said;
    } catch (error) {
      // It is the door that broke, and it opens for nobody else either.
      this.#texts.clear();
      console.error('The AI commanders go out without asking their minds:', error);
      return undefined;
    }
  }

  /** What they guess of an act for each of these. */
  #guess(who: string, nature: Nature, act: number, all: readonly (readonly number[])[]): Guess[] | undefined {
    const keyOf = (cues: readonly number[]) => [who, act, ...cues].join(' ');
    const fresh = all.filter((cues) => !this.#guesses.has(keyOf(cues)));
    if (fresh.length) {
      const said = this.#ask(who, nature, (mind) => fresh.map((cues) => mind.expect(act, cues)));
      if (!said) return undefined;
      for (const [index, cues] of fresh.entries()) this.#guesses.set(keyOf(cues), said[index]!);
    }
    return all.map((cues) => this.#guesses.get(keyOf(cues))!);
  }

  /** How little the galaxy can tell what becomes of a place. */
  #riddle(region: string): number {
    this.#riddles ??= new Map(
      this.#ask('war', PLAIN, (mind) =>
        mind.links().flatMap(({ act, cue, usual }) => (act === ACTS.TIDE ? [[cue, usual] as const] : [])),
      ),
    );
    return this.#riddles.get(planetCue(region)) ?? 0;
  }

  #lean(who: string, nature: Nature, acts: readonly number[], war: War, fronts: readonly Front[]): Lean | undefined {
    const cues = fronts.map((front) => frontCues(war, front));
    const guesses = acts.map((act) => this.#guess(who, nature, act, cues));
    if (!fronts.length || guesses.some((one) => !one)) return undefined;
    const all = guesses.flatMap((one) => one!);
    // Nobody likes to find out where even the safest thing they can do is dangerous.
    const calm = 1 - Math.max(0, Math.min(1, ...all.map(({ came }) => came[0])));
    const scores = fronts.map(({ region }, index) => {
      const says = guesses.map((one) => {
        const { came, doubt } = one![index]!;
        const worth = came.reduce((sum, part, kind) => sum + part * nature.needs[kind]!, 0);
        return worth + nature.wonder * calm * Math.sqrt((doubt * TOLD_BY) / (cues[index]!.length + 1));
      });
      const riddle = nature.wonder * calm * RIDDLE * Math.sqrt(this.#riddle(region));
      return says.reduce((sum, one) => sum + one, 0) / says.length + riddle;
    });
    // Only what makes one front better than another counts: somebody who expects the same everywhere leans nowhere.
    const usual = scores.reduce((sum, one) => sum + one, 0) / scores.length;
    return (front) => {
      const more = ((scores[fronts.indexOf(front)] ?? usual) - usual) * SAYS;
      return Math.round(Math.max(-MOST_LEAN, Math.min(MOST_LEAN, more)) * 1000) / 1000 || 0;
    };
  }

  /** Where the commander at `index` would rather fly. */
  pilot(index: number, war: War): Lean | undefined {
    return this.#lean('p' + index, natureOf(index), [ACTS.FLY], war, war.fronts);
  }

  /** Where each Union would rather call its people, by its tag: by how flights went there, and what rallies came to. */
  unions(war: War, register: Registry | undefined): (tag: string, fronts: readonly Front[]) => Lean | undefined {
    return (tag, fronts) => {
      const house = register?.unions[tag];
      return house && this.#lean(unionKey(house), PLAIN, [ACTS.FLY, ACTS.RALLY], war, fronts);
    };
  }
}

/** The minds the next watch goes by, or undefined where there are none or nobody can ask them: everybody then goes
 *  where they would have gone without. */
export async function leansOf(database: Db): Promise<Leans | undefined> {
  try {
    const door = minds();
    if (!door) return undefined;
    const { results } = await database.prepare(`${STORED} who='war' OR who GLOB 'u*'`).all<Text>();
    return new Leans(database, door, results);
  } catch (error) {
    console.error('The AI commanders go out without asking their minds:', error);
    return undefined;
  }
}
