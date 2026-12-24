// The great screen of Operations, before the hangar rail: where the commander opens their own vessel's registry.
import type { Signal } from '../mission/arms/painter.ts';
import type { Screen } from '../mission/scene/screen.ts';
import type { Platform } from '../platform/platform.ts';
import type { Shell } from './shell.ts';
import { type Wall, WallStation } from './wallStation.ts';

/** To port, facing the bow's right hand. */
export const operationsWall: Wall = {
  ...{ x: -7.114, low: 1.092, high: 4.106, fore: 9.686, aft: 15.714 },
  station: { x: -5.515, z: 12.7, reach: 3.7 },
};

export class Operations extends WallStation {
  /** `own` says whether the vessel is the player's own: another's keeps the name and paint its commander gave it. */
  constructor(platform: Pick<Platform, 'pad' | 'view'>, signal: Signal, own: () => boolean) {
    super(platform, signal, operationsWall, {
      ready: (shell) => !!shell.run!.profile.intro && own(),
      open: (shell) => shell.registry.open(),
    });
  }

  deckPrompt(ctx: OffscreenCanvasRenderingContext2D, screen: Screen, shell: Shell, ship?: OffscreenCanvas) {
    const symbol = () => ship && ctx.drawImage(ship, 0, 0);
    this.invite(ctx, screen, shell, { label: 'OPERATIONS', detail: 'VESSEL REGISTRY', symbol });
  }
}
