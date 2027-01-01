// The front a commander's next flight goes to: their own plans, memories and beliefs over the needs of the war.
import { kindsOf } from '../../shared/war/cause.ts';
import type { Front } from '../../shared/war/war.ts';
import { routeInterest } from './commandAmbition.ts';
import { policy, siteWeight } from './commandCampaign.ts';
import { familiarity } from './commandExperience.ts';
import { soughtKind } from './commandGoals.ts';
import { belief } from './commandLearning.ts';
import { foundryOf, slotOf } from './commandNames.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { unionWeight } from './commandSociety.ts';
import { roll } from './commandTemper.ts';

export function posting(
  index: number,
  hour: number,
  fronts: readonly Front[],
  lastSite: string,
  record: RecordOfService,
  squad?: readonly number[],
  rally?: string,
) {
  const person = record.temper!;
  const plan = policy(record, hour);
  const report = belief(record, hour);
  const last = record.campaign?.last;
  const pledge = foundryOf(index);
  const wing = slotOf(index);
  let target: Front | undefined;
  let best = -Infinity;
  for (const [site, front] of fronts.entries()) {
    const { attacker, defender, bar, region } = front;
    if (attacker && attacker !== 'Lattice' && attacker !== pledge && defender !== pledge) continue;
    const urgency = defender === pledge ? bar : 1 - bar;
    const defense = plan.defensive && defender === pledge ? 20 : 0;
    const priority =
      (rally && region.startsWith(rally + '/') ? 48 : 0) +
      defense +
      (front.council ? 14 : 0) +
      (lastSite === region ? 16 : 0) +
      urgency * 28;
    const history = familiarity(person, region) + siteWeight(plan, region);
    const continuity = last && last[2] && hour - last[0] <= 24 && last[1] === region ? 17 : 0;
    const choice =
      priority +
      (soughtKind(record, kindsOf(front)) ? 14 : 0) +
      history +
      routeInterest(record, region, defender === pledge, urgency) +
      unionWeight(record, hour, region, squad) +
      continuity +
      (report && region.startsWith(report.site + '/') ? report.weight : 0) +
      (roll(wing * 31 + Math.floor(hour / 3) * 73 + site * 281) % 75);
    if (choice > best) [best, target] = [choice, front];
  }
  return target;
}
