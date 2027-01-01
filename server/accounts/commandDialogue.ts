import { briefing, validOrder, type MissionFocus, type MissionView } from './commandMission.ts';
import { missionAsk, type MissionAsk } from './commandMissionAsk.ts';
import { challenges, type Connection, type Drill, type Pilot, type Plan } from '../../shared/commanders.ts';
import type { ChatChannel } from '../../shared/chat.ts';
import { FACTION_NAMES } from '../../shared/armory.ts';
import { asksToStay, weighReturn, type Exit } from './commandDeliberation.ts';
import { refer, reflection, startsReflection } from './commandInference.ts';
import { instruction } from './commandInstruction.ts';
import { beginsInstruction } from './commandGrammar.ts';
import { introduce } from './commandHonesty.ts';
import { answerTo, intent } from './commandVoice.ts';
import { ambition, chooseLine, confidence, detail, offer, proposed, reasonFor, recap, settle } from './commandTalk.ts';
import { asksForCrew, cooperation, openCrew } from './commandCooperation.ts';
import { asksForReturn, discussion, flightDetails, returning, startsDiscussion } from './commandConversation.ts';
export { checkIn } from './commandConversation.ts';
export { cooperation } from './commandCooperation.ts';
export { exchange } from './commandExchange.ts';

// No player text, names, locations or personal recollections survive in this short-lived cursor.
// The radio scopes a thread to a single sender, pilot and audience. Re-read the facts every turn.
export interface Thread {
  topic: string;
  depth: number;
  briefing?: MissionFocus;
  // Keep a failed read from quietly turning a confirmed order into a suggestion.
  sawOrder?: true;
  episode?: number;
  seen?: number;
  plan?: Plan;
  invite?: string;
  /** Pilot named as a source or a student. Recheck silence at both write and read. */
  citation?: string;
  /** Pilot IDs named in a private roster reply. */
  roster?: string[];
  question?: string;
  draft?: Partial<Drill>;
  recent?: boolean;
  exit?: Exit;
  subject?: number;
  when?: Drill['when'];
  learn?: Drill;
  /** An idea has a stable number. A hypothetical can specify just part of its situation. */
  finding?: { plan: number; mask: number; value: number };
}

