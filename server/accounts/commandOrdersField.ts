// A watch resolves the squad's route in stages. The room and the watch both score the resulting
// field reports in missionDeeds. No part of the route depends on the titles anybody owns.
import type { PilotResult } from '../../shared/crew/commandPayment.ts';
import type { MissionResult } from '../../shared/crew/missionDeeds.ts';
import { roll } from '../../shared/crew/recruitIdentity.ts';
import { contractOf, landingSeed, missionSeed, operationOrder } from '../../shared/rooms/missionSeed.ts';
import type { Planned } from '../../shared/rooms/rally.ts';
import { hasGround } from '../../shared/war/galaxy.ts';

type Action = Pick<PilotResult, 'team' | 'primary' | 'won'>;
type Tasks = Pick<MissionResult, 'targetKilled' | 'engineers' | 'powered' | 'recorder'>;

function chart({ at, day, won }: Planned) {
  const site = landingSeed(at);
  return { site, seed: missionSeed({ seed: site }, day, won) };
}

function order(plan: Planned) {
  if (plan.kind !== 'open' || !hasGround(plan.at)) return;
  const { site, seed } = chart(plan);
  return operationOrder(seed, site, plan.cause?.field?.after ?? 0);
}

export const hasHunt = (plan: Planned): boolean => order(plan) === 7;

// Only Last Shuttle reserves a casualty even with a single post. Other orders need a
// second surveyed pad that only the terrain simulation can confirm (front/roster.rs).
function escort(seed: number, level: number, ready: number) {
  // Sample the delays to reach the wounded and to clear a route. The actual deadlines
  // are front/action.rs's 115s including 2s to stabilise, then orders.rs's 60s stall.
  const pressure = (stage: string) => (roll(seed, stage) * (1 + level / 10)) / Math.sqrt(ready);
  if (115 * pressure('reach casualty') + 2 > 115) return false;
  if (60 * pressure('escort stalled') >= 60) return false;
  // Stabilising restores 75% of maximum health. Account for incoming fire both on
  // the walk and after arrival, since a dead escort at the pad still fails the job.
  const remaining = 0.75 - pressure('escort fire');
  return remaining > pressure('cover at pad');
}

function expedition(chartSeed: number, seed: number, ready: number): Tasks {
  // Incident::plan. On Cold the panel opens freight, on Split it opens intake alongside
  // the relay. On contracts only action 13 isolates the circuit. Supplies (12) foreclose it.
  const contract = contractOf(chartSeed);
  const circuit = contract === 0 ? Math.floor(Math.max(0, chartSeed - 1) / 9) % 4 : 0;
  const required = circuit === 1 || circuit === 2;
  const visit = (stop: string) => roll(seed, stop) < ready / (ready + 1);
  const isolated = required || visit('isolate before unlock');

  // The completed primary proves power and a copied register (including complete_site).
  // Contracts ending at the recorder already visited it. Playing it is a separate action
  // even then, and is the only way to unlock the case.
  const atBox = [2, 3, 5, 6].includes(contract) || visit('return via recorder');
  return { powered: isolated, recorder: atBox && visit('play recording') };
}

export function fieldTasks(plan: Planned, seed: number, { team, primary, won }: Action): Tasks {
  if (!primary) return {};
  const assignment = order(plan);
  // Hunt's third objective can only finish on a confirmed marked death. A later wipe
  // doesn't undo it. The kill already belongs to one pad in the squad's combat report.
  if (assignment === 7) return { targetKilled: team.some(({ kills }) => kills > 0) };
  const ready = team.filter(({ status }) => status === 'standing').length;
  if (!won || !ready) return {};
  if (assignment === 6) return { engineers: escort(seed, plan.level, ready) };
  if (plan.kind === 'expedition' && hasGround(plan.at)) return expedition(chart(plan).seed, seed, ready);
  return {};
}
