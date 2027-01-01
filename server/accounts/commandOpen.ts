import { exerciseMission } from './commandExercise.ts';
import { validFocus, type MissionFocus } from './commandMission.ts';
import { practiceQuery } from './reasoning/speech16Transfer.ts';
import { trim } from './reasoning/schema.ts';
import { relations18 } from './reasoning/relations18.ts';
import { dispatch18 } from './reasoning/dispatch18.ts';
import { contextual18, return18 } from './reasoning/return18.ts';
import { everyday18, uncertainty18 } from './reasoning/everyday18.ts';
import { protectedInput } from './reasoning/privacy12.ts';
import { practice18 } from './reasoning/practice18.ts';
import { meaning18 } from './reasoning/meaning18.ts';
import {
  type Culture,
  validCulture,
  culture17,
  prompt17,
  pass17,
  pending17,
  cultureNotes,
} from './reasoning/culture17.ts';
import { type Speech, validSpeech, speech16, speechNotes } from './reasoning/speech16.ts';
import { type Review, validReview, review15, observe15, reviewNotes } from './reasoning/review15.ts';
import { type Imagination, validImagination, imagine14, imaginationNotes } from './reasoning/imagine14.ts';
import { type Discovery, validDiscovery, discover13, propose } from './reasoning/discover13.ts';
import { validMemory12, type Memory12, facts12, fit12, learn12, offered12, pass12 } from './reasoning/memory12.ts';
import { special12, enrich12, follow12 } from './reasoning/continuity12.ts';
import { validDetails, type Details } from './reasoning/details.ts';
import { natural } from './reasoning/language.ts';
import { compatible, switchTopic, extend, firstMove, fitBook, type Extra } from './reasoning/bridge.ts';
import {
  mechanism,
  discuss,
  validMechanism,
  mechanismPrompt,
  mechanismLine,
  type Mechanism,
} from './commandMechanism.ts';
// Shared between the game, the offline radio and the blind study. This is a private
// language notebook, never a source of flight receipts, orders or online identity.
import { imagineKnown, type Idea } from './commandOpenIdeas.ts';
import { normalize, people, privateData, distress, CARE } from './commandCasualRead.ts';
import { clears, forgetOne, forgets } from './commandForget.ts';
import { formsIn, heardForms, inForm, validForms } from './commandForms.ts';
import { cleanLine } from '../../shared/chat.ts';
import { POPULATION, identity, nameOf } from './commandPopulation.ts';
import { casual, casualAsk, casualTurn, preferCasual, validCasual, type Casual } from './commandCasual.ts';
import {
  concepts,
  conceptAsk,
  conceptForget,
  localTerms,
  conceptShare,
  conceptTurn,
  validConcepts,
  type Concepts,
} from './commandConcept.ts';

