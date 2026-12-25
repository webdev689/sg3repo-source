// The vessel's four transmat pads, under the bridge's window rafters: shut until a mission is locked in at the galaxy
// console, by the player or by whoever leads their Company. A press on any of them then readies the player to go down.
import { C, type Painter, type Signal } from '../mission/arms/painter.ts';
import type { Screen } from '../mission/scene/screen.ts';
import type { InputEvent } from '../platform/input.ts';
import type { Platform } from '../platform/platform.ts';
import { BRIDGE_Z } from '../platform/vessel.ts';
import { type Commander, deckFree, GlassTap, type Plate, stationPrompt } from './deckStation.ts';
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
/** What a press on a pad does now, none while they are shut, and what the plate over it says. */
export interface PadUse {
  readonly act: 'READY' | 'REJOIN' | 'STOP' | '';
  readonly label: string;
  readonly detail: string;
}

export class TransmatPads {
  private readonly tap = new GlassTap();
  private readonly platform: Pick<Platform, 'pad' | 'view'>;
  private readonly signal: Signal;
  private readonly use: () => PadUse;
  private readonly trip: Trip;
  private readonly press: () => void;

  constructor(
    platform: Pick<Platform, 'pad' | 'view'>,
    signal: Signal,
    use: () => PadUse,
    trip: Trip,
    press: () => void,
  ) {
    [this.platform, this.signal, this.use, this.trip, this.press] = [platform, signal, use, trip, press];
  }

  /** Whether the player stands on a pad, with nothing over the deck. */
  stands(shell: Shell) {
    return this.trip.state !== 'crossing' && deckFree(shell) && onPad(shell.run!.p);
  }

  /** The events left for the deck. A press on an open pad readies the player or stops that, or asks again for a mission
   *  that did not load. */
  step(shell: Shell, screen: Screen, events: readonly InputEvent[], menuChoice = false): readonly InputEvent[] {
    const { act } = this.use();
    if (act && this.trip.state === 'none') void this.trip.prepare();
    if (menuChoice || !act || !this.stands(shell)) {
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
    if (this.trip.state === 'ready') this.press();
    else if (this.trip.state === 'failed') void this.trip.prepare();
    return [];
  }

  get plate(): Plate {
    const { act, label, detail } = this.use(),
      { state } = this.trip;
    if (!act || state === 'ready') return { label, detail, action: act, symbol };
    return state === 'failed'
      ? { label, detail: 'MISSION UNAVAILABLE', action: 'RETRY', symbol }
      : { label, detail: 'PREPARING', action: '', symbol };
  }

  deckPrompt(ctx: OffscreenCanvasRenderingContext2D, screen: Screen, shell: Shell) {
    if (this.stands(shell)) stationPrompt(ctx, screen, shell, this.plate, this.signal, this.platform.view);
  }
}
