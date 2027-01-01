// Answers in private Company chat. The cursor carries an immutable rule number and a
// hypothetical scene only. Every reply rechecks the speaker's current field notebook.
import { type Pilot, type Watch } from '../../shared/commanders.ts';
import { describeSteps, validPlan } from '../../shared/commandPlan.ts';
import type { Thread } from './commandDialogue.ts';
import { serviceLine } from './commandBanter.ts';
import { discoveries, manifest, type Discovery } from './commandDiscovery.ts';
import { habitCue, habitReview } from './commandDiscoveryTalkHabits.ts';
import { brief } from './commandLessons.ts';
import type { RecordOfService } from './commandPopulation.ts';
import {
  checkScene,
  conditions,
  imaginedScene,
  lastSituation,
  respondToAdvice,
  riskOf,
  sameQuestion,
  suggestedStep,
  type Scene,
} from './commandDiscoveryTalkScene.ts';

const start =
  /\b(?:discover(?:y|ies|ed)?|figured? out|come up with|came up with|invent(?:ed)?|experiments?|experimenting|hypothes[ie]s|new (?:tactics?|techniques?|maneuvers?|moves?|ideas?|strategies)|maneuvers?|manoeuvres?|doctrine|field notes|your (?:findings|trials|tests|observations|methods|approach to the field)|how (?:do|does) (?:you|your wing) adapt|what (?:are you|have you been) (?:working out|testing|trying out)|what did you (?:test|try out)|what worked best|what have you worked out)\b/;
const tradition =
  /\b(?:(?:wing|crew|squad|unit|military) (?:traditions?|doctrine|culture)|where did your (?:crew|wing) learn|how (?:far|widely) (?:did|has|does) (?:it|that|this|the idea|the move) spread|how many (?:handoffs|times was it passed on)|who else in (?:the|your) wing|did (?:it|that) spread|do your wingmates use)\b/;
const watch =
  /\b(?:(?:learn(?:ed)?|pick(?:ed)? up) (?:anything )?(?:from |by )?(?:watching|observing|players?|humans?)|(?:observed?|notice[ds]?|see|saw|study|watch(?:ed)?) (?:any |other |a )?(?:players?|humans?|me|us) (?:do|use|try|move|fight)|what (?:have you|did you) (?:observe[d]?|notice[d]?)|did you (?:watch|observe) (?:me|us|players)|player observations?|what did you see me do|what did you pick up from me|have you observed)\b/;
