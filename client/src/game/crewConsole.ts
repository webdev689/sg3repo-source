import type { UiMotion } from '../platform/uiMotion.ts';
// The crew console in the vessel's passage: the commander's Starfarers, what each carries and the vessel's stores, on
// the page's own screen. The deck holds still behind it until the player leaves it. Aboard their Company's leader's
// vessel it is the player's own crew and stores still.
import { factions } from '../../../shared/crew/portrait.ts';
import { C, type Painter, type Signal } from '../mission/arms/painter.ts';
import type { Screen } from '../mission/scene/screen.ts';
import type { Choice } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import { vesselName } from '../platform/vesselName.ts';
import type { Shell } from './shell.ts';
import { type Wall, WallStation } from './wallStation.ts';

/** To starboard, the glass `tools/stargrim/vessel-stations.tsv` names Crew display. */
export const consoleWall: Wall = {
  ...{ x: 2.746, low: 1.101, high: 2.493, fore: -1.566, aft: 1.566 },
  station: { x: 2.746, z: 0, reach: 3.392 },
};

/** Three of the crew, shoulder to shoulder. */
function squad({ box, dot }: Painter) {
  for (const [x, y, tone] of [
    [1, 6, '#55798a'],
    [15, 6, '#55798a'],
    [7, 3, C.teal],
  ] as const) {
    box(x + 1, y, 6, 7, C.ink);
    box(x + 2, y + 1, 4, 5, tone);
    box(x + 3, y + 3, 3, 2, C.hot);
    box(x - 1, y + 8, 10, 9, C.ink);
    box(x, y + 9, 8, 8, tone);
    dot(x + 1, y + 11, C.gold);
  }
}

export class CrewConsole extends WallStation {
  /** Whether the player is at the console, on the page's screen. */
  active = false;
  private readonly page: Pick<Platform, 'menus' | 'pad'>;

  constructor(platform: Pick<Platform, 'pad' | 'view' | 'menus'>, signal: Signal) {
    super(platform, signal, consoleWall, {
      // A commander has a crew from their foundry on (`crewOwner`).
      ready: (shell) => !!shell.run!.profile.pledge,
      open: (shell) => this.open(shell),
    });
    this.page = platform;
  }

  private open(shell: Shell) {
    const { profile } = shell.run!;
    shell.release();
    this.active = true;
    this.page.menus({
      kind: 'envoy',
      data: {
        index: factions.indexOf(profile.pledge as (typeof factions)[number]),
        name: vesselName(profile.intro),
        commander: profile.alias,
        lines: [],
        console: {
          ...(profile.haul && { bank: profile.haul.bank }),
          ...(shell.out.watch?.station === 'crew' && { reviewLoadout: true }),
        },
        localCrew: shell.localCrew,
        steady: shell.prefs.steady,
        ...(shell.prefs.largeCaptions && { largeCaptions: true }),
      },
    });
  }

  /** Whether the console still has the player, who may have left it among `choices`. */
  holds(shell: Shell, choices: readonly Choice[]): boolean {
    // The button that leaves it does nothing on the deck.
    shell.bindings = this.page.pad?.pressed ?? [];
    if (choices.some((choice) => choice.kind === 'envoy' && choice.action === 'leave')) {
      this.leave();
      shell.handBack();
    }
    return this.active;
  }

  leave(): void {
    if (this.active) this.page.menus({ kind: 'envoy', data: null });
    this.active = false;
  }

  deckPrompt(ctx: OffscreenCanvasRenderingContext2D, screen: Screen, shell: Shell, motion?: UiMotion) {
    this.invite(ctx, screen, shell, { label: 'CREW', detail: 'YOUR STORES', symbol: squad }, motion);
  }
}
