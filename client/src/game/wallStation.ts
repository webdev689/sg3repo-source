import type { UiMotion } from '../platform/uiMotion.ts';
// A station whose glass hangs on a wall of the vessel's deck: the great screen of Operations and the crew console.
import type { Signal } from '../mission/arms/painter.ts';
import type { Camera } from '../mission/keel/keel.ts';
import type { Screen } from '../mission/scene/screen.ts';
import type { InputEvent } from '../platform/input.ts';
import type { Platform } from '../platform/platform.ts';
import {
  type Commander,
  deckFree,
  type Facing,
  faces,
  GlassTap,
  type Plate,
  sightLine,
  stationPrompt,
} from './deckStation.ts';
import type { Shell } from './shell.ts';

/** The glass on the deck's mesh, a wall at `x` facing the ship's middle, and where its station stands before it. */
export interface Wall {
  readonly x: number;
  readonly low: number;
  readonly high: number;
  readonly fore: number;
  readonly aft: number;
  readonly station: { readonly x: number; readonly z: number; readonly reach: number };
}

export function atWall(wall: Wall, actor: Commander, facing: Facing = actor) {
  const { x, fore, aft, station } = wall;
  if (Math.hypot(actor.x - station.x, actor.z - station.z) > station.reach) return false;
  // Keep the forgiving front approach. From closer in, looking straight at a panel's edge
  // can be well outside that cone. A ray through the face is still a valid approach.
  if (faces(actor, facing, { x, y: actor.y, z: Math.min(aft, Math.max(fore, actor.z)) })) return true;
  const across = Math.sin(facing.yaw);
  if (across * x <= 0) return false;
  const along = (x - actor.x) / across;
  if (along <= 0) return false;
  const z = actor.z - along * Math.cos(facing.yaw);
  const y = actor.y + along * Math.tan(facing.pitch);
  return z >= fore && z <= aft && y >= wall.low && y <= wall.high && faces(actor, facing, { x, y, z });
}

export function hitsWall(wall: Wall, eye: Camera, screen: Screen, x: number, y: number) {
  const sight = sightLine(eye, screen, x, y);
  const [across, side] = [wall.x - eye.x, Math.sign(wall.x)];
  if (!sight || across * side <= 0 || sight.x * side <= 0) return false;
  const depth = across / sight.x;
  const [height, along] = [eye.y + depth * sight.y, eye.z + depth * sight.z];
  return height >= wall.low && height <= wall.high && along >= wall.fore && along <= wall.aft;
}

/** What a station does: whether `shell`'s commander may open it, and its opening. */
export interface Use {
  readonly ready: (shell: Shell) => boolean;
  readonly open: (shell: Shell) => void;
}

export class WallStation {
  private readonly tap = new GlassTap();
  private camera: Camera | null = null;
  private readonly platform: Pick<Platform, 'pad' | 'view'>;
  private readonly signal: Signal;
  private readonly wall: Wall;
  private readonly use: Use;

  constructor(platform: Pick<Platform, 'pad' | 'view'>, signal: Signal, wall: Wall, use: Use) {
    [this.platform, this.signal, this.wall, this.use] = [platform, signal, wall, use];
  }

  /** The lens the deck was last drawn from. */
  lens(eye: Camera) {
    this.camera = eye;
  }

  // The rendered look can lead the next fixed step by one input sample.
  private canUse(shell: Shell) {
    return deckFree(shell) && this.use.ready(shell) && atWall(this.wall, shell.run!.p, shell.facing()!);
  }

  /** The events left for the deck, with the station opened over it where the player asked. */
  step(shell: Shell, screen: Screen, events: readonly InputEvent[], menuChoice = false): readonly InputEvent[] {
    if (menuChoice || !this.canUse(shell)) {
      this.tap.clear();
      return events;
    }
    const hits = (x: number, y: number) => !!this.camera && hitsWall(this.wall, this.camera, screen, x, y);
    const { next, asked } = this.tap.asked(shell, this.platform, screen, events, hits);
    if (!asked) return next;
    this.use.open(shell);
    return [];
  }

  invite(ctx: OffscreenCanvasRenderingContext2D, screen: Screen, shell: Shell, plate: Plate, motion?: UiMotion) {
    if (this.canUse(shell)) stationPrompt(ctx, screen, shell, plate, this.signal, this.platform.view, motion);
  }
}
