// Training exports only eight small biases and a rehearsal candidate per scene.
// Records of service, private lessons and raw examples stay out of the table.
import { encodePlan, visibleScene } from '../../shared/commandPlan.ts';
import { preferences, proposals } from './commandAcademyData.ts';

export type Domain = keyof typeof preferences;
export function inclination(domain: Domain, flag: boolean): number {
  return preferences[domain][flag ? 1 : 0];
}

export function suggestion(context: number) {
  if (!visibleScene(context)) return;
  const index = proposals[context];
  if (index === undefined || !Number.isInteger(index) || index < 0 || index >= 25) return;
  return encodePlan(63, context, 1 + Math.floor(index / 5), 1 + (index % 5));
}
