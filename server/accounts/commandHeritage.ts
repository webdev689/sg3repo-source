// Read only. The cursor holds a public subject key and the next line, never
// a quotation, a contact, a copied report or a precomputed view of a pilot.
import type { Pilot } from '../../shared/commanders.ts';
import { ambition } from './commandAmbition.ts';
import { normalize, people, privateData } from './commandCasualRead.ts';
import type { Thread } from './commandDialogue.ts';
import { clears, forgets } from './commandForget.ts';
import { regularFlight, trends } from './commandTrends.ts';
import { wordOfMouth } from './commandPeers.ts';
import { pursuit } from './commandGoals.ts';
import lessons from './commandHeritage.json' with { type: 'json' };
import { studyHeritage } from './commandHeritageModel.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { society } from './commandSociety.ts';
import { ambition as currentGoal } from './commandTalk.ts';
import { discreet, protectedInput } from './reasoning/privacy12.ts';

const school = studyHeritage(lessons);
const more =
  /^(?:and )?(?:more|tell me more|what else|then what|what happened next|go on|anything else|what about that|how so|why|how come|what do you mean|what does that mean|give me an example)$/;
const view =
  /^(?:and )?(?:what about you|what do you think(?: about (?:it|that))?|what's your take|your thoughts|how do you see it|do you agree)$/;
const why = /^(?:why|how come|how so|what makes you say that|what do you mean|what does that mean)$/;
const source =
  /^(?:who told you|where did you hear that|how do you know|did you see it|were you there|what's your source)$/;
const progress =
  /^(?:how close|how far|how close are you|how far along are you|how's it going|any progress|how is that going)$/;

const belongs = new Set(
  "a an any are do have in is of part union what what's which who who's with you your".split(' '),
);

/** What a line asks of a pilot's own past. `union` is the pilot's Union, empty for none. */
export function heritageQuestion(prompt: string, previous?: Thread, union?: string) {
  if (
    previous?.draft ||
    previous?.invite ||
    previous?.plan?.state === 'asked' ||
    clears(prompt) ||
    forgets(prompt) ||
    discreet(prompt) ||
    protectedInput(prompt) ||
    privateData.test(prompt) ||
    people.test(prompt)
  )
    return;
  const line = normalize(prompt);
  const prior = previous?.topic === 'heritage' ? previous.question : undefined;
  const pursuing = prior === 'ambition' || prior === 'routine' || prior === 'progress';
  if (prior && school.subjects.has(prior)) {
    if ((prior === 'title' || prior === 'cosmetic') && progress.test(line))
      return { name: prior, mode: 'start', page: 0 };
    if (pursuing && progress.test(line)) return { name: 'progress', mode: 'start', page: 0 };
    if (source.test(line)) return { name: prior, mode: 'source', page: previous?.episode ?? 0 };
    if (more.test(line) || view.test(line) || why.test(line)) {
      const mode = view.test(line) ? 'view' : why.test(line) ? 'why' : 'more';
      return { name: prior, mode, page: previous?.episode ?? 0 };
    }
  }
  const name = school.classify(prompt);
  // Which Union a pilot is in, or that they have none, is ordinary talk.
  if (!name || line.split(' ').every((word) => belongs.has(word)) || (union === '' && /\bunion\b/.test(line))) return;
  const mode = /\bmotto\b/.test(line)
    ? 'motto'
    : /\b(?:think|feel|like about|why did you pledge)\b/.test(line)
      ? 'view'
      : 'start';
  return { name, mode, page: 0 };
}

export function heritageReply(
  cue: NonNullable<ReturnType<typeof heritageQuestion>>,
  pilot: Pilot,
  record: RecordOfService,
  hour: number,
) {
  const { mode, page } = cue;
  const name = cue.name === 'pledge' ? pilot.pledge.toLowerCase() : cue.name;
  const entry = school.subjects.get(name);
  const say = (text: string, next = page, question = name) => ({
    text,
    thread: { topic: 'heritage', depth: 1, question, episode: next } satisfies Thread,
  });
  const end = () => say('That’s as much as I can tell you about it.');
  if (!entry) return end();
  if (entry.answers) {
    if (mode === 'source') return say('That’s the history I learned. I wasn’t there.');
    const reaction = entry.views?.[pilot.pledge];
    if ((mode === 'view' || mode === 'why') && reaction) return say(reaction);
    const index = mode === 'motto' && cue.name === 'pledge' ? 1 : page;
    const fact = entry.answers[index];
    if (fact) return say(fact, index + 1);
    if (reaction && index === entry.answers.length) return say(reaction, index + 1);
    return end();
  }

  if (name === 'title' || name === 'cosmetic') {
    if (mode === 'source')
      return say(name === 'title' ? 'I checked my service record.' : 'I checked my list at the Atelier.');
    if (mode === 'more') {
      if (page > 0) return end();
      const other = name === 'title' ? 'cosmetic' : 'title';
      return say(pursuit(record, other), 1, other);
    }
    return say(pursuit(record, name));
  }
  const plan = ambition(record, hour);
  const group = society(record, hour);
  const fresh = mode === 'start' || mode === 'motto';
  switch (name) {
    case 'ambition':
    case 'routine':
    case 'progress': {
      if (mode === 'source') return say('I’m going by my own plans and service record.');
      if (mode === 'why') return say(plan?.reason ?? currentGoal(pilot, true), Math.max(1, page));
      if (fresh) {
        if (name === 'ambition') return say(plan?.goal ?? currentGoal(pilot, false));
        if (name === 'routine') return say(plan?.routine ?? 'I haven’t settled into a routine yet.');
        return say(plan?.progress ?? 'I haven’t started tracking that yet.');
      }
      const details = [
        plan?.reason,
        name === 'progress' ? plan?.goal : plan?.progress,
        name === 'routine' ? plan?.goal : plan?.routine,
      ];
      return details[page] ? say(details[page], page + 1) : end();
    }
    case 'trends':
    case 'reputation': {
      const trend = name === 'trends';
      const notes = trend ? trends(record, hour, pilot.pledge) : wordOfMouth(record, hour);
      if (!notes.length)
        return say(trend ? 'I haven’t seen anything catch on lately.' : 'I don’t know those crews well enough yet.');
      if (mode === 'source')
        return say(
          trend
            ? 'I’m going by the crews I’ve flown with and the ones I’ve talked to.'
            : 'I take what I hear with a grain of salt. Working together tells me more.',
        );
      return notes[page] ? say(notes[page], page + 1) : end();
    }
    case 'usual': {
      const group = regularFlight(record, hour);
      if (!group) return say('The crew changes too often to have a usual spot.');
      if (mode === 'source') return say('We’ve had a few good runs together.');
      if (page) return end();
      const place =
        group.place < 2
          ? 'in the square'
          : group.place < 6
            ? 'on one of the district streets'
            : group.place < 8
              ? 'in the galleries'
              : 'at the lookout';
      const world = group.site[0]!.toUpperCase() + group.site.slice(1);
      return say('We meet ' + place + ' in Sol Court. Give us a choice and we’ll head for ' + world + '.', 1);
    }
    case 'tradition':
    case 'expression': {
      if (mode === 'source') return say('I’m going by the way our people do things.');
      if (page > 0) return end();
      const expression = fresh ? name === 'expression' : name === 'tradition' && mode !== 'view';
      const answer = expression
        ? (group?.expression ?? 'We haven’t settled on a saying yet.')
        : (group?.tradition ?? 'We’re still finding our feet.');
      return say(answer, fresh ? 0 : 1);
    }
    case 'memory':
    case 'opinion': {
      if (!group?.history) return say('I haven’t got a report I can point to yet.');
      if (mode === 'source') return say(group.history);
      if (mode === 'view') return say(group.opinion);
      if (page > 0) return end();
      const history = fresh ? name === 'memory' : name === 'opinion';
      return say(history ? group.history : group.opinion, fresh ? 0 : 1);
    }
    default:
      return end();
  }
}
