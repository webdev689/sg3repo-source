// A commander's answer to a line. Every line of the talk is heard and read once, every part that knows something offers
// what it would say, and the best of it is said in the commander's own voice. The same ask gives the same answer.
import { choose } from './choose.ts';
import { facts } from './facts.ts';
import { follow } from './follow.ts';
import { hear } from './hear.ts';
import { library } from './library.ts';
import { keepNotes, notes } from './notes.ts';
import { plan } from './plan.ts';
import { quiz } from './quiz.ts';
import type { Before } from './read.ts';
import { react } from './react.ts';
import { recall } from './recall.ts';
import { self } from './self.ts';
import { take, type Taken } from './take.ts';
import type { Answer, Ask, Heard, HeardTurn, Moment, Part, Sense } from './types.ts';
import { voice } from './voice.ts';
import { wonder } from './wonder.ts';

/** Everybody who may answer, one line each. Which of them does is for `choose.ts` to say, and not for their order. */
export const PARTS: readonly Part[] = [follow, recall, notes, plan, self, facts, quiz, library, wonder, react];
/** Lines of the commander's own that tell the reader nothing of what the next one may be: they fit any subject. */
const ANYTIME = /^(?:react|notes|deeds|states|things)\./;

/** An answer with how sure it is, and what the line was taken for. */
export interface Spoken extends Answer {
  readonly sure: number;
  readonly moment: Moment;
}
export type Hear = (text: string) => Heard;
export type Take = (heard: Heard, before: Before, soFar?: Sense) => Taken;

/** Every line of the talk as it was heard and taken, folded into the one moment every part is given. */
function momentOf(ask: Ask, hear: Hear, take: Take): Moment {
  const past: HeardTurn[] = [];
  const before: { -readonly [key in keyof Before]: Before[key] } = {};
  let sense: Sense | undefined;
  for (const turn of ask.past) {
    const heard = hear(turn.text);
    if (turn.by === 'me') before.mine = ANYTIME.test(turn.mark?.move ?? '') ? undefined : turn.mark?.move;
    const taken = turn.by === 'me' ? undefined : take(heard, before, sense);
    if (turn.by === 'you') {
      before.yours = taken?.reads[0]?.move;
      sense = taken?.sense;
    }
    past.push({ ...turn, heard, reads: taken?.reads ?? [] });
  }
  const heard = hear(ask.line);
  return { ask, heard, ...take(heard, before, sense), past };
}

export const talkWith =
  (hear: Hear, take: Take, parts: readonly Part[]) =>
  (ask: Ask): Spoken => {
    const moment = momentOf(ask, hear, take);
    const offers = parts.flatMap((part) => {
      try {
        return part(moment);
      } catch (error) {
        // One part that stumbles over a line must not leave the player with no answer from the others.
        console.error('A part of the talk failed:', error);
        return [];
      }
    });
    const { say, mark, sure, note } = choose(offers, moment);
    const kept = keepNotes(moment, note);
    const old = ask.listener.notes;
    const same = kept.length === old.length && kept.every((each, i) => each === old[i]);
    return { say: voice(say, ask.self), mark, ...(!same && { notes: kept }), sure, moment };
  };

export const talk: (ask: Ask) => Spoken = talkWith(hear, take, PARTS);
