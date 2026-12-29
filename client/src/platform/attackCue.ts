import type { AttackName } from '../../../shared/attackNames.ts';

export type AttackPhase = 'wind' | 'strike' | 'hit' | 'held';
export interface AttackCue {
  readonly actor: number;
  readonly move: AttackName;
  readonly phase: AttackPhase | 'stop';
  readonly priority: number;
  readonly variation: number;
}