const subjects = [
  [
    'cancel',
    /^(?:can we |let's )?(?:cancel (?:it|the plan|our plan)|call (it|that) off|scratch that|forget our plan)[.!? ]*$/,
  ],
  [
    'recap',
    /\b(what (did we|we) agree|our (deal|plan|agreement|promise)|what was the plan|still on for|what did i promise|did i (keep|break) my word|what did we plan)\b/,
  ],
  [
    'trust',
    /\b(trust me|count on me|respect me|think of me|how (are we|do you feel about me)|are we (good|friends)|mad at me|how do we stand|do you like me)\b/,
  ],
  ['apology', /^(?:i('| a)?m )?sorry[.! ]*$|\b(my fault|my bad|forgive me|i apologize)\b/],
  [
    'goal',
    /\b(your (goal|goals|ambition|plans?|aim)|what (do you want|are you working (on|toward)|are you after|keeps you going)|what's next for you|any plans)\b/,
  ],
  ['crew', /\b(your (crew|squad|team)|how's the crew|who is with you)\b/],
  [
    'foundry',
    /\b(your (faction|foundry|pledge)|which (foundry|faction)|what (faction|foundry)|who do you fight for)\b/,
  ],
  ['reputation', /\b(your reputation|how do people see you|what do they think of you)\b/],
  ['rival', /\b(rivals?|grudge|who do you (avoid|dislike)|who's giving you trouble)\b/],
  ['friend', /\b(wingmate|best friend|your friends|who do you (like|trust|fly with most)|who's your partner)\b/],
  ['rumor', /\b(rumou?rs?|gossip|any news|heard anything|word around|what have you heard)\b/],
  [
    'story',
    /\b(your (last run|story|past|history|memories)|tell me (a|your) story|what happened to you|what have you been up to)\b/,
  ],
  [
    'remember',
    /\b(our (first|last|previous) (drop|mission|run|sortie)|our rescues?|when (i|you|we) (saved|helped|rescued|missed)|that (rescue|last stand|extraction)|did (we|i) (win|lose|save|finish|extract|make it)|have we played|our history|our memories|left you behind|saved you)\b/,
  ],
  [
    'plan',
    /\b(what's the plan|what is the plan|one more run|another run|what difficulty|next (run|mission|drop)|how should we (do|play) this|how about a run)\b/,
  ],
] as const;

const normal = (words: string) => words.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
const difficulty = (words: string) => {
  // “That was hard” and “take it easy” are ordinary player chat. Require a proposal or a bare challenge.
  const mention = /\b(easy|normal|hard|brutal|grim)\b/.exec(words)?.[1];
  if (!mention || /\b(no|never|not|don't|can't|won't)\b/.test(words)) return undefined;
  if (
    !/\b(running|run|go|drop|down for|try|how about|what about|play|on|instead|anyone|anybody|want|up for|let's|lets|difficulty|do|switch to|ready for)\b/.test(
      words,
    ) &&
    !/^(easy|normal|hard|brutal|grim)([?!., ]|$)/.test(words)
  )
    return undefined;
  return challenges.find((level) => level.toLowerCase() === mention);
};

function subject(words: string) {
  const basic = intent(words);
  if (basic === 'identity') return basic;
  if (
    /^(?:(?:hey|hi|hello|yo|so|and)[ ,.!]+)*(?:who (?:are|r) (?:you|u)|who(?:'s| is) (?:this|there)|who am i (?:talking|speaking) (?:to|with)|what(?:'s| is|s) (?:your|ur) (?:name|call ?sign)|introduce yourself)[?! .]*$/.test(
      words,
    )
  )
    return 'name';
  const extra = subjects.find(([, expression]) => expression.test(words))?.[0];
  if (extra) return extra;
  if (basic === 'remember' || basic === 'wait' || basic === 'bye') return basic;
  return difficulty(words) ? 'plan' : basic;
}

export const recognizes = (words: string) => {
  const line = normal(words);
  return (
    !!missionAsk(line) ||
    !!subject(line) ||
    asksForCrew(line) ||
    startsDiscussion(line) ||
    beginsInstruction(line) ||
    startsReflection(line) ||
    asksForReturn(line) ||
    asksToStay(line)
  );
};

const explain =
  /^(and |but |ok[ ,]+)?(why( is that| not| though| so| do you (say|think) that)?|how come|what do you mean|explain|what makes you say that|how so)[?.! ]*$/;
const next =
  /^(and |ok[ ,]+)?(more|tell me more|what else|another( one)?|go on|keep going|anything else|and then|what happened( next)?|like what|which one|then what|how|where|when|again)[?.! ]*$/;
const accept =
  /^(ok(ay)?|y(es|eah|ep|up)|sure|deal|agreed|i agree|sounds good|i('ve)? got you|i promise|count me in|you got it|will do|i can do that|let's do it|fine by me|i'm in|absolutely|i will)( (this time|around|then|please))?[.! ]*$/;
const reject =
  /^(no(pe)?|nah|no thanks|can't|i can't|i won't|pass|i disagree|maybe later|no deal|not today|not this time)[.! ]*$/;
const cancel =
  /^(?:can we |let's )?(cancel( it| the plan| our plan)?|call (it|that) off|scratch that|forget (it|our plan)|never ?mind|i changed my mind)[.!? ]*$/;
const promises: Record<Plan['condition'], RegExp> = {
  medic:
    /\b(i('ll| will| can) bring (a |the )?(medic|one)|i('m| am) a medic|i can play medic|i('ll| will) be (the )?medic)\b/,
  group: /\b(we('ll| will) (stick|stay) together|i('ll| will) stay (with you|close)|nobody (gets )?left behind)\b/,
  route: /\b(i('ll| will| can) (mark|pick) (it|the route|the way|a route|a way out))\b/,
  cover: /\b(i('ll| will| can) cover (you|it|your reload)|i('ve)? got your back)\b/,
  supplies: /\b(i('ll| will| can) bring (extra )?(supplies|some|them))\b/,
};

function negotiated(plan: Plan, line: string) {
  if (cancel.test(line) || reject.test(line)) return 'declined';
  if (/\b(but|maybe|unless|not|no|can't|won't|never|if|don't)\b/.test(line) || line.includes('?')) return undefined;
  // A quoted promise or one qualified with a different difficulty isn't consent to this offer.
  const commitment = line.replace(/^(?:yes|sure|ok|okay)[, ]+/, '').replace(/[.! ]+$/, '');
  if (plan.state === 'asked' && (accept.test(line) || promises[plan.condition].exec(commitment)?.[0] === commitment))
    return 'agreed';
  return undefined;
}

export function converse(
  person: Pilot,
  now: number,
  words: string,
  channel: ChatChannel,
  previous?: Thread,
  connection?: Connection,
  view: MissionView = {},
  ask?: MissionAsk,
): { text: string; thread: Thread } | undefined {
  const line = normal(words);
  const bond = channel === 'company' ? connection : undefined;
  const depth = Math.min(99, (previous?.depth ?? 0) + 1);
  const kind = subject(line);
  const self = kind === 'identity' || kind === 'name';
  if (!self) {
    const lesson = instruction(person, line, previous, !!bond, depth);
    if (lesson) return lesson;
  }
  const focus = previous?.topic === 'mission' ? previous.briefing : undefined;
  const question = self ? undefined : (ask ?? missionAsk(line, !!focus, person.name));
  const agreement = bond?.outcome ? undefined : bond?.promise;
  // An explicit agreement is still handled by the existing negotiation and recall path.
  const recapPlan = (previous?.plan || agreement) && /\b(?:the plan|our plan|next run)\b/.test(line);
  if (question && !recapPlan) {
    const wasOrder = channel === 'company' && previous?.topic === 'mission' && previous.sawOrder === true;
    const details: MissionView =
      channel === 'company'
        ? { ...view, checkingOrder: wasOrder || !!view.checkingOrder, ...(agreement && { promise: agreement }) }
        : view.fronts
          ? { fronts: view.fronts }
          : {};
    const result = briefing(person, question, details, wasOrder && !details.unavailable ? undefined : focus);
    return {
      text: result.text,
      thread: {
        topic: 'mission',
        depth,
        briefing: result.focus,
        ...((validOrder(details.assignment) || (wasOrder && details.unavailable)) && { sawOrder: true }),
        ...(previous?.draft && bond && { draft: previous.draft }),
      },
    };
  }
  const thought = self
    ? undefined
    : (weighReturn(person, line, previous, bond, depth) ??
      flightDetails(line, previous, now, bond, depth) ??
      reflection(person, now, line, previous, bond, depth));
  const reply: { text: string; thread: Thread } | undefined =
    thought ?? respond(person, now, line, channel, depth, kind, previous, bond);
  if (reply && bond && reply.thread.subject === undefined) {
    const index = refer(person, reply.thread.topic, reply.thread.episode);
    if (index !== undefined) reply.thread.subject = index;
  }
  // A detour can keep the unfinished idea. Resuming always requires a new readback.
  if (
    reply &&
    previous?.draft &&
    bond &&
    !reply.thread.plan &&
    !['cancel', 'bye', 'pause', 'roster'].includes(reply.thread.topic)
  )
    reply.thread.draft = previous.draft;
  return reply;
}

function respond(
  person: Pilot,
  now: number,
  line: string,
  channel: ChatChannel,
  depth: number,
  kind: ReturnType<typeof subject>,
  previous?: Thread,
  bond?: Connection,
): { text: string; thread: Thread } | undefined {
  const pick = chooseLine(person, now, depth);
  const say = (
    topic: string,
    text: string,
    extra: Partial<Pick<Thread, 'plan' | 'episode' | 'seen' | 'recent'>> = {},
  ) => ({
    text,
    thread: { topic, depth, ...extra },
  });
  const more = !!previous && (explain.test(line) || next.test(line));
  const closed = bond?.outcome && previous?.plan?.state !== 'asked';
  const plan = closed ? undefined : (previous?.plan ?? bond?.promise);
  const planning = previous?.topic === 'plan' || previous?.topic === 'reason' || previous?.topic === 'recap';
  if (kind === 'identity') return say(kind, answerTo(person, now, kind, channel));
  if (kind === 'name') return say('identity', introduce(person));
  if (previous?.topic === 'mood' || previous?.topic === 'hail') {
    if (/^(?:i'm |im |doing |pretty )?(?:good|fine|great|well|not bad|alright)(?:,? thanks)?[.! ]*$/.test(line)) {
      return say(
        'mood',
        person.trait === 'Quiet'
          ? 'Good to hear.'
          : pick('Good to hear. What are you running?', 'Glad to hear it. You heading out?'),
      );
    }
    if (/^(?:i'm |im |doing |pretty )?(?:tired|worn out|shaken|rough|not great|bad|not good)[.! ]*$/.test(line)) {
      return say('mood', pick('Take your time. No rush to get back out.', 'We can take it slow.'));
    }
  }
  if ((previous?.topic === 'hail' || previous?.topic === 'trust') && /^(?:how|what) about you[?!. ]*$/.test(line))
    return say('mood', answerTo(person, now, 'mood', channel));
  if (plan && (planning || cancel.test(line))) {
    const state = negotiated(plan, line);
    if (state === 'declined' && plan.state === 'asked' && bond?.promise && !bond.outcome && !line.includes('our plan'))
      return say('recap', recap(bond.promise), { plan: bond.promise });
    if (state === 'declined')
      return say('cancel', pick('All right. We’ll leave it there.', 'Off the table. No pressure.'), {
        plan: { ...plan, state },
      });
    if (state === 'agreed') return say('plan', settle(plan, pick), { plan: { ...plan, state } });
    if (plan.state === 'agreed' && accept.test(line)) return say('recap', recap(plan), { plan });
    if (
      plan.state === 'asked' &&
      /^(?:no medic|no supplies|i (can't|cannot) (do that|bring (?:a medic|one|supplies))|any other ideas?)[.?! ]*$/.test(
        line,
      )
    ) {
      const alternative: Plan = { ...plan, condition: plan.condition === 'group' ? 'route' : 'group' };
      return say('plan', offer(person, alternative, pick), { plan: alternative });
    }
    if (more) {
      if (plan.condition === 'group' && bond && bond.resentment >= 15) {
        const split = bond.episodes.find((event) => /missed extraction/i.test(event));
        if (split) return say('reason', split, { plan });
      }
      return say('reason', reasonFor(plan, pick), { plan });
    }
  }
  if (kind === 'recap' || (kind === 'plan' && plan && /\b(the plan|next run)\b/.test(line) && !difficulty(line))) {
    if (closed && bond?.outcome) return say('recap', bond.outcome);
    return plan
      ? say('recap', recap(plan), { plan })
      : say('recap', 'No firm plans. What difficulty did you have in mind?');
  }
  if (kind === 'cancel') return say('cancel', 'Nothing pending between us on this channel.');
  if (kind === 'plan') {
    const offerPlan = proposed(person, difficulty(line) ?? '', bond);
    return say('plan', offer(person, offerPlan, pick), { plan: offerPlan });
  }
  const crew = openCrew(cooperation(line, person));
  if (crew) return say('roster', crew);
  const answer = discussion(person, now, line, previous, bond, depth, more);
  if (answer) return answer;
  const topic = more ? previous.topic : (kind ?? '');
  const mind = person.mind;
  const privateLine = () =>
    pick(
      'Let’s keep that off open radio. Check my card in Social.',
      'I’d rather keep that between us. Find me in Social.',
    );
  switch (topic) {
    case 'remember': {
      if (!bond) return say(topic, privateLine());
      const recent = /\b(last(?! stand)|latest|recent|previous)\b/.test(line);
      const episodes = [...new Set([...bond.episodes, ...(bond.latest ? [bond.latest] : [])])];
      // A request for the latest sortie can jump over more vivid memories. Mark it without
      // skipping the others, and don't infer an event from the player's version of it.
      const seen = previous?.topic === topic ? (previous.seen ?? 0) : 0;
      const seek = /\b(rescue|rescues|saved|save|helped|revived)\b/.test(line)
        ? /saved|helped|back on their feet|carried/i
        : /last stand/.test(line)
          ? /last stand/i
          : /left you behind|missed extraction/.test(line)
            ? /missed extraction|nobody made it/i
            : undefined;
      const episode =
        recent && bond.latest
          ? episodes.indexOf(bond.latest)
          : episodes.findIndex((text, index) => (!seek || seek.test(text)) && !(seen & (1 << index)));
      const memory = episodes[episode];
      if (memory)
        return say(topic, memory, {
          episode,
          seen: seen | (1 << episode),
          ...(memory === bond.latest && { recent: true }),
        });
      if (seek) return say(topic, 'I don’t recall that happening on our runs.', { seen });
      if (!episodes.length)
        return say(
          topic,
          pick('I don’t have a run with you on record.', 'Nothing comes to mind. Want to fly together?'),
        );
      return say(topic, pick('That’s all I can bring to mind.', 'Those are the ones I remember.'), {
        episode: episodes.length,
        seen,
      });
    }
    case 'trust':
      if (!bond) return say(topic, privateLine());
      if (more && bond.episodes[0]) return say('remember', bond.episodes[0], { episode: 0, seen: 1 });
      return say(topic, confidence(bond, pick));
    case 'apology':
      if (bond && bond.resentment >= 15) return say(topic, 'I hear you. Give me a little time.');
      return say(topic, pick('Let’s take it one run at a time.', 'All right. Let’s look ahead.'));
    case 'friend':
      if (mind?.friend && bond)
        return say(topic, more ? 'I like knowing who’s on my wing.' : 'I’d fly with ' + mind.friend + ' any day.');
      return say(topic, 'I fly with ' + person.wing + '. I like a familiar voice.');
    case 'rival':
      if (mind?.rival && bond)
        return say(
          topic,
          more ? 'I get competitive. I’d still watch their back.' : mind.rival + ' keeps me on my toes.',
        );
      return say(topic, 'I keep that sort of thing off the radio.');
    case 'rumor':
      return say(
        topic,
        bond && mind?.rumor && !more
          ? mind.rumor
          : pick('Nothing I can vouch for.', 'Quiet on my end. Anything on the Relay?'),
      );
    case 'story':
      if (bond && mind?.memory && !more) return say(topic, mind.memory);
      return say(topic, detail(person, 'career', pick)!);
    case 'reputation':
      if ((mind?.reputation ?? 50) >= 65) return say(topic, 'I’ve earned a decent name around here.');
      if ((mind?.reputation ?? 50) < 40) return say(topic, 'I’ve got some work to do to win people over.');
      return say(topic, 'Still making a name for myself.');
    case 'goal':
      return say(topic, ambition(person, more));
    case 'crew':
      return say(
        topic,
        more ? ambition(person, false) : 'I fly with ' + person.wing + '. I’m their ' + person.role.toLowerCase() + '.',
      );
    case 'foundry':
      return say(topic, 'I fly for ' + FACTION_NAMES[person.pledge] + '.');
  }
  if (more) {
    if (topic === 'joke') return say(topic, answerTo(person, now + depth * 900000, 'joke', channel));
    const extra = detail(person, previous.topic, pick);
    if (extra) return say(previous.topic, extra);
    return say(previous.topic, pick('What part?', 'Give me a little more to go on.'));
  }
  const basic = intent(line);
  if (!basic) return undefined;
  if (basic === 'hail' && bond?.promise && !bond.outcome)
    return say('recap', 'Hey. Still up for ' + (bond.promise.difficulty || 'a run') + '?', { plan: bond.promise });
  if (basic === 'hail' && bond && !previous) {
    const welcome = returning(now, bond);
    if (welcome) return welcome;
  }
  if (basic === 'hail' && bond && bond.trust >= 65)
    return say(
      'hail',
      pick('Hey, I’d fly with you again. Heading out?', 'Good to hear your voice again.', 'Hey. Good to see you back.'),
    );
  if (previous?.topic === basic) {
    const other = detail(person, basic, pick);
    if (other) return say(basic, other);
  }
  return say(basic, answerTo(person, now, basic, channel));
}
