// A discussion can outlive the next poll, but its cursor contains only topic codes and positions.
// Public replies never see the human's service record, other pilots' names or a private invitation.
import type { Connection, Pilot } from '../../shared/commanders.ts';
import { knownPeers } from './commandCooperation.ts';
import { debate, issueOf, openQuestion, stance, type Issue } from './commandDeliberation.ts';
import type { Thread } from './commandDialogue.ts';
import { orders } from './commandOrders.ts';
import { HOUR } from './limits.ts';
import { roll } from './commandPopulation.ts';
import { serviceLine } from './commandBanter.ts';
import { ambition, chooseLine, confidence } from './commandTalk.ts';

const questions = [
  [
    'together',
    /\b(?:how (?:would|will|do) you fight (?:with me|with us|on my team)|what (?:would|will) you do (?:for me|if we|with me|on my team)|your orders for our drop|our tactics|how will you help me|what will you do on our drop)\b/,
  ],
  [
    'gap',
    /\b(?:how long (?:has it been|since|ago)|when did we (?:fly|last|meet|deploy)|when (?:did we last fly|was our last)|when (?:we|i) last|miss me|been a while|long time no see)\b/,
  ],
  [
    'where',
    /\b(?:where (?:was our last|did we last|did we fly|did we go last)|site of our last|last deployment together)\b/,
  ],
  [
    'lesson',
    /\b(?:what did (?:we|you) learn|what have (?:we|you) learned|what went wrong|our debrief|lesson from|lessons learned|learn from our|what could we do better)\b/,
  ],
  ['lastCrew', /\b(?:who did i (?:bring|send)|who flew for me|my last (?:soldier|starfarer|recruit|trooper))\b/],
  ['soldier', /\bmy (?:soldier|starfarer|recruit|trooper)\b/],
  [
    'veteran',
    /\b(?:your (?:soldier|starfarer|trooper|oldest|best recruit|veteran)|who (?:fights|serves) for you|most experienced|veterans?|who do you send)\b/,
  ],
  [
    'battle',
    /\b(?:your battles?|tell me about (?:a|the) (?:mission|battle|fight)|battle stor(?:y|ies)|what happened on your|your last (?:fight|battle|drop|deployment)|hardest (?:fight|day|battle)|worst (?:drop|run)|what changed you|what happened out there)\b/,
  ],
  ['mentor', /\b(?:mentor|who (?:taught|trained|coached|advised) you|learned from|learn from|look up to)\b/],
  [
    'pupil',
    /\b(?:protege|protégé|apprentice|trainee|who (?:do you|are you|have you) (?:training|teaching|mentoring|train|teach|trained|taught))\b/,
  ],
  [
    'circle',
    /\b(?:your (?:circle|regulars|peers|contacts|neighbors|wingmates)|who (?:else )?(?:do you know|flies with you|is in your wing|do you run with)|usual crew|who else do you fly with)\b/,
  ],
  [
    'brief',
    /\b(?:your (?:standing|place in the wing|position in the wing)|are you (?:a |the )?(?:leader|in charge)|what is your position|who runs your wing)\b/,
  ],
  [
    'strategy',
    /\b(?:your (?:orders|strategy|campaign|priorities|war|front)|our (?:strategy|front)|how(?:'s| is) the war|what(?:'s| is) (?:the|your) (?:strategy|priority)|what are we fighting for|what does (?:your|the) wing want|what does your wing need)\b/,
  ],
  [
    'trait',
    /\b(?:your (?:personality|temperament|traits?|strengths?|weakness(?:es)?)|what are you like|type of (?:pilot|commander)|how brave|how loyal|what kind of (?:pilot|commander)|what are you afraid of|what scares you)\b/,
  ],
  [
    'skill',
    /\b(?:your (?:experience|training|skills?|speciality|competence)|how (?:good|experienced|capable|skilled) are you|what are you (?:good|best) at|can i count on you|how well do you (?:fight|shoot)|how do you handle pressure)\b/,
  ],
  [
    'respect',
    /\b(?:what have you heard about me|my (?:reputation|standing|record)|what(?:'s| is) my (?:standing|reputation)|do i have your respect|how do (?:i|you) rate me|how did i do)\b/,
  ],
  [
    'history',
    /\b(?:wing history|your wing lately|what happened in your wing|stories about your (?:wing|friends)|how(?:'s| is) your (?:wing|crew)|how are your wingmates)\b/,
  ],
  [
    'ask',
    /^(?:ask me (?:something|a question|anything)|your turn|question for me|what do you want to know|can we talk|let's talk|check in)[.?! ]*$/,
  ],
] as const;

const matchTopic = (line: string) => questions.find(([, words]) => words.test(line))?.[0];
const about =
  /^(?:what (?:about|do you think (?:of|about))|tell me about|do you know|who is|how do you know|what happened (?:to|with)) ([a-z0-9_]+)[.?! ]*$/;
export const startsDiscussion = (line: string) => !!matchTopic(line) || !!issueOf(line) || about.test(line);

const silence = 'Let’s talk about that on your private Company channel.';
const positive =
  /^(?:yes|i agree|sure|yeah|go on|please|i do|let's hear it|yep|go ahead|ok|okay|tell me|of course|yes please)[.! ]*$/;
const negative = /^(?:no|not now|nope|nah|no thanks|later|another time|pass|never mind)[.! ]*$/;
const answer = (topic: string, text: string, depth: number, question = '', episode = 0) => ({
  text,
  thread: { topic, depth, ...(question && { question }), ...(episode && { episode }) },
});

function since(now: number, bond?: Connection) {
  const lastSeen = bond?.lastMission;
  if (lastSeen === undefined || lastSeen > now) return undefined;
  const hours = Math.floor((now - lastSeen) / HOUR);
  if (!hours) return 'Less than an hour';
  if (hours < 24) return hours === 1 ? 'One hour' : hours + ' hours';
  const days = Math.floor(hours / 24);
  return days === 1 ? 'A day' : serviceLine(days + ' days', 'A while');
}

export function returning(now: number, bond?: Connection) {
  const sinceLast = since(now, bond);
  return sinceLast && bond?.lastMission !== undefined && now - bond.lastMission >= 72 * HOUR
    ? answer('gap', sinceLast + ' since we flew together. Want to talk about that run?', 1, 'debrief')
    : undefined;
}

function story(person: Pilot, type: string, index: number, bond?: Connection) {
  const field = person.mind?.field;
  const life = person.mind?.campaign;
  const stories =
    type === 'battle'
      ? [field?.landmark, ...(field?.history ?? [])]
      : type === 'history'
        ? [person.mind?.memory, ...(life?.history ?? [])]
        : type === 'debrief'
          ? [bond?.latest, bond?.lesson, ...(bond?.episodes ?? [])]
          : [bond?.lesson, bond?.latest, ...(bond?.episodes ?? [])];
  return [...new Set(stories.filter(Boolean))][index];
}

function focus(person: Pilot): Issue {
  if (person.mind?.goal === 'Upgrade kit') return 'budget';
  if (person.role === 'Medic' || person.mind?.field?.style === 'Support') return 'rescue';
  if ((person.mind?.campaign?.leadership ?? 0) >= 70) return 'lead';
  return 'tactics';
}

// Social and chat share this opener and the same short-lived cursor. Only a human's next
// words can take it further. Merely reading the question never agrees to a plan.
export function checkIn(person: Pilot, now: number, bond?: Connection): { text: string; thread: Thread } {
  if (bond?.promise && !bond.outcome)
    return {
      text: 'Still thinking about ' + (bond.promise.difficulty || 'our run') + '?',
      thread: { topic: 'recap', depth: 1, plan: bond.promise },
    };
  const back = returning(now, bond);
  if (back) return back;
  if (bond?.resentment && bond.resentment >= 15 && bond.episodes.length)
    return answer('lesson', 'I’m still uneasy. Can we talk through our last run?', 1, 'debrief');
  const options: Issue[] = ['tactics', 'lead', 'rescue', 'budget', focus(person), focus(person)];
  const seed = roll(person.seed + Math.floor(now / 120000));
  if (seed % 4 === 0 && bond) {
    if (bond.lesson || bond.latest)
      return answer('lesson', 'Been thinking about our last drop. Want to compare notes?', 1, 'debrief');
    if (person.mind?.campaign?.mentor) return answer('mentor', 'Want to hear who taught me the ropes?', 1, 'mentor');
    if (person.mind?.field?.landmark)
      return answer('battle', 'Want to hear about a run I still think about?', 1, 'battle');
  }
  const issue = options[seed % options.length]!;
  return answer(issue, openQuestion(person, issue), 1, 'choose');
}

function judge(person: Pilot) {
  const mind = person.mind;
  const field = mind?.field;
  if ((field?.caution ?? 0) >= 75) return 'I check every exit. Sometimes that costs us time.';
  if ((field?.rescue ?? 0) >= 75) return 'I have trouble walking past anyone who’s hurt.';
  if ((mind?.loyalty ?? 0) >= 70) return 'I’d walk a long way back for my crew.';
  if ((mind?.nerve ?? 0) >= 75) return 'I’ll take a risk. Sometimes I should wait.';
  return {
    Quiet: 'I listen first. I’m slow to speak up.',
    Restless: 'I hate waiting. Put me where I can move.',
    Loyal: 'I stick with my crew, even on bad days.',
    Careful: 'I like to know the way back before we go in.',
    Bold: 'I’d rather take the first step than wait for one.',
  }[person.trait];
}

function aboutPeer(person: Pilot, peer: string) {
  const mind = person.mind;
  const campaign = mind?.campaign;
  if (campaign?.mentor === peer) return peer + ' taught me. I still ask for advice.';
  if (campaign?.protege === peer) return 'I’m helping ' + peer + ' learn the ropes.';
  if (mind?.friend === peer) return 'I like flying with ' + peer + '.';
  if (mind?.rival === peer) return peer + ' and I see things differently.';
  return 'I know ' + peer + ' through the wing.';
}

export function discussion(
  person: Pilot,
  now: number,
  line: string,
  previous: Thread | undefined,
  bond: Connection | undefined,
  depth: number,
  more: boolean,
) {
  const direct = matchTopic(line);
  const argument = direct ? undefined : debate(person, line, previous, depth);
  if (argument) return argument;
  const subject = about.exec(line)?.[1];
  const pick = chooseLine(person, now, depth);
  const mind = person.mind;
  const life = mind?.campaign;
  const field = mind?.field;
  const asked = previous?.question;
  if (asked === 'debrief' || asked === 'mentor' || asked === 'battle') {
    if (negative.test(line))
      return answer('pause', pick('Another time, then.', 'All right. We can leave it there.'), depth);
    if (positive.test(line) || more) {
      if (!bond) return answer('pause', silence, depth);
      if (asked === 'mentor' && life?.mentor) return answer('mentor', aboutPeer(person, life.mentor), depth);
      if (asked === 'mentor') return answer('mentor', 'I’d rather keep the name private.', depth);
      const kind = asked === 'battle' ? 'battle' : 'debrief';
      return answer(kind, story(person, kind, 0, bond) ?? 'I can’t place the details right now.', depth);
    }
  }
  const peers = [...new Set([...(life?.neighbors ?? []), ...knownPeers(person)])];
  if (!direct && subject) {
    const index = peers.findIndex((name) => name.toLowerCase() === subject);
    if (index >= 0)
      return answer('peer', bond ? aboutPeer(person, peers[index]!) : silence, depth, '', bond ? index : 0);
  }
  const another =
    previous && /^(?:peer|circle|pupil|mentor|friend)$/.test(previous.topic) && /^who else[.?! ]*$/.test(line);
  const topic = another ? 'circle' : more && previous ? previous.topic : (direct ?? '');
  const index = (another || more) && previous ? (previous.episode ?? 0) + 1 : 0;
  const say = (words: string, question = '') => answer(topic, words, depth, question, index);
  switch (topic) {
    case 'ask':
      return checkIn(person, now, bond);
    case 'together': {
      if (!bond) return say(silence);
      const expected = orders(person, bond);
      if (!expected) return say(stance(person, 'tactics').idea);
      if (more) {
        if (!bond.outcome && bond.promise?.state === 'agreed') return say('I’m keeping our agreement in mind.');
        if (bond.resentment >= 20) {
          if (expected.style === 'Support') return say('I want to be close enough to get someone out myself.');
          if (expected.style === 'Flank') return say('I want eyes on our blind side after that last run.');
          if (expected.style === 'Press') return say('I’ll push, but I’m leaving room to fall back this time.');
          return say('I’m taking fewer chances until things improve between us.');
        }
        if (bond.trust >= 72 && expected.rescue >= 65) return say('I trust you. I’d like to keep you within reach.');
        return say(field?.reason ?? judge(person));
      }
      const choices = {
        Guard: 'I’d watch the way back and stay close.',
        Flank: 'I’d take the side and look for a clear shot.',
        Press: 'I’d move up while the way is clear.',
        Support: 'I’d stay near you and watch for anyone down.',
        Steady: 'I’d match your pace and watch the approach.',
      };
      return say(choices[expected.style]);
    }
    case 'gap': {
      if (!bond) return say(silence);
      const elapsed = since(now, bond);
      if (!elapsed) return say('I can’t put a date on our last run.');
      return say(elapsed + ' since our last run. Want to talk it over?', 'debrief');
    }
    case 'where':
      return say(
        bond
          ? bond.missionSite
            ? 'Our last run was ' + bond.missionSite + '.'
            : 'I don’t have a site for that run.'
          : silence,
      );
    case 'lastCrew':
      if (!bond) return say(silence);
      if (more && bond.latest) return say(bond.latest);
      return say(
        bond.lastSoldier ? bond.lastSoldier + ' was there on our last run.' : 'I can’t place who went on our last run.',
      );
    case 'soldier':
      if (!bond) return say(silence);
      if (more && bond.lesson) return say(bond.lesson);
      return say(
        bond.soldier ? 'I remember ' + bond.soldier + ' from your crew.' : 'I can’t put a name to your soldier.',
      );
    case 'veteran':
      if (!bond) return say('I keep crew names off the open channel.');
      if (more && field?.landmark) return say(field.landmark);
      return say(field?.veteran ? field.veteran + ' has served with me.' : 'I’m still getting to know the crew.');
    case 'lesson':
    case 'debrief':
    case 'history':
    case 'battle':
      if (!bond) return say(silence);
      return say(
        story(person, topic, index, bond) ??
          (index ? 'That’s all that comes to mind.' : 'I can’t recall one clearly yet.'),
      );
    case 'peer':
    case 'circle': {
      if (!bond) return say(silence);
      if (topic === 'peer' && previous && more) {
        const peer = peers[previous.episode ?? 0];
        const memory = peer && life?.history?.find((event) => event.split(/\W+/).includes(peer));
        return say(memory || 'That’s all I can place about them.');
      }
      const peer = peers[index];
      return say(
        peer ? aboutPeer(person, peer) : index ? 'That’s everyone I know well.' : 'I’m still finding my feet here.',
      );
    }
    case 'mentor':
    case 'pupil': {
      if (!bond) return say(silence);
      const partner = topic === 'mentor' ? life?.mentor : life?.protege;
      if (!partner)
        return say(topic === 'mentor' ? 'I don’t have a mentor right now.' : 'Nobody’s training with me right now.');
      if (!more) return say(aboutPeer(person, partner));
      const event = life?.history?.find((text) => text.split(/\W+/).includes(partner));
      return say(event ?? stance(person, 'tactics').reason);
    }
    case 'trait':
      return say(more ? (field?.reason ?? ambition(person, true)) : judge(person));
    case 'strategy':
      return say(
        more
          ? (life?.rationale ?? ambition(person, true))
          : life?.strategy
            ? life.strategy + '. That’s where I’d start.'
            : ambition(person, false),
      );
    case 'brief':
      if (more) return say(stance(person, 'lead').reason);
      return say(
        life?.standing ? life.standing + '. I fly with ' + person.wing + '.' : 'I fly with ' + person.wing + '.',
      );
    case 'skill':
      return say(
        more
          ? (field?.reason ?? judge(person))
          : person.role +
              '. ' +
              serviceLine(person.sorties + ' runs.', 'Check my record.') +
              ' ' +
              stance(person, 'tactics').idea,
      );
    case 'respect':
      if (!bond) return say(silence);
      if (!bond.episodes.length && bond.reference) {
        if (more) return say('That came from someone in my wing. I’ll make up my own mind when we fly.');
        return say(
          bond.reference === 'endorsed'
            ? 'Someone I fly with vouched for you. I’d take a chance on a run.'
            : 'I’ve heard some doubts from my wing. Let’s start with a short run.',
        );
      }
      if (more) return say(bond.lesson ?? bond.episodes[0] ?? confidence(bond, pick));
      if (!bond.episodes.length && !bond.latest) return say('I can only speak for runs we shared.');
      if (bond.respect >= 80) return say('I’d listen to you when it gets rough.');
      if (bond.respect >= 65) return say('I respect how you work under pressure.');
      if (bond.respect < 40) return say('I’d like to see us finish a job cleanly.');
      return say(confidence(bond, pick));
    default:
      return undefined;
  }
}

// A short reply such as “and who?” refers only to a known latest sortie, never an older
// highlight that happens to mention a soldier. Read the verified contact on every turn.
const recentFlight =
  /\b(?:we (?:last|previously) (?:drop|fly|go|meet|fight|deploy|land|play)|last time (?:we|you and i)|our (?:last|previous|latest|most recent) (?:mission|op|operation|expedition|flight|run|sortie|drop|deployment|fight)|we (?:flew|deployed|fought|met) last)\b/;
const whoWent =
  /\b(?:who (?:came|went|was|flew|did|got|joined|deployed)|which (?:recruit|soldier|starfarer)|who did i (?:take|bring)|who (?:else )?(?:was |went )?(?:with (?:me|us)|there)|who came along)\b/;
const there =
  /^(?:no[, ]+|and |but |sorry[, ]+|i (?:mean|meant) )*(?:who|when|where|how long ago|what happened)(?: (?:was it|was that|exactly|there|then|again|did we land|was there|went with me|after that|did i bring|else))?[?!. ]*$/;
export function asksForReturn(line: string) {
  return recentFlight.test(line) && (/\b(?:where|when|how long ago)\b/.test(line) || whoWent.test(line));
}

export function flightDetails(
  line: string,
  previous: Thread | undefined,
  now: number,
  bond: Connection | undefined,
  depth: number,
) {
  const fromLast =
    previous && (previous.recent || ['where', 'lastCrew', 'gap', 'sharedFlight'].includes(previous.topic));
  if (!asksForReturn(line) && !(fromLast && there.test(line))) return;
  if (!bond) return answer('private', silence, depth);
  const wantsName = /\bwho\b/.test(line) || whoWent.test(line);
  const wantsWhen = /\b(?:when|how long ago)\b/.test(line);
  const wantsSite = /\bwhere\b/.test(line);
  const details: string[] = [];
  const elapsed = since(now, bond);
  if (wantsName) details.push(bond.lastSoldier ? bond.lastSoldier + ' flew with us.' : 'I can’t place the name.');
  if (wantsSite) details.push(bond.missionSite ? bond.missionSite + '.' : 'I can’t place the site.');
  if (wantsWhen) details.push(elapsed ? elapsed + ' ago.' : 'I don’t have a date.');
  if (!details.length) details.push(bond.latest ?? 'I don’t have that report.');
  return answer('sharedFlight', serviceLine(details.join(' '), details[0]!), depth);
}
