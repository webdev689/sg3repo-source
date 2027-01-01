// Only reviewed, quantised preferences cross into the worker. No paths, identifiers,
// raw reports, event counts or examples are available to this module.
import type { MissionKind } from '../../shared/rooms/rally.ts';
import { priors } from './commandTelemetryData.ts';

type Pair = readonly [ordinary: number, flagged: number];
export interface Priors {
  missions?: readonly [Partial<Record<MissionKind, number>>, Partial<Record<MissionKind, number>>];
  combat?: Readonly<Record<number, number>>;
  market?: Pair;
  session?: Pair;
  failure?: number;
}

export function sessionBias(afterLoss: boolean, table = priors) {
  const duration = table.session?.[Number(afterLoss)] ?? 0;
  const retry = afterLoss ? Math.round((table.failure ?? 0) / 6) : 0;
  return Math.max(-1, Math.min(1, duration + retry));
}

export function learnedMission(choices: readonly MissionKind[], seed: number, afterLoss: boolean, table = priors) {
  const weights = table.missions?.[Number(afterLoss)];
  const fallback = choices[seed % choices.length]!;
  if (!weights || choices.length < 2 || !choices.some((kind) => weights[kind])) return fallback;
  const weight = (kind: MissionKind) => 10 + (weights[kind] ?? 0);
  const total = choices.reduce((sum, kind) => sum + weight(kind), 0);
  let ticket = seed % total;
  for (const kind of choices) {
    ticket -= weight(kind);
    if (ticket < 0) return kind;
  }
  return fallback;
}

// The front choice matters even when it offers only one mission kind.
export function missionInterest(choices: readonly MissionKind[], afterLoss: boolean, table = priors) {
  const weights = table.missions?.[Number(afterLoss)];
  if (!weights || !choices.length) return 0;
  return Math.round(choices.reduce((sum, kind) => sum + (weights[kind] ?? 0), 0) / choices.length);
}
