// The vessel's four transmat pads, under the bridge's window rafters: any of them opens the briefing for the landing
// site the galaxy table's chart has set, or for the mission of the player's Company, from which the squad goes down.
import { C, type Painter, type Signal } from '../mission/arms/painter.ts';
import type { Screen } from '../mission/scene/screen.ts';
import type { InputEvent } from '../platform/input.ts';
import type { Platform } from '../platform/platform.ts';
import { BRIDGE_Z } from '../platform/vessel.ts';
import type { Call } from './companyCall.ts';
import { type Commander, deckFree, GlassTap, type Plate, stationPrompt } from './deckStation.ts';
import type { ConsoleView } from './galaxyRoute.ts';
import type { MissionRoute } from './missionRoute.ts';
import type { Shell } from './shell.ts';

/** Their places on the deck's mesh (`bake_conquest_bridge.py`), and how near a pad's middle stands on it. */
const pads = [-72, -36, 36, 72].map((degrees) => {
  const bearing = (degrees * Math.PI) / 180;
  return { x: 4.75 * Math.sin(bearing), z: BRIDGE_Z - 4.75 * Math.cos(bearing) };
});
const rim = 0.9;

/** The pad nearest a place on the deck. */
export function nearestPad({ x, z }: { x: number; z: number }) {
  const far = (pad: { x: number; z: number }) => Math.hypot(pad.x - x, pad.z - z);
  return pads.reduce((best, pad) => (far(pad) < far(best) ? pad : best));
}

export function onPad({ x, z, motion }: Pick<Commander, 'x' | 'z' | 'motion'>) {
  if (motion && (motion.kind !== 'ground' || motion.low)) return false;
  const pad = nearestPad({ x, z });
  return Math.hypot(pad.x - x, pad.z - z) <= rim;
}

/** A pad with its beams rising, 24 by 24. */
function symbol({ box }: Painter) {
  box(3, 18, 18, 3, C.teal);
  box(6, 16, 12, 1, C.ice);
  for (const [x, top] of [
    [6, 9],
    [9, 4],
    [12, 1],
    [15, 6],
    [17, 11],
  ] as const)
    box(x, top, 1, 14 - top, top < 5 ? C.ice : C.teal);
}

type Trip = Pick<MissionRoute, 'state' | 'prepare'>;
/** The landing site set, or whatever whoever leads the player's Company chooses: named once they have. */
export type Destination =
  ConsoleView['landing'] | 'company' | (Pick<Call, 'world' | 'site'> & { readonly joins: true });

export class TransmatPads {
  private readonly tap = new GlassTap();
  private readonly platform: Pick<Platform, 'pad' | 'view'>;
  private readonly signal: Signal;
  private readonly landing: () => Destination;
  private readonly trip: Trip;
  private readonly brief: () => void;

  constructor(
    platform: Pick<Platform, 'pad' | 'view'>,
    signal: Signal,
    landing: () => Destination,
    trip: Trip,
    brief: () => void,
  ) {
    [this.platform, this.signal, this.landing, this.trip, this.brief] = [platform, signal, landing, trip, brief];
  }

  private canUse(shell: Shell) {
    return this.trip.state !== 'crossing' && deckFree(shell) && onPad(shell.run!.p);
  }

  /** The events left for the deck. A press on a pad opens the briefing, or asks again for a mission that did not
   *  load. */
  step(shell: Shell, screen: Screen, events: readonly InputEvent[], menuChoice = false): readonly InputEvent[] {
    if (this.landing() && this.trip.state === 'none') void this.trip.prepare();
    if (menuChoice || !this.landing() || !this.canUse(shell)) {
      this.tap.clear();
      return events;
    }
    const { pad, view } = this.platform;
    const { next, open } = this.tap.read(events, view, screen, () => false, shell.locked);
    const key = events.some(
      (event) => event.kind === 'key' && event.down && !event.repeat && event.key.toLowerCase() === 'e',
    );
    const button = !!pad?.standard && !!pad.pressed[0] && !shell.bindings[0];
    if (!key && !button && !open) return next;
    [shell.padMode, shell.touchMode] = [button, open === 'touch'];
    this.tap.clear();
    if (this.trip.state === 'ready') this.brief();
    else if (this.trip.state === 'failed') void this.trip.prepare();
    return [];
  }

  /** What the pads say. The site is named first: a long pair of names is cut at its end. */
  get plate(): Plate {
    const landing = this.landing();
    const { state } = this.trip;
    const [detail, action] = !landing
      ? ['NO DESTINATION', '']
      : state === 'ready'
        ? landing === 'company'
          ? ['YOUR COMPANY', 'OPEN']
          : [`${landing.site}, ${landing.world}`.toUpperCase(), 'joins' in landing ? 'JOIN' : 'OPEN']
        : state === 'failed'
          ? ['MISSION UNAVAILABLE', 'RETRY']
          : ['PREPARING', ''];
    return { label: 'TRANSMAT PAD', detail, action, symbol };
  }

  deckPrompt(ctx: OffscreenCanvasRenderingContext2D, screen: Screen, shell: Shell) {
    if (this.canUse(shell)) stationPrompt(ctx, screen, shell, this.plate, this.signal, this.platform.view);
  }
}