export interface Thought {
  text: string;
  kind: string;
  subject?: string;
  answer?: string;
  depth?: number;
  source?: number;
}
export interface Notebook {
  version: 1;
  pilot: number;
  day: number;
  turns: number;
  asked: number;
  domain: 'none' | 'casual' | 'concept' | 'mechanism';
  briefing?: MissionFocus;
  mechanisms?: Mechanism;
  extra11?: Extra;
  memory12?: Memory12;
  discovery?: Discovery;
  culture?: Culture;
  speech?: Speech;
  review?: Review;
  imagination?: Imagination;
  details?: Details;
  words: [string, string][];
  /** How the player writes a name or a thing (commandForms.ts). */
  forms?: string[];
  idea?: Idea;
  facts: Concepts;
  social: Casual;
}
const pilotId = (id: number) => Number.isInteger(id) && id >= 0 && id < POPULATION;
const dayId = (day: number) => Number.isSafeInteger(day) && day >= 0 && day <= 10000000;
export const notebook = (): Notebook => ({
  version: 1,
  pilot: -1,
  day: 0,
  turns: 0,
  asked: -1,
  domain: 'none',
  words: [],
  facts: concepts(),
  social: casual(),
});
const term = /^[a-z][a-z' -]{0,37}$/;
export const newNotes = (book: Notebook) => [
  ...imaginationNotes(book),
  ...cultureNotes(book),
  ...speechNotes(book),
  ...reviewNotes(book),
  ...(book.discovery ? ['Working name · ' + book.discovery[0] + ' · ' + book.discovery[1].join(' + ')] : []),
];
export function validNotebook(value: unknown): value is Notebook {
  // Dated saves cross version boundaries. A nested malformed value must never
  // prevent the caller from rejecting the row and opening a clean notebook.
  try {
    return checkedNotebook(value);
  } catch {
    return false;
  }
}
function checkedNotebook(value: unknown): value is Notebook {
  if (!value || typeof value !== 'object') return false;
  const row = value as Notebook;
  return (
    row.version === 1 &&
    Object.keys(row).every((k) =>
      [
        'version',
        'pilot',
        'day',
        'turns',
        'asked',
        'domain',
        'words',
        'forms',
        'idea',
        'facts',
        'social',
        'briefing',
        'mechanisms',
        'extra11',
        'memory12',
        'discovery',
        'culture',
        'speech',
        'review',
        'imagination',
        'details',
      ].includes(k),
    ) &&
    (row.pilot === -1 || pilotId(row.pilot)) &&
    (row.briefing === undefined || (pilotId(row.pilot) && validFocus(row.briefing))) &&
    dayId(row.day) &&
    (row.asked === -1 || (dayId(row.asked) && row.asked <= row.day)) &&
    dayId(row.turns) &&
    ['none', 'casual', 'concept', 'mechanism'].includes(row.domain) &&
    (row.domain !== 'mechanism' || row.mechanisms !== undefined) &&
    (row.mechanisms === undefined ||
      (validMechanism(row.mechanisms) && row.mechanisms.pilot === row.pilot && row.mechanisms.day <= row.day)) &&
    Array.isArray(row.words) &&
    row.words.length <= 6 &&
    row.words.every(
      (pair) =>
        Array.isArray(pair) && pair.length === 2 && pair.every((part) => typeof part === 'string' && term.test(part)),
    ) &&
    (row.forms === undefined || validForms(row.forms)) &&
    (row.idea === undefined ||
      (Array.isArray(row.idea) &&
        row.idea.length === 2 &&
        row.idea.every((word) => typeof word === 'string' && word.length <= 36))) &&
    validCasual(row.social) &&
    (row.social.owner === -1 || row.social.owner === row.pilot) &&
    row.social.day <= row.day &&
    validConcepts(row.facts) &&
    compatible(row) &&
    (row.imagination === undefined || (pilotId(row.pilot) && validImagination(row.imagination, row.day))) &&
    (row.review === undefined || (pilotId(row.pilot) && validReview(row.review, row.day, row.turns))) &&
    (row.speech === undefined ||
      (pilotId(row.pilot) && validSpeech(row.speech, row.day) && row.speech.turn <= row.turns)) &&
    (row.culture === undefined || (pilotId(row.pilot) && validCulture(row.culture, row.day, row.pilot, row.turns))) &&
    (row.discovery === undefined || (pilotId(row.pilot) && validDiscovery(row.discovery, row.day))) &&
    (row.memory12 === undefined || validMemory12(row.memory12, row.pilot, row.day, row.turns)) &&
    (row.details === undefined || validDetails(row.details, row.day)) &&
    row.facts.facts.every((note) => note[4] <= row.day && !note[5].includes(row.pilot)) &&
    JSON.stringify(row).length <= 16000
  );
}
function validPair(book: Notebook, id: number, day: number) {
  return pilotId(id) && dayId(day) && day >= book.day && (book.pilot === -1 || book.pilot === id);
}
function touch(book: Notebook, id: number, day: number) {
  if (day !== book.day) delete book.briefing;
  if (day - book.day > 2) {
    if (book.review) delete book.review.focus;
    switchTopic(book);
    book.domain = 'none';
    delete book.idea;
    delete book.imagination;
    conceptForget(book.facts);
  }
  book.day = day;
  book.pilot = id;
}
const clarify = (): Thought => ({ text: 'Can you put that another way?', kind: 'unknown' });
const follow =
  /^(?:(?:and|but|so|ok|okay|wait|well|nah)[ ,]+)?(?:why|who|when|how|where|what|really|which one|you sure|for real|seriously|how come|tell me more|go on|what else|then what|what about you|yeah|yes|no|yep|nah|right|exactly|that one|not really)[ .!?]*$/i;
function idiom(book: Notebook, line: string): Thought | undefined {
  // Expressions stay with the pair. Nominal definitions support private proof
  // chains. Direct use expands once for conversation and never issues an order.
  const alias =
    /^(?:when i say|if i say|by) ["']?([a-z][a-z' -]{0,37}?)["']?[, ]+(?:i mean|i just mean|i'm saying) ["']?([a-z][a-z' -]{0,37}?)["']?[.! ]*$/i.exec(
      line,
    );
  if (alias) {
    const key = alias[1]!.trim(),
      value = alias[2]!.trim();
    if (key !== value && key.length > 1 && term.test(key) && term.test(value)) {
      book.words = [[key, value] as [string, string], ...book.words.filter(([word]) => word !== key)].slice(0, 6);
      return {
        text: 'Got it. When you say “' + key + '”, you mean “' + value + '”.',
        kind: 'idiom',
        subject: key,
        answer: value,
      };
    }
  }
  for (const [word, meaning] of book.words) {
    const exact = new RegExp('\\b' + word + '\\b');
    if (exact.test(line) && /^(what (?:did i mean|do i mean|does|is|was)|remember what|do you remember)/.test(line))
      return {
        text: 'You use “' + word + '” to mean “' + meaning + '”.',
        kind: 'answer',
        subject: word,
        answer: meaning,
      };
    if (
      exact.test(line) &&
      /^(?:i(?:'m|m| am| feel| was)|i've been|feeling|i feel like|so|really|very|still|kinda|totally|a little|just|[.?! ]|$)/.test(
        line.replace(word, ''),
      )
    ) {
      const expanded = line.replace(exact, meaning);
      return casualTurn(book.social, book.pilot, book.day, expanded);
    }
  }
  return;
}
function think(book: Notebook, id: number, day: number, line: string, mode: number): Thought {
  if (mode >= 2 && (book.domain === 'mechanism' || mechanismLine(line))) {
    const graph = book.mechanisms ?? mechanism();
    const text = discuss(graph, id, day, line);
    if (text) {
      if (graph.pilot === id) {
        book.mechanisms = graph;
        book.domain = 'mechanism';
        delete book.idea;
        conceptForget(book.facts);
      }
      return { text, kind: 'mechanism' };
    }
  }
  const thought =
    mode >= 2 ? imagineKnown(localTerms(book.facts, book.words, day), book.idea, line, id, book.turns) : undefined;
  delete book.idea;
  if (thought) {
    book.idea = thought.idea;
    book.domain = 'concept';
    return { text: thought.text, kind: thought.kind, subject: thought.subject };
  }
  const words = normalize(line);
  if (
    /^(?:who (?:are you|am i talking to)|what(?:'s| is) your (?:name|callsign|role)|tell me about yourself|are you (?:human|real|an? (?:ai|bot|player|human)))$/.test(
      words,
    )
  ) {
    const pilot = identity(id);
    book.domain = 'none';
    conceptForget(book.facts);
    return {
      kind: 'identity',
      text:
        'I’m ' +
        pilot.name +
        ', an AI commander. ' +
        pilot.pledge +
        ', ' +
        pilot.role.toLowerCase() +
        '. Who’s asking?',
    };
  }
  const personal = idiom(book, line);
  if (personal) {
    conceptForget(book.facts);
    book.domain = 'casual';
    return personal;
  }
  // Resolve a tool introduced in a subordinate clause before routing an
  // imaginative question. A hypothetical possession never becomes a claim.
  const carried =
    /^(?:if|imagine|say|suppose|assuming|pretend) (?:that )?(?:i|we|you|they) (?:had|have|brought|bring|bought|buy|found|find|take|took|picked up|got|were given|carried|carry|owned|used|use) (.+?)(?: along| with (?:me|you|us)| on hand)?[,; ]+ *(?:then )?((?:what|how|can|could|would|is|does|will) .+)$/i.exec(
      line,
    );
  if (carried && /\b(?:it|this|that|one)\b/.test(carried[2]!)) {
    const rewritten = carried[2]!.replace(/\b(?:it|this|that|one)\b/, carried[1]!);
    const reply = conceptTurn(book.facts, id, day, rewritten, mode === 0 ? 1 : mode, book.words);
    if (reply) {
      book.domain = 'concept';
      return reply;
    }
  }
  const continuing = follow.test(line);
  const social =
    /^(?:what's up|how (?:are you|do you feel|you been|is life)|can i tell you|do you have a favou?rite|imagine|suppose|pretend|tell me a story|how's it|you won't believe|what would happen if)\b/.test(
      words,
    );
  const casualFirst = continuing ? book.domain === 'casual' : social || preferCasual(line);
  const implicit =
    /^(?:i (?:need|want) (?:something (?:that|to)|to) |how (?:could|can|do) (?:i|we) |(?:if|imagine|suppose|pretend) .+[,;] (?:what|is|will|can|could|would) )/.test(
      line,
    ) && !!book.facts.facts.length;
  const fact =
    casualFirst && !implicit ? undefined : conceptTurn(book.facts, id, day, line, mode === 0 ? 1 : mode, book.words);
  if (fact && !(implicit && casualFirst && fact.kind === 'unknown' && !fact.subject)) {
    book.domain = 'concept';
    return fact;
  }
  if (book.domain === 'concept') conceptForget(book.facts);
  book.domain = 'casual';
  const reply = casualTurn(book.social, id, day, line);
  const [note, key = '', value = ''] = book.social.facts[0] ?? [];
  if (reply.kind === 'correct') {
    // The same favorite or name may also stand among the dated facts.
    const known = facts12(book).find(
      (fact) => !fact.retired && fact.subject === (note === 'favorite' ? 'favorite ' + key : key),
    );
    if (known) learn12(book, [{ subject: known.subject, relation: known.relation, object: value, correction: true }]);
  }
  return reply;
}

export function converse(state: Notebook, id: number, day: number, line: string, mode = 4, exercise = true): Thought {
  if (!validPair(state, id, day) || typeof line !== 'string' || !Number.isInteger(mode) || mode < 0 || mode > 4)
    return clarify();
  const raw = cleanLine(line);
  if (!raw) return clarify();
  if (distress.test(normalize(raw))) return { text: CARE, kind: 'private' };
  const thought = respond(state, id, day, raw, mode, exercise);
  if (!mode || ['private', 'withheld', 'mission'].includes(thought.kind)) return thought;
  const { forms = [], ...notes } = state;
  const heard = !['private', 'forgot', 'forget', 'retire'].includes(thought.kind) ? raw : '';
  const kept = heardForms(forms, heard, JSON.stringify(notes));
  shape(state, kept);
  const spoken =
    heard && /^(?:translate|translation|speech|interpret)/.test(thought.kind)
      ? heardForms(kept, heard, thought.text.toLowerCase())
      : kept;
  const text = inForm(spoken, thought.text);
  return cleanLine(text) ? { ...thought, text } : thought;
}
/** The forms give way before any note does, at the 16,000 characters the database holds. */
function shape(book: Notebook, forms: string[]) {
  book.forms = forms;
  if (!forms.length || JSON.stringify(book).length > 16000) delete book.forms;
}
function respond(state: Notebook, id: number, day: number, raw: string, mode: number, exercise: boolean): Thought {
  let normal = raw.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').toLowerCase();
  // Resolve a deletion even when its rider ("don't share it") is itself
  // private. The request is never interpreted as a fresh learning example.
  const deletion = normal.split(/(?<=[.!?])\s+|[,;]\s+(?=(?:please )?(?:don't|do not|never|keep)\b)/)[0]!;
  if (
    deletion !== normal &&
    !clears(normal) &&
    forgets(deletion) &&
    /^(?:please )?(?:never|don't|do not|keep|please keep)\b/.test(normal.slice(deletion.length).replace(/^[\s,;]+/, ''))
  )
    normal = deletion;
  // Explicit revocation also applies between the issue of a one-shot
  // permission and the caller's delivery attempt. Never record the line.
  if (
    !clears(normal) &&
    (offered12(state) || pending17(state)) &&
    /\b(?:(?:don't|do not|never|stop) (?:tell|show|repeat|share|sharing|pass|passing|send|sending|relay|teach)|keep (?:it|this|that|[^.!?]{1,42}) (?:private|confidential|between us)|cancel (?:it|that|the message))\b/.test(
      normal,
    )
  ) {
    if (mode !== 0) {
      if (state.memory12) state.memory12.offer = -1;
      if (state.culture) state.culture.offer = -1;
      state.domain = 'none';
    }
    return {
      kind: 'withheld',
      text: 'I’ve canceled the pending handoff. Any earlier deliveries stay with their recipients.',
    };
  }
  if (!clears(normal) && (privateData.test(normal) || protectedInput(normal)))
    return { text: 'Keep personal details off the radio. I can’t share private information.', kind: 'private' };
  const book = mode === 0 ? notebook() : state;
  if (book.culture) book.culture.offer = -1;
  touch(book, id, day);
  if (!clears(normal) && people.test(normal))
    return { text: 'I take people one at a time. What else is on your mind?', kind: 'private' };
  const focus = book.briefing;
  delete book.briefing;
  if (clears(normal)) {
    delete book.idea;
    delete book.forms;
    delete book.mechanisms;
    delete book.extra11;
    delete book.memory12;
    delete book.culture;
    delete book.speech;
    delete book.review;
    delete book.imagination;
    delete book.discovery;
    delete book.details;
    Object.assign(book, notebook(), { pilot: id, day });
    return { kind: 'forgot', text: 'I cleared my notes from our chats.' };
  }
  const dropped = forgetOne(book, normal);
  if (dropped) return dropped;
  const mission = exercise && mode === 4 && exerciseMission(book, normal, focus);
  if (mission) return mission;
  // A labeled delivery is a single operation even with a two-sentence header.
  if (mode === 4) {
    // A polite uncertainty tag is not a hypothetical or a second question.
    if (/^(?:where|who|what|when|which|how|do|did)\b/.test(normal)) {
      normal = normal
        .replace(/,? if you (?:still )?(?:know|remember|recall)(?: (?:it|that))?[?.!]*$/, '?')
        .replace(/^do you (?:still )?(?:know|remember|recall) (where|what|which|who|when) /, '$1 ')
        .replace(/^where (?:i|we) (?:keep|kept|stored|left|put) /, 'where is ')
        .replace(/^what(?:'s| is) the title of /, 'what is the name of ');
    }
    const turns = book.turns;
    book.turns = Math.min(turns + 1, 10000000);
    const reference =
      dispatch18(book, normal) ?? relations18(book, normal) ?? return18(book, normal) ?? contextual18(book, normal);
    if (typeof reference === 'string') normal = reference;
    const practice =
      (typeof reference === 'object' ? reference : undefined) ??
      everyday18(normal, id, turns) ??
      practice18(book, normal);
    const imagined =
      practice || (book.speech && practiceQuery(trim(normal))) ? undefined : imagine14(book, id, day, normal);
    if (imagined) {
      if (JSON.stringify(book).length > 16000) fit12(book);
      return cleanLine(imagined.text) ? imagined : clarify();
    }
    delete book.imagination;
    const shared = practice ?? culture17(book, normal) ?? meaning18(book, normal);
    const spoken =
      shared ??
      speech16(book, id, day, normal, (canonical: string) => {
        const copy = structuredClone(book);
        delete copy.speech;
        return converse(copy, id, day, canonical, 4, exercise);
      });
    const direct = spoken ?? review15(book, normal) ?? discover13(book, normal) ?? special12(book, normal);
    if (direct) {
      switchTopic(book);
      book.domain = 'none';
      delete book.idea;
      conceptForget(book.facts);
      fit12(book);
      fitBook(book);
      return cleanLine(direct.text) ? direct : clarify();
    }
    book.turns = turns;
  }
  // Separate explicit statements from a subsequent question. Short fragments
  // inside one joke or a run of question marks belong to the same utterance.
  const chunks =
    mode === 4 && !/^(?:if |imagine |suppose |what if |tell me a story|pretend |write |make up |let's )/.test(normal)
      ? normal.split(
          /(?<=[.!?]) +(?=(?:(?:the )?[a-z][a-z0-9'-]*(?: [a-z][a-z0-9'-]*){0,3} (?:needs?|requires?|relies|depends|causes?|triggers?|prevents?|blocks?|is|was|has|can)\b|compare |what(?:'s)? |where(?:'s)? |who(?:'s)? |how |why ))/,
        )
      : [normal];
  const parts = chunks.flatMap((chunk) =>
    chunk.split(
      /(?<=[.?!])\s+(?=(?:is |are |can |do |does |what |how |which |who |why |would |could |a |an |it |they |all |every )[^.!?]{3,})/,
    ),
  );
  let result = clarify();
  const turns = parts.length <= 4 ? parts : [normal];
  for (const part of turns) {
    book.turns = Math.min(10000000, book.turns + 1);
    const words = mode === 4 ? natural(book, part) : part;
    const extension = mode === 4 ? extend(book, id, day, words) : undefined;
    if (extension) result = extension;
    else {
      switchTopic(book);
      result = think(book, id, day, words, mode);
    }
    if (mode === 4) {
      result = observe15(book, part, enrich12(book, part, result));
      if (/^forget\b/.test(part)) delete book.discovery;
      fit12(book);
    }
    fitBook(book);
  }
  if (!result.text || !cleanLine(result.text)) return clarify();
  return mode === 4 ? uncertainty18(normal, result) : result;
}

export function initiate(state: Notebook, id: number, day: number, mode = 4): string | undefined {
  const opening = open(state, id, day, mode);
  if (opening) delete state.briefing;
  return opening && inForm(state.forms ?? [], opening);
}
function open(state: Notebook, id: number, day: number, mode: number): string | undefined {
  if (mode !== 4 || !validPair(state, id, day) || state.asked >= day) return;
  if (state.imagination && day - state.imagination.day <= 2) return;
  const pending = follow12(state, day);
  if (pending) return pending;
  if (state.extra11 && state.extra11.active !== 'off') return firstMove(state, id, day);
  if (state.domain === 'casual' && (state.social.last === 'pause' || state.social.last === 'farewell')) return;
  // A failed attempt to start a conversation must leave both clocks and the
  // previous topic intact, even if the caller waited days between polls.
  if (state.domain === 'mechanism' && state.mechanisms) {
    const missing = mechanismPrompt(state.mechanisms, id, day);
    if (missing && cleanLine(missing)) {
      state.day = day;
      state.asked = day;
      fit12(state);
      fitBook(state);
      return missing;
    }
  }
  const insight = prompt17(state, day) ?? propose(state, day);
  if (insight) {
    state.day = state.asked = day;
    fit12(state);
    fitBook(state);
    return insight;
  }
  const social = { ...state.social };
  const personal = state.domain === 'casual' && state.turns > 0 && state.turns % 2 === 1;
  const interests = personal ? casualAsk(social, id, day) : undefined;
  const gap = interests ? undefined : conceptAsk(state.facts, id, day);
  const prompt = interests ?? gap ?? (!personal ? casualAsk(social, id, day) : undefined);
  if (!prompt || !cleanLine(prompt)) return;
  if (!gap) {
    state.social = social;
    conceptForget(state.facts);
  }
  delete state.idea;
  state.day = day;
  state.pilot = id;
  state.asked = day;
  state.domain = gap ? 'concept' : 'casual';
  fit12(state);
  fitBook(state);
  return prompt;
}

export function exchange(from: Notebook, to: Notebook, fromId: number, toId: number, day: number, mode = 4) {
  if (
    (mode !== 3 && mode !== 4) ||
    from === to ||
    fromId === toId ||
    !validNotebook(from) ||
    !validNotebook(to) ||
    from.pilot !== fromId ||
    !validPair(from, fromId, day) ||
    !validPair(to, toId, day)
  )
    return false;
  // An explicit offer cannot fall back to a different class of knowledge,
  // even if an older caller invokes exchange with a reduced mode.
  if (mode !== 4 && (pending17(from) || offered12(from))) return false;
  if (mode === 4 && pending17(from)) {
    if (!pass17(from, to, toId, day)) return false;
  } else if (mode === 4 && offered12(from)) {
    if (!pass12(from, to, toId, day)) return false;
  } else if ((from.memory12?.rows[0]?.[1] === 'message' || from.culture?.sent) && from.domain !== 'concept')
    return false;
  else if (!conceptShare(from.facts, to.facts, fromId, toId, day)) return false;
  touch(to, toId, day);
  fit12(to);
  fitBook(to);
  const { forms = [], ...notes } = to;
  shape(to, formsIn([...forms, ...(from.forms ?? [])], JSON.stringify(notes)));
  return true;
}

export function attributed(thought: Thought, permitted: (id: number) => boolean = () => true) {
  const source = thought.source;
  if (source === undefined || !pilotId(source) || !permitted(source)) return thought.text;
  return thought.text.replace('another commander', nameOf(source));
}
