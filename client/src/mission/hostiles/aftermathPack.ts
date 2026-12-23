// Deaths v2. A full 256 × 128 cell includes the moving body, weapon, loose pieces and floor.
// Eight facings per row. Frame zero is Ready. The first hit is already on frame one.
import type { SoldierState } from '../../rules/enemies.ts';
import { Spans } from './spans.ts';

type Fall = NonNullable<SoldierState['fall']>;
const ranges = {
  chest: [0, 40],
  gut: [40, 40],
  back: [80, 40],
  neck: [120, 40],
  head: [160, 40],
  arm: [200, 40],
  elbow: [240, 40],
  leg: [280, 40],
  knee: [320, 40],
  cross: [360, 40],
  blast: [400, 40],
  gib: [440, 40],
  reach: [480, 120],
  crawl: [600, 138],
  clutch: [738, 116],
  sky: [854, 124],
} as const satisfies Record<Fall, readonly [number, number]>;

const long = ['reach', 'crawl', 'clutch', 'sky'] as const;
export const cells = 978 * 8;
export const short = 480 * 8;
const anchorBytes = 4 * 8 * 29 * 22;
const tick = (age: number) => Math.max(0, Math.floor(age * 20 + 1e-6));

/** A seek, interrupted animation or retry gets its pose only from the authority's clock. */
export function pose(actor: SoldierState & { age: number }, dir: number) {
  const name = actor.fall ?? 'chest';
  const [base, count] = ranges[name];
  const end = actor.finishAt;
  const stopped = end !== undefined && end <= actor.age && base >= 480 && !!actor.finishZone;
  const frame = Math.min(count - 1, 1 + tick(stopped ? end : actor.age));
  const index = (base + frame) * 8 + dir;
  const elapsed = stopped ? Math.min(28, tick(actor.age - end)) : -1;
  // The room runs at 60 Hz. A follow-up between 20 Hz exposures must not
  // restart the current exposure of the already detached rifle or its bounce.
  const background = Math.min(index + 28 * 8, (base + Math.min(count - 1, 1 + tick(actor.age))) * 8 + dir);
  return { name, index, frame, dir, background, elapsed };
}

export type Pose = ReturnType<typeof pose>;

/** The kit's own soldier: every cell of every fall in its first take, its joints and its body's masks. */
export class Dorset extends Spans {
  private readonly maskIndex: Uint32Array;
  private readonly masks: Uint32Array;
  private readonly joints: Uint8Array;

  constructor(bytes: ArrayBuffer) {
    super(bytes, cells);
    this.joints = this.extra.subarray(0, anchorBytes);
    this.maskIndex = new Uint32Array(bytes, 12 + anchorBytes, cells - short + 1);
    const maskStart = this.maskIndex.byteOffset + this.maskIndex.byteLength;
    this.masks = new Uint32Array(bytes, maskStart, this.maskIndex[cells - short]);
    if (maskStart + this.masks.byteLength !== 12 + this.extra.length) throw Error('Invalid Dorset body masks');
  }

  /** The separate body sheet's opaque footprint, already aligned with full-cell travel. */
  body(cell: number, visit: (pixel: number) => void) {
    const k = cell - short;
    for (let i = this.maskIndex[k]!, end = this.maskIndex[k + 1]!; i < end; i++) {
      const span = this.masks[i]!;
      const from = span & 65535;
      for (let j = from; j < from + (span >>> 16); j++) visit(j);
    }
  }

  /** Same joint samples as the room. Elbows, hands, knees and feet keep their wearer-side. */
  anchors(p: Pick<Pose, 'name' | 'frame' | 'dir'>) {
    const sample = Math.min(28, (p.frame - 1) / 4);
    const slot = long.findIndex((name) => name === p.name) * 8 + p.dir;
    const a = (slot * 29 + Math.floor(sample)) * 22;
    const b = (slot * 29 + Math.ceil(sample)) * 22;
    const f = sample % 1;
    return Array.from({ length: 11 }, (_, i) => {
      const at = (j: number) => this.joints[a + j]! * (1 - f) + this.joints[b + j]! * f;
      return { x: at(2 * i), y: at(2 * i + 1) };
    });
  }
}

/** A cell of one of the long falls, by its place in the pack. */
export function longCell(index: number): Pick<Pose, 'name' | 'frame' | 'dir'> {
  const at = index >> 3;
  const name = long.find((fall) => at < ranges[fall][0] + ranges[fall][1])!;
  return { name, frame: at - ranges[name][0], dir: index & 7 };
}
