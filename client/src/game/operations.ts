// The great screen of Operations, before the hangar rail: where the commander opens their own vessel's registry.
import type { Camera } from '../mission/keel/keel.ts';
import type { Signal } from '../mission/arms/painter.ts';
import type { Screen } from '../mission/scene/screen.ts';
import type { InputEvent } from '../platform/input.ts';
import type { Platform } from '../platform/platform.ts';
import { type Commander, deckFree, type Facing, faces, GlassTap, sightLine, stationPrompt } from './deckStation.ts';
import type { Shell } from './shell.ts';

/** The glass on the deck's mesh, a wall at `x` facing the bow's right hand, and where the station stands before it. */
const glass = { x: -7.114, low: 1.092, high: 4.106, fore: 9.686, aft: 15.714 };
const station = { x: -5.515, z: 12.7, reach: 3.7 };

export function atOperations(actor: Commander, facing: Facing = actor) {
  if (Math.hypot(actor.x - station.x, actor.z - station.z) > station.reach) return false;
  // The screen is wider than the station's reach: the nearest of it is faced.
  const z = Math.min(glass.aft, Math.max(glass.fore, actor.z));
  return faces(actor, facing, { x: glass.x, y: actor.y, z });
}

export function hitsScreen(eye: Camera, screen: Screen, x: number, y: number) {
  const sight = sightLine(eye, screen, x, y);
  if (!sight || sight.x >= 0 || eye.x <= glass.x) return false;
  const depth = (glass.x - eye.x) / sight.x;
  const [height, along] = [eye.y + depth * sight.y, eye.z + depth * sight.z];
  return height >= glass.low && height <= glass.high && along >= glass.fore && along <= glass.aft;
}

export class Operations {
  private readonly tap = new GlassTap();
  private camera: Camera | null = null;
  private readonly platform: Pick<Platform, 'pad' | 'view'>;
  private readonly signal: Signal;
  /** Whether the vessel is the player's own: another's keeps the name and paint its commander gave it. */
  private readonly own: () => boolean;

  constructor(platform: Pick<Platform, 'pad' | 'view'>, signal: Signal, own: () => boolean) {
    [this.platform, this.signal, this.own] = [platform, signal, own];
  }

  /** The lens the deck was last drawn from. */
  lens(eye: Camera) {
    this.camera = eye;
  }

  // The rendered look can lead the next fixed step by one input sample.
  private canUse(shell: Shell) {
    const facing = shell.facing();
    return deckFree(shell) && !!shell.run!.profile.intro && this.own() && atOperations(shell.run!.p, facing!);
  }

  /** The events left for the deck, with the registry opened over it where the player asked. */
  step(shell: Shell, screen: Screen, events: readonly InputEvent[], menuChoice = false): readonly InputEvent[] {
    if (menuChoice || !this.canUse(shell)) {
      this.tap.clear();
      return events;
    }
    const { pad, view } = this.platform;
    const hits = (x: number, y: number) => !!this.camera && hitsScreen(this.camera, screen, x, y);
    const { next, open } = this.tap.read(events, view, screen, hits, shell.locked);
    const key = events.some(
      (event) => event.kind === 'key' && event.down && !event.repeat && event.key.toLowerCase() === 'e',
    );
    const button = !!pad?.standard && !!pad.pressed[0] && !shell.bindings[0];
    if (!key && !button && !open) return next;
    [shell.padMode, shell.touchMode] = [button, open === 'touch'];
    this.tap.clear();
    shell.registry.open();
    return [];
  }

  deckPrompt(ctx: OffscreenCanvasRenderingContext2D, screen: Screen, shell: Shell, ship?: OffscreenCanvas) {
    if (!this.canUse(shell)) return;
    const plate = {
      label: 'OPERATIONS',
      detail: 'VESSEL REGISTRY',
      symbol: () => ship && ctx.drawImage(ship, 0, 0),
    };
    stationPrompt(ctx, screen, shell, plate, this.signal, this.platform.view);
  }
}
