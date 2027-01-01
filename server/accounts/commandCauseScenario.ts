// A question can compare moves under a changed premise. The four comparisons
// share every draw. These projections never update either the journal or pay.
import { encodePlan, matchesPlan, steps, visibleScene } from '../../shared/commandPlan.ts';
import { imaginedScene } from './commandDiscoveryTalkScene.ts';
import { trialOutcome } from './commandRehearsal.ts';
import { roll, seedOf } from './commandTemper.ts';
import { PILOT_LIMIT } from '../../shared/commanders.ts';

export function scenarioCue(line: string) {
  if (!/^(?:what if|suppose|and if|how about|instead|what about|but what if)\b/.test(line)) return;
  if (/^what about (?:casualties|deaths|survival|losses)[.?! ]*$/.test(line)) return;
  const scene = imaginedScene(line);
  if ('conflict' in scene || scene.mask) return scene;
  return undefined;
}

function outline(scene: number, move: number, draws: number[]) {
  const plan = encodePlan(63, scene, ...steps(move));
  let goals = 0,
    survivors = 0,
    score = 0;
  for (const draw of draws) {
    const result = trialOutcome(scene, plan, draw, 2, 8);
    goals += Number(result.goal);
    survivors += Number(result.alive);
    score += result.score;
  }
  return { goals, survivors, score: score / draws.length };
}

// This comparison uses standard equipment and is independent of the recorded
// range samples. Comparing both treatments again avoids mixing two trial sets.
export function projection(id: number, scene: number, a: number, b: number, toggle: number) {
  if (
    !Number.isInteger(id) ||
    id < 0 ||
    id >= PILOT_LIMIT ||
    !matchesPlan(a, scene) ||
    !matchesPlan(b, scene) ||
    !visibleScene(toggle) ||
    !toggle ||
    (toggle & (toggle - 1)) !== 0
  )
    return;
  const changed = scene ^ toggle;
  // In the mission, being pinned requires a visible threat.
  if ((changed & 1 && !(changed & 16)) || (scene & 1 && !(scene & 16))) return;
  const draws = Array.from({ length: 16 }, (_unused, index) => roll(seedOf(id) + index * 3317));
  const first = outline(scene, a, draws),
    second = outline(scene, b, draws);
  const altFirst = outline(changed, a, draws),
    altSecond = outline(changed, b, draws);
  const interaction = altSecond.score - altFirst.score - (second.score - first.score);
  return { first, second, altFirst, altSecond, interaction, draws: draws.length, changed };
}
const factors = ['incoming fire', 'separation', 'a casualty', 'evac', 'a visible enemy', 'a serious wound'];
export function projectionLine(id: number, scene: number, a: number, b: number, line: string, flag: number) {
  const check = projection(id, scene, a, b, flag);
  if (!check) return 'Incoming fire here needs a visible threat. Change one condition at a time.';
  const { first, second, altFirst, altSecond, interaction, draws, changed } = check;
  const variable = factors[Math.log2(flag)]!;
  if (/why|how do you know|how sure|sure are/.test(line)) {
    const delta = Math.abs(interaction).toFixed(1);
    const note =
      interaction === 0
        ? 'The relative score stayed level.'
        : 'The change favored the ' +
          (interaction > 0 ? 'second' : 'first') +
          ' by ' +
          delta +
          ' more points on average.';
    return (
      'I changed only ' +
      variable +
      '. Both moves faced the same ' +
      draws +
      ' draws each time. ' +
      note +
      ' Standard practice conditions. No field result.'
    );
  }
  const survival = /casualt|death|surviv|losses|die/.test(line) && !scenarioCue(line);
  const key = survival ? 'survivors' : 'goals';
  return (
    'Practice estimate over ' +
    draws +
    ' cases. ' +
    (survival ? 'Survivors' : 'Objectives') +
    ' for the first and second moves were ' +
    first[key] +
    ' and ' +
    second[key] +
    '. ' +
    (changed & flag ? 'With ' : 'Without ') +
    variable +
    ', I get ' +
    altFirst[key] +
    ' and ' +
    altSecond[key] +
    '. Same draws. Orders unchanged.'
  );
}
