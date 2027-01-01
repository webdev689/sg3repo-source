// Private Company only. The cursor identifies a disputed observation, never an account, free text or agreement.
import { describeSteps, encodePlan, matchesPlan, steps } from '../../shared/commandPlan.ts';
import type { Thread } from './commandDialogue.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { mind8 } from './commandCognition.ts';
import { discoveries } from './commandDiscovery.ts';
import { imaginedScene, suggestedStep } from './commandDiscoveryTalkScene.ts';

const uncertainty =
  /\b(?:what (?:are you unsure (?:about|of)|do you need (?:help|advice) with|are you struggling with|are you having trouble with|went against your expectations)|any (?:doubts|questions for me|bad reports|conflicting reports)|which (?:report|advice) was wrong|ask me about tactics|need my advice)\b/;
const mood =
  /^(?:how (?:are you feeling|do you feel right now|are you holding up)|what's (?:on your mind|your mood)|are you (?:nervous|scared|frustrated|angry))[?! .]*$/;
const circle =
  /\b(?:whose (?:advice|reports?) (?:would you|do you) trust|who has been reliable|who keeps getting it wrong|who should i listen to|who would you listen to)\b/;
const reasoning =
  /^(?:and )?(?:why|how come|explain|why is that|what happened|how sure are you|are you sure|what makes you say that|did it work|tell me more)[.!? ]*$/;
const source =
  /^(?:who (?:was it|said that|told you|taught you|reported (?:that|it))|what was the source|whose report|source)[.!? ]*$/;
const compare =
  /^(?:what if|suppose|actually|and if|what about|no,|correction|instead|what else|another option|compare|i meant)\b/;
const move =
  /^(?:try|i'd|i would|you could|maybe|how about|what about|we should)\b.*\b(?:push|flank|regroup|hold|cover|advance|give cover)\b/;
const decline = /^(?:no|not now|later|never mind|forget it|cancel|no thanks|stop)[.! ]*$/;
const agree = /^(?:ok|yes|yeah|sure|all right|go ahead|try it|do it)[.! ]*$/;
const continuation = (line: string) =>
  reasoning.test(line) ||
  source.test(line) ||
  compare.test(line) ||
  move.test(line) ||
  decline.test(line) ||
  agree.test(line);

export function initiativeCue(line: string, prior?: Thread) {
  if (prior?.draft || prior?.invite || prior?.topic === 'instruction') return false;
  return (
    uncertainty.test(line) ||
    mood.test(line) ||
    circle.test(line) ||
    (!!prior && ['reviewRisk', 'reviewMood', 'reviewSource'].includes(prior.topic) && continuation(line))
  );
}

const states: Record<string, string> = {
  confidence: 'I feel ready to lead.',
  fear: 'I want some cover before the next push.',
  pride: 'I’m proud of the work we’ve put in.',
  resentment: 'I’m finding it hard to let go of a bad call.',
  frustration: 'I need a minute to clear my head.',
  gratitude: 'I’m glad I had help out there.',
  attachment: 'I’d like to keep the same wing together.',
  guilt: 'I keep wondering what I could have done differently.',
  curiosity: 'I’d like to test a different approach.',
};
function situation(scene: number) {
  return scene & 4
    ? 'someone down'
    : scene & 32
      ? 'a wounded soldier'
      : scene & 8
        ? 'evac under way'
        : scene & 2
          ? 'the squad split up'
          : scene & 1
            ? 'incoming fire'
            : scene & 16
              ? 'contact up ahead'
              : 'no clear target';
}
export function reviewRisk(
  id: number,
  row: RecordOfService,
  hour: number,
  line: string,
  prior?: Thread,
  visible?: (id: number) => string | undefined,
) {
  const state = mind8.cognitionView(id, row, hour);
  const depth = Math.min(99, (prior?.depth ?? 0) + 1);
  const say = (text: string, topic = 'pause', extra: Partial<Thread> = {}) => ({
    text,
    thread: { topic, depth, ...extra } satisfies Thread,
  });
  const follows = continuation(line);
  if (decline.test(line)) return say('All right. I’ll leave that with you.');
  if (mood.test(line) || (follows && prior?.topic === 'reviewMood')) {
    const [key, value] = Object.entries(state.feelings).sort((a, b) => b[1] - a[1])[0]!;
    const mood = states[key]!;
    if (!row.cognition) return say('Nothing pressing yet. I haven’t had a chance to test this crew.', 'reviewMood');
    if (!reasoning.test(line)) return say(mood, 'reviewMood');
    const bad = state.beliefs.filter((b) => b.trials && b.score <= 0).length;
    return say(
      mood +
        (bad ? ' I have ' + bad + (bad === 1 ? ' recent move' : ' recent moves') + ' with poor results. ' : ' ') +
        (value >= 75 ? 'That feeling is strong right now.' : 'I’m still weighing it up.'),
      'reviewMood',
    );
  }
  if (circle.test(line) || (follows && prior?.topic === 'reviewSource')) {
    const links = state.links.filter((link) => visible?.(link.id) && link.visits > 0);
    const peer =
      prior?.topic === 'reviewSource' && follows
        ? links.find((x) => 'p' + x.id === prior.citation)
        : links.sort((a, b) => a.reliability - b.reliability || a.trust - b.trust).at(line.includes('wrong') ? 0 : -1);
    if (!peer) return say('I don’t have a wingmate I can rate here.');
    const name = visible?.(peer.id);
    const sense =
      peer.reliability > 60
        ? 'I give those reports some weight.'
        : peer.reliability < 40
          ? 'I check those calls twice.'
          : 'I still want another witness.';
    return say(
      name +
        ' and I have ' +
        peer.visits +
        (peer.visits === 1 ? ' shared run. ' : ' shared runs. ') +
        (reasoning.test(line) ? 'My reliability estimate is ' + peer.reliability + ' out of 100.' : sense),
      'reviewSource',
      { citation: 'p' + peer.id },
    );
  }
  const anchor = prior?.topic === 'reviewRisk' && follows ? prior.finding : undefined;
  const target = anchor ? { plan: anchor.plan, scene: prior?.episode } : state.gap;
  const fact = target && state.beliefs.find((item) => item.plan === target.plan && item.scene === target.scene);
  if (!fact)
    return say(
      anchor
        ? 'That evidence aged out. Ask me what I’m unsure about now.'
        : 'I don’t have an unresolved report to go over.',
    );
  const { scene, plan } = fact;
  const turn = (text: string, hypothetical = anchor?.value ?? scene, citation?: number) =>
    say(text, 'reviewRisk', {
      episode: scene,
      finding: { plan, mask: 63, value: hypothetical },
      ...(citation !== undefined && { citation: 'p' + citation }),
    });
  const label = describeSteps(plan);
  if (source.test(line)) {
    const who = fact.source === undefined ? undefined : visible?.(fact.source);
    return who
      ? turn(
          who + ' sent the report. ' + (fact.corrected ? 'My check contradicted it.' : 'That’s one source.'),
          undefined,
          fact.source,
        )
      : turn(
          fact.source !== undefined
            ? 'I’m keeping that source private.'
            : fact.trials
              ? 'That comes from my own trials.'
              : 'I can’t place the source.',
        );
  }
  if (reasoning.test(line)) {
    const own = fact.trials
      ? 'My score for that move is ' +
        fact.score +
        ' across ' +
        fact.trials +
        (fact.trials === 1 ? ' recent trial.' : ' recent trials.')
      : 'I haven’t tested that move myself.';
    const report = fact.opinion !== undefined ? ' The report put it at ' + fact.opinion + '.' : '';
    return turn(
      own +
        report +
        (fact.corrected ? ' I’ve stopped relying on it.' : fact.disputed ? ' Those accounts disagree.' : ''),
    );
  }
  if (agree.test(line))
    return turn('What would you change? Give me a move to compare, or teach me a drill with a trigger.');
  if (compare.test(line) || move.test(line)) {
    if (/\b(?:never|avoid|don’t|don't|do not|unless|without)\b/.test(line)) return turn('What should I try instead?');
    const example = imaginedScene(line);
    if ('conflict' in example) return turn('I heard two different situations. Which one do you mean?');
    if (!example.mask && !move.test(line) && !/another option|what else|compare/.test(line))
      return turn(
        'What changes? Tell me about incoming fire, the squad, a casualty or a target. My health or extraction counts too.',
      );
    const changed = ((anchor?.value ?? scene) & ~example.mask) | example.value;
    const suggestion = move.test(line) ? suggestedStep(line) : undefined;
    const pair = steps(plan);
    const option = encodePlan(63, changed, suggestion ?? pair[0], pair[1]);
    const book = discoveries(id, row, hour)
      .filter((x) => x.active && matchesPlan(x.plan, changed))
      .map((x) => x.plan);
    const candidates = [
      ...new Set([
        option,
        ...book,
        encodePlan(63, changed, 2, 3),
        encodePlan(63, changed, 1, 2),
        encodePlan(63, changed, 3, 2),
      ]),
    ];
    const forecast = mind8.forecast(id, row, hour, changed, candidates);
    const first = forecast.plan ?? option;
    const spare = forecast.alternatives.find((x) => x.plan >>> 12 !== first >>> 12);
    const better = /what else|another option/.test(line) && spare ? spare.plan : first;
    const human =
      suggestion !== undefined
        ? steps(better)[0] === suggestion
          ? 'Your opening looks promising. '
          : 'I’d start differently. '
        : '';
    return turn(
      human +
        'With ' +
        situation(changed) +
        ', I’d ' +
        describeSteps(better) +
        '. That’s a projection. I haven’t changed my orders.',
      changed,
    );
  }
  const lead = fact.disputed
    ? 'I have conflicting reports.'
    : fact.corrected
      ? 'A trial contradicted a report.'
      : !fact.trials
        ? 'I have an untested suggestion.'
        : 'I had trouble with this one.';
  return turn(lead + ' With ' + situation(scene) + ', would you still ' + label + '?');
}

export function openRisk(id: number, row: RecordOfService, hour: number) {
  if (!row?.cognition || !mind8.cognitionView(id, row, hour).gap) return;
  return reviewRisk(id, row, hour, 'any doubts');
}
