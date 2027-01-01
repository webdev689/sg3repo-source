import { matchesPlan } from '../../shared/commandPlan.ts';
import { mind8 } from './commandCognition.ts';
import { trusts } from './commandDiscovery.ts';
import type { RecordOfService } from './commandPopulation.ts';

// A report points at an experiment. It never settles a match or activates a drill directly.
export function rangeQuestion(id: number, row: RecordOfService, hour: number) {
  if (!row.cognition || (hour + id) % 3 !== 0) return;
  return mind8.cognitionView(id, row, hour).gap;
}
export function testMove(id: number, row: RecordOfService, hour: number, scene: number, candidate: number) {
  const view = mind8.cognitionView(id, row, hour);
  const known = view.beliefs.filter((item) => item.scene === scene && matchesPlan(item.plan, scene));
  // Compare viable alternatives on the third pass without granting extra trials.
  const options = [candidate, ...known.map((item) => item.plan)];
  const advice = mind8.forecast(id, row, hour, scene, options);
  return advice.probe ?? advice.plan ?? candidate;
}
export function compareEvidence(first: number, a: RecordOfService, second: number, b: RecordOfService, hour: number) {
  if (trusts(a, second, hour) && trusts(b, first, hour)) return mind8.cognitionExchange(first, a, second, b, hour);
  return 0;
}
export function ownResult(
  id: number,
  record: RecordOfService,
  hour: number,
  plan: number,
  sample: number,
  score: number,
) {
  if (!(sample & 4096)) return;
  mind8.cognitionTrial(id, record, hour, {
    scene: sample & 63,
    plan,
    score,
    injured: !!(sample & 8192),
    loss: !!(sample & 32768),
  });
}
