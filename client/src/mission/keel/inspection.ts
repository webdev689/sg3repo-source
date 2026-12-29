// The camera of the large screen's window on the vessel: the whole ship, or one of its modules, which it eases between.
import type { ShipPart } from '../../platform/vesselModules.ts';
import { type DeckCamera, look } from './frame.ts';

/** Where it stands and looks, and the degrees across and up and down that it always keeps in the picture. */
type Pose = readonly [eyeX: number, eyeY: number, eyeZ: number, x: number, y: number, z: number, ...number[]];

/** The bow is at x −8.6, the drives at +8.2, and the bridge stands above +1.8. */
const poses: Readonly<Record<ShipPart, Pose>> = {
  ship: [-16, 6.8, 21, -0.1, 0.4, 0, 40, 25],
  bays: [-10, -3.4, 15.5, -1.4, -0.9, 0, 46, 24],
  drives: [18, 5.2, 12.5, 4.8, 0.5, 0, 38, 24],
  bridge: [-6.42, 5.12, 8.83, 0.16, 2.46, 0, 39.5, 23.5],
};
/** How fast it moves to the next part, and how far and how slowly it drifts round what it looks at. */
const EASE = 4.5;
const DRIFT = 0.055;
const RATE = 0.33;

const RADIANS = Math.PI / 180;

export class Inspection {
  private pose: readonly number[] | null = null;
  private last = 0;

  /** The camera on `part` at `now`, seconds, for a picture that many times as wide as it is high. `steady` holds it
   *  still and cuts to the next part. */
  camera(part: ShipPart, now: number, aspect: number, steady: boolean): DeckCamera {
    const to = poses[part];
    const share = this.pose && !steady ? 1 - Math.exp(-EASE * Math.max(0, now - this.last)) : 1;
    const from = this.pose ?? to;
    this.last = now;
    const pose = (this.pose = to.map((value, index) => from[index]! + (value - from[index]!) * share));
    const [eyeX, eyeY, eyeZ, x, y, z, across, up] = pose as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const swing = steady ? 0 : DRIFT * Math.sin(now * RATE);
    const [sin, cos] = [Math.sin(swing), Math.cos(swing)];
    const [offX, offZ] = [eyeX - x, eyeZ - z];
    const tall = (2 * Math.atan(Math.tan((up * RADIANS) / 2) * aspect)) / RADIANS;
    return look({
      eye: [x + offX * cos - offZ * sin, eyeY, z + offX * sin + offZ * cos],
      target: [x, y, z],
      hfov: Math.max(across, tall),
    });
  }
}
