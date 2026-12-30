import { C, type Painter, type Signal } from '../mission/arms/painter.ts';
import { RELAY_WALL } from '../mission/keel/relayWall.ts';
import type { Screen } from '../mission/scene/screen.ts';
import type { Platform } from '../platform/platform.ts';
import type { UiMotion } from '../platform/uiMotion.ts';
import type { Body } from './arrivalShots.ts';
import { relayOutfits } from './relayOutfits.ts';
import type { Shell } from './shell.ts';
import { WallStation } from './wallStation.ts';

function beacon({ box }: Painter) {
  for (const x of [3, 18]) {
    box(x, 5, 3, 12, C.ink);
    box(x, 6, 2, 7, C.teal);
  }
  box(6, 16, 12, 2, C.teal);
  box(9, 5, 6, 6, C.gold);
  box(11, 2, 2, 12, C.gold);
  box(7, 7, 10, 2, C.hot);
  box(7, 20, 10, 2, C.ice);
}

/** The visiting player's account and own outfit, even while walking a Company leader's deck. */
export class RelayStation extends WallStation {
  constructor(platform: Pick<Platform, 'pad' | 'view'>, signal: Signal, body: Body) {
    super(platform, signal, RELAY_WALL, {
      ready: (shell) => !!shell.run?.profile.alias,
      open: (shell) =>
        shell.togglePause(undefined, undefined, { outfits: relayOutfits(body, shell.run!.profile.look) }),
    });
  }
  deckPrompt(ctx: OffscreenCanvasRenderingContext2D, screen: Screen, shell: Shell, motion?: UiMotion) {
    this.invite(ctx, screen, shell, { label: 'SOL RELAY', detail: 'TERMINAL', symbol: beacon }, motion);
  }
}
