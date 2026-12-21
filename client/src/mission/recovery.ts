// The room owns the action clock. Changing camera or helper never advances it on the client.
import {
  LIFT_TICKS,
  LOWER_TICKS,
  RECOVERY_REACH,
  REVIVE_TICKS,
  TICK_HZ,
} from '../../../generated/messages/ts/rules.ts';
import type { Run } from './run.ts';
import { stageOf } from '../platform/introStage.ts';

export type Point = { x: number; z: number };
export type CarryPhase = 'lift' | 'carry' | 'lower';
export type CarryAction = { phase: CarryPhase; age: number };
export type Treatment = { target: Point; age: number; withdrawing?: boolean };
export const takeWeight = 0.76;
export const releaseWeight = 1.17;
export const liftSeconds = LIFT_TICKS / TICK_HZ;
export const lowerSeconds = LOWER_TICKS / TICK_HZ;
export const reviveSeconds = REVIVE_TICKS / TICK_HZ;

export function pairedAction(phase?: string): phase is CarryPhase {
  return phase === 'lift' || phase === 'carry' || phase === 'lower';
}

export function holdToRevive(phase?: string) {
  return phase === 'aid' || phase === 'revive';
}

export function recoveryPrompt(
  phase: 'find' | 'carry' | 'aid',
  name: string,
  player: Point,
  target: Point,
  dropRange: number,
) {
  const distance = Math.hypot(player.x - target.x, player.z - target.z);
  const ready = distance <= (phase === 'carry' ? dropRange : RECOVERY_REACH);
  const action = phase === 'carry' ? `Set ${name} down` : phase === 'find' ? `Carry ${name}` : `Revive ${name}`;
  return { ...target, distance, ready, action };
}

// The wreck supplies its own targets and order of operations. A field mission can
// supply the same action, age and target directly from a teammate's recovery.
export const bay = {
  name: 'Hale',
  fallen: { x: 1.2, z: 427.45 },
  safe: { x: -1.75, z: 430 },
};
type Scene = Pick<Run, 'step' | 'rescue'>;
export function bayCarry({ step, rescue }: Scene): CarryAction | undefined {
  if (stageOf(step).rescue && rescue && pairedAction(rescue.phase)) return { phase: rescue.phase, age: rescue.age };
  return;
}
export function bayTreatment({ step, rescue }: Scene): Treatment | undefined {
  if (!stageOf(step).rescue || !rescue) return;
  if (rescue.phase === 'revive' || rescue.phase === 'loss')
    return { target: bay.safe, age: rescue.age, withdrawing: rescue.phase === 'loss' };
  return;
}
