// The one mind (`crates/mind`) behind its WebAssembly door (`crates/mind-wasm`), for the accounts, where commanders
// live between missions, and for the rooms, which send them down. A mind is text wherever it is kept. It is opened for
// as long as something is asked of it, and what it has become is text again. Nothing here waits for anything, so two
// requests on one Worker never share an open mind.

import { exportsUnlike, type HandsOver, takeOut } from '../doors.ts';
import { type Nature, natureText } from './natures.ts';
import { type Party, partyText } from './people.ts';

/** What came of something, or is guessed to: what hurt, what was gained, and how its own fared. One is a life, a task
 *  done, or a friend saved. */
export type Came = readonly [harm: number, gain: number, kin: number];
/** How much more good than harm that is. */
export const goodOf = ([harm, gain, kin]: Came): number => gain + kin - harm;

export interface Surprise {
  /** One is as wrong as it thought it might be. */
  readonly size: number;
  /** Better or worse than it had guessed, by what matters to it. */
  readonly turn: number;
}
export interface Link {
  readonly act: number;
  readonly cue: number;
  readonly came: Came;
  /** How unsure of it the mind is. */
  readonly doubt: number;
  /** How wrong it usually is where that cue is so: little of somebody it can read, a lot of somebody it never can. */
  readonly usual: number;
}
/** A moment it remembers. */
export interface Scene {
  /** When it was, in hours since 1970. */
  readonly when: number;
  readonly act: number;
  readonly nights: number;
  readonly came: Came;
  readonly turn: number;
  /** How strongly it is remembered. */
  readonly mark: number;
  readonly cues: readonly number[];
}
/** Two things it has found to mean something only together. */
export interface Idea {
  readonly act: number;
  readonly pair: readonly [number, number];
}

interface Exports extends HandsOver {
  reserve(length: number): number;
  mind_say(address: number, length: number): bigint;
}
const KINDS: Record<keyof Exports, 'function' | 'memory'> = {
  memory: 'memory',
  reserve: 'function',
  release: 'function',
  mind_say: 'function',
};
const PARTS = 1e5;
/** How sure a number said as text can be: a hundred-thousandth, and never so big that it stops being whole. */
const said = (value: number) => Math.round(Math.max(-1e4, Math.min(1e4, value)) * PARTS) || 0;
const list = (cues: readonly number[]) => cues.join(',') || '-';
const numbers = (row: string) => row.split(' ').map(Number);
const rows = (text: string) => (text ? text.split('\n').map(numbers) : []);

/** An open mind. It is somebody's for as long as `Minds.open` lets them have it, and no longer. */
export class Mind {
  readonly #say: (words: string) => string | null;
  /** Its number behind the door. */
  readonly number: string;

  constructor(say: (words: string) => string | null, number: string) {
    this.#say = say;
    this.number = number;
  }

