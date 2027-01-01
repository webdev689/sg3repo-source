import { projectionLine, scenarioCue } from './commandCauseScenario.ts';
// A private Company comparison is read from the pilot's own matched trials.
// Follow-ups carry only the scene and actions, so stale results cannot be quoted as new ones.
import { describeSteps, encodePlan, matchesPlan, moves, steps } from '../../shared/commandPlan.ts';
import { evidence, validCauseBook } from './commandCause.ts';
import type { Thread } from './commandDialogue.ts';
import { manifest } from './commandDiscovery.ts';
import { brief } from './commandLessons.ts';
import type { RecordOfService } from './commandPopulation.ts';

const start =
  /^(?:show me (?:your |the )?(?:paired |range |causal )?(?:trials|tests|comparisons|experiments)|what (?:have you tested|did you (?:compare|test|change on the range))|what (?:actually )?made (?:a|the) difference|which (?:move|tactic) (?:made the difference|worked better)|compare (?:your |the )?(?:maneuvers|moves|trials)|what did you learn on the range)[.?! ]*$/;
const more =
  /^(?:why|why is that|how do you know|how sure are you|are you sure|who told you|what about (?:casualties|deaths|survival|losses|the risks?|the objective)|what changed|what did you change|which part mattered|what if you switched|what would you do|what did it cost|did it help|did anyone die|would you use it|any doubts)[.?! ]*$/;
export function trialsCue(line: string, previous?: Thread) {
  return start.test(line) || (previous?.topic === 'trials' && (more.test(line) || !!scenarioCue(line)));
}
function setting(scene: number) {
  return [
    scene & 1 ? 'under fire' : 'no incoming fire',
    scene & 2 ? 'split up' : 'together',
    scene & 4 ? 'someone down' : 'everyone up',
    scene & 8 ? 'at evac' : 'before evac',
    scene & 16 ? 'enemy in sight' : 'no target',
    scene & 32 ? 'badly hurt' : 'fit',
  ].join(', ');
}
export function trialReply(id: number, record: RecordOfService, hour: number, line: string, previous?: Thread) {
  const follow = previous?.topic === 'trials' && (more.test(line) || !!scenarioCue(line)) ? previous : undefined;
  const book = record.causes;
  const expired = {
    text: follow
      ? 'That comparison is no longer in my recent range notes.'
      : 'I need two moves to test under the same range conditions first.',
    thread: { topic: 'trials', depth: 1 } as Thread,
  };
  if (!validCauseBook(book, id)) return expired;
  const plans = brief(id, record, hour) ? [] : manifest(id, record, hour);
  const cases = book.pairs
    .flatMap(([scene, x, y]) => {
      const a = encodePlan(63, scene, x & 7, x >>> 3),
        b = encodePlan(63, scene, y & 7, y >>> 3);
      if (follow && (a !== follow.subject || b !== follow.episode)) return [];
      const effect = evidence(book, hour, scene, a, b);
      if (!effect.n) return [];
      const plan = plans.find((candidate) => matchesPlan(candidate, scene));
      const current = plan && (plan >>> 12 === x ? 'first' : plan >>> 12 === y ? 'second' : undefined);
      return [{ scene, a, b, effect, current }];
    })
    .sort((a, b) => Number(!!b.current) - Number(!!a.current) || b.effect.n - a.effect.n);
  const choice = cases[0];
  if (!choice) return expired;
  const { a, b, scene, effect, current } = choice;
  const { n, safer, helped, harmed, low, high, delta } = effect;
  const say = (text: string) => ({
    text,
    thread: { topic: 'trials', depth: Math.min(99, 1 + (follow?.depth ?? 0)), subject: a, episode: b } satisfies Thread,
  });
  if (!follow)
    return say(
      'On the range, ' +
        setting(scene) +
        '. First, ' +
        describeSteps(a) +
        '. Second, ' +
        describeSteps(b) +
        '. I ran both on the same ' +
        (n === 1 ? 'draw.' : n + ' draws.'),
    );
  const change = scenarioCue(line);
  if (change) {
    if ('conflict' in change || change.mask & (change.mask - 1))
      return say('Change just one condition so I can tell what mattered.');
    if ((scene & change.mask) === change.value)
      return say('That was already the case on this run. What should I change?');
    const reply = say(projectionLine(id, scene, a, b, line, change.mask));
    return { ...reply, thread: { ...reply.thread, seen: change.mask } };
  }
  if (follow.seen && /why|how do you know|sure|casualt|death|surviv|losses|die/.test(line))
    return say(projectionLine(id, scene, a, b, line, follow.seen));
  if (/casualt|deaths?|survival|losses|risks?|cost|die|objective|help/.test(line))
    return say(
      'Over ' +
        n +
        ' paired runs, switching to the second gained ' +
        helped +
        ' objectives and lost ' +
        harmed +
        '. ' +
        (safer === 0
          ? 'Both kept the same number alive.'
          : Math.abs(safer) + (safer > 0 ? ' more' : ' fewer') + ' survived with the second.') +
        ' That’s practice.',
    );
  if (/use it|would you do/.test(line))
    return say(
      current
        ? 'For those conditions I have the ' + current + ' move in my orders. A direct order takes priority.'
        : 'Neither sequence is on my current orders for that situation.',
    );
  if (/change|part|switched/.test(line)) {
    const left = steps(a),
      right = steps(b);
    const parts = left.flatMap((action, index) =>
      action === right[index] ? [] : [(index ? 'finish' : 'start') + ' with ' + moves[right[index]! - 1]],
    );
    return say(
      'For the second run I ' +
        parts.join(' and ') +
        '. ' +
        (parts.length === 2 ? 'I can only judge that whole sequence.' : 'I left the other step alone.') +
        ' Same threats, skill and shot draws in each pair.',
    );
  }
  const reason =
    delta === 0
      ? 'They tied on average.'
      : 'The ' +
        (delta > 0 ? 'second' : 'first') +
        ' scored ' +
        Math.abs(delta).toFixed(1) +
        ' points higher on average.';
  const note =
    n < 3
      ? 'Too few trials to switch.'
      : low <= 2 && high >= -2
        ? 'The margin is too uncertain or small to switch.'
        : 'I’d still check our losses and field reports.';
  return say('I replayed the same setup both ways. ' + reason + ' ' + note + ' It’s a range estimate.');
}
