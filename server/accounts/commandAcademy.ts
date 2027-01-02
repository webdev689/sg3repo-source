// Training exports only eight small biases and a rehearsal candidate per scene.
// Records of service, private lessons and raw examples stay out of the table.
import { encodePlan, visibleScene } from '../../shared/commandPlan.ts';
import { preferences, proposals } from './commandAcademyData.ts';
import { priors } from './commandTelemetryData.ts';

export type Domain = keyof typeof preferences;
export function inclination(domain: Domain, flag: boolean, table = priors): number {
  const base = preferences[domain][flag ? 1 : 0];
  const bias = domain === 'market' ? table.market?.[Number(flag)] : domain === 'strategy' && flag ? table.failure : 0;
  return Math.max(-8, Math.min(8, base + (bias ?? 0)));
}

export function suggestion(context: number, table = priors) {
  if (!visibleScene(context)) return;
  const index = table.combat?.[context] ?? proposals[context];
  if (index === undefined || !Number.isInteger(index) || index < 0 || index >= 25) return;
  return encodePlan(63, context, 1 + Math.floor(index / 5), 1 + (index % 5));
}