const rescue =
  /\bwhy (?:didn't|did not|wouldn't|couldn't) you (?:go back|turn back|go (?:after|for)|save|rescue|revive|help|carry|wait for|pick up) (?:for )?(?:him|her|them|us|me|the (?:crew|soldier|medic))\b/;
const causal =
  /\b(?:you could(?:'ve| have) tried|you should have|why didn't you|what happened|why|your fault|whose fault|make it out|what (?:could|should) we|next time|try harder|didn't even try)\b/;
const ask =
  /\b(?:do you (?:want|need) (?:(?:my|some) )?(?:advice|input|help with that)|want (?:my|some) (?:advice|input)|what (?:would you|do you) (?:ask|need from) me|what do you need help (?:with|testing)|where do you need help)\b/;
const observations = /\b(?:observ(?:e|ed|ation|ations)|watched|watching|copied|players?|humans?|what did you see)\b/;
const why =
  /^(?:(?:and|but|okay|ok|so)[, ]+)?(?:why(?:'s that| though| that| that one| did you (?:choose|pick|decide)(?: that| it| on that)?| do you think (?:that|so))?|how come|explain(?: it| that)?|how so|what made you (?:choose|think|do) that|what makes you (?:say|think) that|what do you mean|how did you figure that out|what's your reasoning|go on|tell me more|more)[?.! ]*$/;
const advice =
  /\b(?:i(?:'d| would| think| suggest| say| recommend)|how about|why not|what about|what if we|we could|let's|you should|rather|instead)\b/;
const compare =
  /\b(?:alternatives?|what else (?:could|would|did)|compare|other option|second choice|other way|instead|another way|why not|or what)\b/;
const correction = /^(?:no[, ]|sorry[, ]|actually|i meant?|i mean|correction|scratch that[, ]|but what if)/;
const suppose =
  /\b(?:what if|even if|how about|what about|what happens if|and if|suppose|say we|imagine|how would it|still work if)\b/;
const replyToAdvice = /^(?:hold|stay put|give cover|cover|regroup|flank|push|suppress|return fire|go wide|move up)/;
const next =
  /^(?:(?:and |the )?next(?: one)?|another one|what else|any others?|one more|the other one|anything else|another idea|next discovery)[?.! ]*$/;
const reject =
  /\b(?:disagree|i doubt (?:that|it)|you(?:'re| are) wrong|bad idea|won't work|didn't work|that failed|don'?t believe (?:it|you|that)|that was luck|got lucky|that(?:'s| is) (?:wrong|a lie)|not convinced|you made that up|i don't buy (?:it|that))\b/;
const students =
  /\b(?:who(?:m)? (?:else )?(?:did|have|do) you (?:show|teach|train|taught|told|tell|pass|share)|(?:did|have) you (?:pass|show|share|taught|teach)|your (?:students|pupils)|who else (?:knows|uses|learned)|who learned it from you)\b/;
const teacher =
  /\b(?:who (?:first )?(?:taught|showed|told|trained|gave|passed|advised|helped)|who did you (?:learn|get)|where .{1,32}(?:learn|pick|come|from|get)|whose idea|source|make it up|came up with it|on your own|yourself|secondhand)\b/;
const trust =
  /\b(?:how (?:sure|confident|certain|likely|much do you trust)|are you (?:sure|certain)|can (?:i|we|you) trust (?:it|this|that)|confidence|uncertain|really|guaranteed?|any doubt|any chance|do you trust (?:it|that))\b/;
const proof =
  /\b(?:proof|evidence|how (?:did|do) you know|what happened|did you actually|where did you (?:try|test)|when did you|did (?:it|that) work|did you (?:see|try|test|use)|any (?:luck|success)|last (?:try|trial|time|test|attempt)|field results?|in (?:the field|combat|battle|practice)|for real|actual combat|how (?:has it gone|often|did (?:it|that) go|many)|record|track record|tested it|does (?:it|that) work|numbers|show me|success rate)\b/;
const setback =
  /\b(?:when (?:did|does|has) (?:that|it) (?:fail|go wrong)|what (?:failed|went wrong|didn't work)|(?:any|your|a|the) (?:setbacks?|failures?|losses)|why (?:did you|have you) (?:stop|give up|abandon|drop|change)|what changed your mind|did it ever fail|has it (?:ever )?failed|would (?:you|that) (?:stop|change)|abandoned)\b/;
const risks =
  /\b(?:could go wrong|what if (?:that|it) fails|risks?|risky|downside|worst case|danger|catch|tradeoffs?|weakness)\b/;
const use =
  /\b(?:would you (?:still )?(?:use|try|do|deploy|run|pick|choose|trust)|will you (?:use|try|do|run|deploy)|would (?:it|that) (?:still )?work|still use|take (?:it|that) (?:in|on)|when (?:do|would|will|can) you|how (?:does|would) (?:that|it) work|how would you use|walk me through|say it again|repeat that|what(?:'s| is) the move|what's next|what next|what do you recommend|next deployment)\b/;
const outside =
  /\b(?:what about (?:our|your)|who (?:are you|do you trust)|roster|on the team|our last (?:mission|run|flight)|your (?:gear|kit|equipment|friends|crew|ship|reputation|role)|lesson|drill|intel|which planet|learn(?:ed)? (?:about|from) (?:me|my crew|us)|our (?:deal|agreement)|trust me)\b/;

export function discoveryCue(raw: string, previous?: Thread) {
  const line = raw.replaceAll('’', "'").replace(/\s+/g, ' ').trim();
  if (rescue.test(line) || (previous?.topic === 'rescueReview' && causal.test(line))) return 'review';
  if (watch.test(line)) return 'observed';
  if (tradition.test(line)) return 'tradition';
  const fresh = start.test(line);
  if (!fresh && habitCue(line, previous)) return 'habit';
  const before = previous?.topic === 'discovery';
  if (ask.test(line)) return 'ask';
  if (!fresh && (!before || outside.test(line))) return;
  if (students.test(line)) return 'student';
  if (teacher.test(line)) return 'teacher';
  if (observations.test(line)) return 'observed';
  if (setback.test(line)) return 'setback';
  if (risks.test(line)) return 'risk';
  if (reject.test(line)) return 'reject';
  if (trust.test(line)) return 'trust';
  if (proof.test(line)) return 'proof';
  if (before && (why.test(line) || (previous?.question === 'scene' && /would (?:that|it) (?:still )?work/.test(line))))
    return 'why';
  if (fresh) return 'start';
  if (next.test(line)) return 'next';
  if (
    (advice.test(line) || correction.test(line) || (previous?.question === 'ask' && replyToAdvice.test(line))) &&
    suggestedStep(line)
  )
    return 'suggest';
  if (
    (suppose.test(line) && !/would that still work/.test(line)) ||
    correction.test(line) ||
    (/^(?:and|also|but|plus)\b/.test(line) && imaginedScene(line).mask)
  )
    return 'scene';
  if (compare.test(line)) return 'compare';
  if (use.test(line)) return 'use';
  return;
}

type Cue = NonNullable<ReturnType<typeof discoveryCue>>;
type Source = (id: number) => string;

function origin(idea: Discovery, source: Source) {
  if (idea.teacher !== undefined)
    return (
      source(idea.teacher) +
      ' passed it on to me. ' +
      (idea.trials ? 'I keep my own results.' : 'I still need to test it myself.')
    );
  if (idea.observed) return 'I’ve watched a player crew try it. I’d want two good trials of my own before teaching it.';
  if (idea.field + idea.practice) return 'I worked that one out with my crew. I have our trial notes.';
  return 'It’s an idea I’m considering. I’ve got no firsthand results yet.';
}
function traditionOf(idea: Discovery, source: Source) {
  const steps = describeSteps(idea.plan);
  if (idea.teacher === undefined) {
    const shared = idea.student === undefined ? 'I can’t call it a wing tradition yet.' : student(idea, source);
    return 'From my notes, ' + steps + '. ' + shared;
  }
  const peer = source(idea.teacher);
  const chain =
    idea.depth === 1
      ? peer + ' showed me directly.'
      : 'It reached me after ' + idea.depth + ' handoffs. ' + peer + ' was the last.';
  return (
    chain +
    (idea.student === undefined
      ? ' I haven’t passed it on. I can’t say how far it spread elsewhere.'
      : ' I passed it along too. I can’t speak for the rest of the wing.')
  );
}
function student(idea: Discovery, source: Source) {
  if (idea.student === undefined) return 'I haven’t passed that idea along.';
  const pupil = source(idea.student);
  return pupil === 'Another pilot'
    ? 'I shared it. I’m keeping their name off the radio.'
    : 'I showed ' + pupil + '. Ask them what they made of it.';
}
function tally(idea: Discovery) {
  const { trials, wins, practice, field, observed } = idea;
  if (!trials) return 'I haven’t tried it myself yet.';
  const results = wins + ' of ' + trials + ' attempts went well.';
  if (practice === trials) return results + ' All in practice.';
  if (field === trials) return results + ' All in the field.';
  if (observed === trials) return results + ' I was watching the whole time.';
  const kinds = [
    field && field + ' in the field',
    practice && practice + ' in practice',
    observed && observed + ' observed',
  ].filter(Boolean);
  return results + ' I logged ' + kinds.slice(0, -1).join(', ') + ' and ' + kinds.at(-1) + '.';
}
function proofOf(idea: Discovery, hour: number) {
  const last = idea.last;
  if (!last) return tally(idea);
  const when =
    hour === last.hour
      ? 'this hour'
      : hour === last.hour + 1
        ? 'an hour ago'
        : serviceLine(hour - last.hour + ' hours ago', 'on the last attempt');
  const where = {
    observed: 'I watched a player crew try it',
    field: 'We tried it in the field',
    practice: 'We rehearsed it',
  }[last.source];
  const result = last.score > 0 ? 'Good result.' : last.score === 0 ? 'No clear gain.' : 'A setback.';
  return where + ' ' + when + '. ' + result + ' ' + tally(idea);
}
function observed(idea: Discovery) {
  if (!idea.observed) return 'I haven’t watched a player try this one.';
  return (
    'I saw what looked like this. ' +
    describeSteps(idea.plan).replace(/^./, (letter) => letter.toUpperCase()) +
    '. I can see the movement. I can’t say who was at the controls or what they intended.'
  );
}
function setbackOf(idea: Discovery) {
  if (!idea.trials) return 'I can’t point to a failure. I haven’t seen it tried yet.';
  if (idea.wins === idea.trials) return 'No setbacks in my recent notes. That could change.';
  if (idea.last && idea.last.score <= 0) {
    const who = { practice: 'In practice', field: 'In the field', observed: 'Watching another crew' }[idea.last.source];
    return (
      who +
      ', ' +
      lastSituation(idea.last.context) +
      '. ' +
      (idea.last.score < 0 ? 'The move went badly.' : 'I saw no gain.') +
      ' I can’t say what caused that.'
    );
  }
  return 'I count ' + (idea.trials - idea.wins) + ' attempts without a clear gain. I can’t pin that on the move alone.';
}
function trustIn(idea: Discovery) {
  if (!idea.trials) return 'I need to see it for myself. Right now I’m relying on a report.';
  const standing = !idea.active
    ? 'I’m holding off.'
    : idea.field === 0
      ? 'I need to test it in the field.'
      : idea.wins < idea.trials
        ? 'I’ve seen mixed results.'
        : 'I’m watching for exceptions.';
  return (
    'I’d put my confidence at ' +
    idea.confidence +
    ' out of 100. That’s how strongly I feel about the move. ' +
    standing
  );
}
function intent(speaker: Pilot, idea: Discovery, ready: number, drill: boolean) {
  const words = describeSteps(idea.plan);
  const lead = {
    Careful: 'I’d try to ',
    Bold: 'I’d ',
    Quiet: 'I’d ',
    Loyal: 'I’d try to ',
    Restless: 'I’d like to ',
  }[speaker.trait];
  const note = !idea.active
    ? 'I’d keep that in practice.'
    : drill
      ? 'Our standing drill comes first.'
      : ready < 0
        ? 'It’s in reserve.'
        : ready > 0
          ? 'It’s a fallback if the earlier move doesn’t fit.'
          : idea.trials === 0
            ? 'I’d be trying a tip.'
            : 'That’s my first pick.';
  return 'If ' + conditions(idea.plan) + ', ' + lead + words + '. ' + note;
}

function follow(idea: Discovery, source: Source, hour: number, prior?: Thread) {
  if (prior?.question === 'teacher')
    return idea.teacher === undefined ? proofOf(idea, hour) : origin(idea, source) + ' ' + tally(idea);
  if (prior?.question === 'student')
    return 'I’ll share a move after it’s held up in my own tests. I don’t know how another crew will do with it.';
  if (prior?.question === 'proof' || prior?.question === 'why')
    return 'That’s all I can verify about those attempts. I can talk through the risks or compare a change.';
  if (prior?.question === 'risk') return 'That’s a risk I see. I can’t tell if it happened. ' + tally(idea);
  const explain = {
    new: 'I need more trials.',
    expired: 'My notes are too old. I want a fresh test.',
    consecutive: 'The last two tries got us nowhere. I’m holding off.',
    serious: 'The last field attempt went badly. I’ve put it aside.',
    insufficient: 'I want two good attempts of my own first.',
    weak: 'I’m not confident enough to use it.',
    active: idea.wins < idea.trials ? 'Mixed results. I’d still give it a chance.' : 'So far it’s promising.',
    provisional: 'I’m willing to try it on a tip from someone I trust.',
  }[idea.reason];
  return explain + ' ' + tally(idea);
}

function lastRun(speaker: Pilot, roster: Watch, previous?: Thread) {
  const recent = roster.contacts.find((row) => row.id === speaker.id && !row.muted && row.bond !== 'blocked')
    ?.connection?.latest;
  if (previous?.topic === 'rescueReview')
    return 'I can’t tell if there was time to turn back. Tell me what to do if someone goes down next time.';
  if (!recent)
    return 'I don’t have a shared report that tells me what happened. What would you want us to do next time?';
  return recent + ' I can’t tell from that whether a rescue was possible.';
}

export function discoveryReply(
  cue: Cue,
  line: string,
  speaker: Pilot,
  roster: Watch,
  index: number,
  self: RecordOfService,
  hour: number,
  lookup: Source,
  previous?: Thread,
) {
  const depth = Math.min(99, (previous?.depth ?? 0) + 1);
  let citation: string | undefined;
  const source = (id: number) => {
    const name = lookup(id);
    if (name !== 'Another pilot') citation = 'p' + id;
    return name;
  };
  if (cue === 'habit') {
    const reply = habitReview(self, hour, line, source, depth, previous);
    if (citation) reply.thread.citation = citation;
    return reply;
  }
  if (cue === 'review')
    return { text: lastRun(speaker, roster, previous), thread: { topic: 'rescueReview', depth } satisfies Thread };
  const book = discoveries(index, self, hour);
  const old = sameQuestion(previous);
  const current = old && validPlan(old.plan) ? book.findIndex((item) => item.plan === old.plan) : -1;
  const byPlayer = book.find((item) => item.observed);
  const idea =
    cue === 'start'
      ? book[0]
      : cue === 'next'
        ? book[current + 1]
        : cue === 'observed' && (watch.test(line) || !old)
          ? byPlayer
          : old
            ? book[current]
            : book[0];
  const say = (text: string, view: Cue = cue, scene: Scene = { mask: 0, value: 0 }) => ({
    text: serviceLine(text, 'I can’t read out the details here. Ask me about the move itself.'),
    thread: {
      topic: 'discovery',
      depth,
      question: view,
      ...(citation && { citation }),
      ...(idea && { finding: { plan: idea.plan, mask: scene.mask, value: scene.value } }),
    } satisfies Thread,
  });
  if (old && current < 0 && cue !== 'start')
    return say('I no longer have that idea in my notes. Ask me what I’m testing now.');
  if (cue === 'suggest') return say(respondToAdvice(idea, book, suggestedStep(line)!));
  if (!idea) {
    if (cue === 'next') return say('That’s all the ideas in my notes.');
    if (cue === 'observed') return say('I haven’t got any player observations to draw on yet.');

    return say('No moves in my notes yet. What opening would you try? Hold, cover, regroup, flank or push?', 'ask');
  }
  const scene = cue === 'scene' ? imaginedScene(line, old) : undefined;
  const drill = !!brief(index, self, hour);
  const assigned = drill ? [] : manifest(index, self, hour);
  switch (cue) {
    case 'scene':
      if (!scene || 'conflict' in scene || !scene.mask)
        return say(
          'Give me one scene at a time. Are we hurt, split up or under fire? Is someone down, an enemy in sight, or extraction close?',
        );
      return say(checkScene(idea, assigned, scene, false, drill), 'scene', scene);
    case 'why':
      if (old?.mask && previous?.question === 'scene')
        return say(checkScene(idea, assigned, old, true, drill), 'scene', old);
      return say(follow(idea, source, hour, previous));
    case 'tradition':
      return say(traditionOf(idea, source));
    case 'teacher':
      return say(origin(idea, source));
    case 'student':
      return say(student(idea, source));
    case 'observed':
      return say(observed(idea));
    case 'proof':
      return say(proofOf(idea, hour));
    case 'setback':
      return say(setbackOf(idea));
    case 'risk':
      return say(riskOf(idea));
    case 'trust':
      return say(trustIn(idea));
    case 'reject':
      return say(
        (idea.active && idea.trials ? 'I’d still give it a chance. ' : 'Fair concern. ') +
          tally(idea) +
          ' What opening would you try instead?',
        'ask',
      );
    case 'ask':
      return say(
        'I’m considering a move. I’d ' +
          describeSteps(idea.plan) +
          '. What would you do first? Hold, cover, regroup, flank or push?',
      );
    case 'compare': {
      if (!idea.alternative || !validPlan(idea.alternative))
        return say('I need another move I can compare under the same conditions.');
      const other = book.find((item) => item.plan === idea.alternative);
      return say(
        'I could ' +
          describeSteps(idea.alternative) +
          '. ' +
          (other?.trials ? tally(other) : 'I haven’t tested that alternative yet.'),
      );
    }
    case 'start':
    case 'next':
    case 'use':
      return say(intent(speaker, idea, assigned.indexOf(idea.plan), drill));
  }
}
