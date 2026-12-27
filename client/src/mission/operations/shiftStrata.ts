// Three conditions at each workplace. Shared by the survey, architecture, light and view from the glass.
import type { Site } from './expeditionPlan.ts';

export const districts = {
  wreck: ['Cinder coast', 'White shelf', 'Salt marsh'],
  cave: ['Basalt flues', 'Blue ice', 'Root vault'],
  derelict: ['Low orbit', 'Shatter belt', 'Red giant'],
} as const;

export interface Strata {
  district: string;
  variant: number;
  rises: number[];
  descending: boolean;
}

export const lift = 5;
export const landingSpan = 16;

// For each transition, store the centre of the row on the landing side, then the next row.
// Both endpoints sit on the mission's two-metre sampling grid. Doors always live on a landing.
export function strata(seed: number, site: Site, rows: number, south: (i: number) => number, pick: number): Strata {
  const survey = Math.floor(Math.max(0, seed - 1) / 3);
  const variant = (survey + Math.floor(survey / 3)) % 3;
  const rises: number[] = [];
  for (let i = 1; i <= rows; i++) {
    if (!(pick & (1 << (i - 1)))) continue;
    rises.push(south(1 - i) - landingSpan, south(-i) + landingSpan);
  }
  const descending = site === 'cave' || (site === 'wreck' && variant === 2);
  return { district: districts[site][variant]!, variant, rises, descending };
}

export function elevation(plan: Strata, z: number) {
  let floors = 0;
  for (let i = 0; i < plan.rises.length; i += 2) {
    const from = plan.rises[i]!,
      to = plan.rises[i + 1]!;
    if (z >= from) break;
    floors += z <= to ? 1 : (from - z) / (from - to);
  }
  return (plan.descending ? plan.rises.length / 2 - floors : floors) * lift;
}

export const tier = (plan: Strata, z: number) => 1 + Math.round(elevation(plan, z) / lift);
export const floors = (plan: Strata) => 1 + plan.rises.length / 2;