  #ask(what: string, ...words: (string | number)[]): string {
    const said = this.#say([what, this.number, ...words].join(' '));
    // Words hold people's numbers, and an error ends in a log: it names what was asked and nothing else.
    if (said === null) throw new Error(`The mind makes nothing of what it was asked to ${what}`);
    return said;
  }

  /** Something they did, or that befell them: they are surprised by it, change, and may remember it. */
  learn(when: number, act: number, came: Came, cues: readonly number[]): Surprise {
    const [size = 0, turn = 0] = numbers(this.#ask('learn', when, act, ...came.map(said), list(cues)));
    return { size: size / PARTS, turn: turn / PARTS };
  }

  /** Something small they only saw: they change by it, and do not remember it. */
  see(act: number, came: Came, cues: readonly number[]): Surprise {
    const [size = 0, turn = 0] = numbers(this.#ask('see', act, ...came.map(said), list(cues)));
    return { size: size / PARTS, turn: turn / PARTS };
  }

  /** What they guess will come of something as things are, how unsure they are of it, and how wrong such a guess
   *  usually is. */
  expect(act: number, cues: readonly number[]): Omit<Link, 'act' | 'cue'> {
    const [harm = 0, gain = 0, kin = 0, doubt = 0, usual = 0] = numbers(this.#ask('expect', act, list(cues)));
    return { came: [harm / PARTS, gain / PARTS, kin / PARTS], doubt: doubt / PARTS, usual: usual / PARTS };
  }

  /** What they would do, of what they may and how they lean to each, and the next best. */
  choose(may: readonly (readonly [act: number, lean: number])[], cues: readonly number[]) {
    const [act = 0, over = 0] = numbers(
      this.#ask('choose', may.map(([act, lean]) => `${act}:${said(lean)}`).join(','), list(cues)),
    );
    return { act, over: over || undefined };
  }

  /** What speaks for one act over another, or for it at all: each cue and how much it says, the weightiest first. */
  why(act: number, over: number | undefined, cues: readonly number[]) {
    return rows(this.#ask('why', act, over ?? 0, list(cues))).map(
      ([cue = 0, says = 0]) => [cue, says / PARTS] as const,
    );
  }

  /** Nights slept: what they remember turns into what they expect, and fades. */
  rest(nights: number): void {
    if (nights > 0) this.#ask('rest', Math.min(200, Math.floor(nights)));
  }

  /** Tells another what they have found, as far as the other trusts them. The lesson passes on, and the memory does
   *  not. */
  teach(other: Mind, trust: number): void {
    this.#ask('teach', other.number, said(trust));
  }

  /** Makes somebody newly born a little unlike everybody else. */
  stir(seed: number): void {
    this.#ask('stir', seed >>> 0);
  }

  /** Lets go of everything they hold of a person. */
  forget(person: number): void {
    this.#ask('forget', person);
  }

  /** A person is gone: what they expected of them they go on expecting, until they have stopped looking. */
  lose(person: number): void {
    this.#ask('lose', person);
  }

  /** What they take on a mission, as text: what they expect, and of people only those who are there. */
  sent(party: Party): string {
    return this.#ask('sent', partyText(party));
  }

  /** Brings home what they made of a mission that ended at `when`. False, and nothing changed, if none can read it. */
  bring(back: string, when: number, party: Party): boolean {
    return this.#say(['bring', this.number, back, when, partyText(party)].join(' ')) !== null;
  }

  /** Whether life has lately been better or worse than they guessed. */
  get mood(): number {
    return Number(this.#ask('mood')) / PARTS;
  }

  /** How often they have done something, or seen it done. */
  times(act: number): number {
    return Number(this.#ask('times', act));
  }

  links(): Link[] {
    return rows(this.#ask('links')).map(([act = 0, cue = 0, harm = 0, gain = 0, kin = 0, doubt = 0, usual = 0]) => ({
      act,
      cue,
      came: [harm / PARTS, gain / PARTS, kin / PARTS],
      doubt: doubt / PARTS,
      usual: usual / PARTS,
    }));
  }

  ideas(): Idea[] {
    return rows(this.#ask('ideas')).map(([act = 0, a = 0, b = 0]) => ({ act, pair: [a, b] }));
  }

  scenes(): Scene[] {
    return rows(this.#ask('scenes')).map(
      ([when = 0, act = 0, nights = 0, harm = 0, gain = 0, kin = 0, turn = 0, mark = 0, ...cues]) => ({
        ...{ when, act, nights, cues },
        came: [harm / PARTS, gain / PARTS, kin / PARTS],
        turn: turn / PARTS,
        mark: mark / PARTS,
      }),
    );
  }
}

export class Minds {
  readonly #exports: Exports;

  /** Throws if the module is not the mind's door. */
  constructor(module: WebAssembly.Module) {
    const problems = exportsUnlike(module, KINDS);
    if (problems.length) throw new Error(`mind.wasm is not the mind's door: it ${problems.join(', ')}`);
    this.#exports = new WebAssembly.Instance(module, {}).exports as unknown as Exports;
  }

  /** What comes of a few words, or null for words nobody can make anything of. */
  #say = (words: string): string | null => {
    const exports = this.#exports;
    const bytes = new TextEncoder().encode(words);
    const address = exports.reserve(bytes.length);
    let answer: bigint;
    try {
      new Uint8Array(exports.memory.buffer, address, bytes.length).set(bytes);
      answer = exports.mind_say(address, bytes.length);
    } catch (fault) {
      // A module that broke off halfway is not to be asked again.
      if (ready === this) ready = undefined;
      throw fault;
    } finally {
      exports.release(address, bytes.length);
    }
    return answer ? new TextDecoder().decode(takeOut(exports, answer)).slice(1) : null;
  };

  /** Opens somebody's mind for as long as `use` runs, and hands back what it said and what the mind has become, or null
   *  where nobody can read `text`. 'born' opens one with what everybody is born with, and 'blank' one with nothing at
   *  all. A mind that is changed here is changed for good only once its text is kept. Throws
   *  where it is the door that opens for nobody, so that nobody is taken for somebody who has lost their mind. */
  open<T>(text: string, nature: Nature, use: (mind: Mind) => T): { readonly said: T; readonly text: string } | null {
    const first = { born: '-', blank: 'new' }[text] ?? text;
    const number = this.#say(['open', first, natureText(nature)].join(' '));
    if (number === null) {
      const anybody = this.#say('open - ' + natureText(nature));
      if (anybody === null) throw new Error('mind.wasm opens for nobody');
      this.#say('shut ' + anybody);
      return null;
    }
    try {
      const said = use(new Mind(this.#say, number));
      return { said, text: this.#say('write ' + number)! };
    } finally {
      this.#say('shut ' + number);
    }
  }
}

let module: WebAssembly.Module | undefined;
let ready: Minds | undefined;

/** Gives this Worker its minds. Where nobody does there are none, and everything goes as it did before there were. */
export function useMinds(made: WebAssembly.Module | undefined): void {
  [module, ready] = [made, undefined];
}

/** This Worker's minds, or null where it was given none. */
export const minds = (): Minds | null => (module ? (ready ??= new Minds(module)) : null);
