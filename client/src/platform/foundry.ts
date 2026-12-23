import type { OpeningService, RecruitFaction } from '../../../shared/crew/recruitRoster.ts';

export interface FoundryMenu {
  readonly kind: 'foundry';
  readonly alias: string;
  readonly vessel: string;
  readonly livery: number;
  readonly survivor?: OpeningService;
  readonly online: boolean;
  readonly returning: boolean;
}

/** Each opening owns its canvas. Detach on tab change, menu close and commander switch. */
export interface FoundryFilm {
  readonly canvas: OffscreenCanvas;
  readonly faction: RecruitFaction;
  readonly variant: number;
  readonly vessel: string;
  readonly livery: number;
  readonly mode: 'weapon' | 'ship';
  readonly paused: boolean;
  readonly id: number;
  readonly session: number;
  readonly sound: boolean;
}
