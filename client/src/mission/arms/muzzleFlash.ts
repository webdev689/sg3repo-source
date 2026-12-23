// The hip flash of the long guns whose aimed art shows none of it, or shows it off the bore. Its core is found in
// each cel, so one flash burns on the muzzle at the hip and on the bore down the sights.
import { barrels } from './barrels.ts';

type Point = readonly [number, number];

export const cel = { width: 192, height: 108 } as const;

interface Burst {
  /** The core from the resting muzzle in each lit cel, the last of which its sparks keep. */
  cores: readonly Point[];
  /** What the art leaves for the other side of the flash to complete. */
  beam?: 'single' | 'double';
  /** The art already lines the flash up with the open sights, and only an optic needs this one. */
  optic?: true;
}
// The Jovian and Saturnian clips open on a blank cel.
const blank: Point = [0, 0];
// prettier-ignore
const bursts: Record<string, Burst> = {
  Horizon: { cores: [blank, [0, -5], [-1, -6], [-2, -7]] },
  Firmament: { cores: [blank, [2, -4], [1, -5], [-1, -7]] },
  Oracle: { cores: [blank, [0, -3], [-1, -4], [-3, -6]] },
  Warden: { cores: [blank, [3, -3], [1, -3], [-1, -5]] },
  Furrow: { cores: [blank, [0, -1]], beam: 'single' },
  Thresher: { cores: [blank, [-1, 0], [-1, 0], [-2, 0]], beam: 'single' },
  Solstice: { cores: [blank, [-1, -2], [-1, -1], [0, -1]], beam: 'single' },
  Sickle: { cores: [blank, [2, -2], [2, -1]], beam: 'double' },
  Breacher: { cores: [[-4, -7], [-4, -11], [-3, -11]] },
  Sentry: { cores: [[-3, -4], [-3, -8], [-2, -8]], optic: true },
  Barrage: { cores: [[-4, -5], [-3, -7], [-3, -7]], optic: true },
};
const core = (burst: Burst, tick: number) => burst.cores[Math.min(burst.cores.length - 1, tick)]!;

export const hasBurst = (weapon: string, sight: number) => weapon in bursts && !(bursts[weapon]!.optic && !sight);

/** How far a flash apart from its gun moves to burn at the hip on its own muzzle, just proud of the bore. */
export function hipFlash(weapon: string, tick: number): Point {
  const burst = bursts[weapon];
  if (!burst || burst.beam || burst.optic) return [0, 0];
  const [x, y] = core(burst, tick);
  return [-1 - x, -1 - y];
}

/** Every other shot turns a flash over about its barrel, so that a burst does not show one picture. A beam lies along
 *  the barrel already, and must stay there, as a handgun's flash stays with its palms. */
export function turnFlash(c: OffscreenCanvasRenderingContext2D, weapon: string, dx: number, dy: number) {
  const barrel = barrels[weapon];
  if (!barrel || bursts[weapon]?.beam) return;
  const [x, y] = barrel;
  c.transform(0, 1, 1, 0, x - y + dx - dy, y - x + dy - dx);
}

/** Take the flash out of an aimed firing cel: whatever the resting cel, moved by `shift`, leaves open is open again. */
export function clearFlash(
  aim: Uint8ClampedArray,
  rest: Uint8ClampedArray,
  shift: Point,
  flash: (pixel: number, x: number, y: number) => boolean,
) {
  for (let y = Math.max(0, shift[1]); y < Math.min(cel.height, cel.height + shift[1]); y++)
    for (let x = Math.max(0, shift[0]); x < Math.min(cel.width, cel.width + shift[0]); x++) {
      const i = 4 * (y * cel.width + x),
        j = 4 * ((y - shift[1]) * cel.width + x - shift[0]);
      if (rest[j + 3]! < 180 && flash(i / 4, x, y)) aim.set(rest.subarray(j, j + 4), i);
    }
}

/**
 * Burn the hip flash on the bore of an aimed cel, behind the glass, the post and the reticle. A beam runs straight
 * ahead down the sights, so its side of the burst is the other side turned about the core, or mirrored for two barrels.
 */
export function aimFlash(weapon: string, tick: number, aim: Uint8ClampedArray, hip: Uint8ClampedArray, bore: Point) {
  const burst = bursts[weapon]!;
  const [cx, cy] = core(burst, tick);
  const [px, py] = barrels[weapon]!;
  function lit(u: number, v: number) {
    const x = px + cx + u,
      y = py + cy + v;
    if (x < 0 || y < 0 || x >= cel.width || y >= cel.height) return -1;
    const i = 4 * (y * cel.width + x);
    return hip[i + 3]! < 128 ? -1 : i;
  }
  for (let y = 0; y < cel.height; y++)
    for (let x = 0; x < cel.width; x++) {
      const i = 4 * (y * cel.width + x);
      if (aim[i + 3]! >= 180) continue;
      const u = x - bore[0],
        v = y - bore[1];
      let k = burst.beam && u < 0 ? lit(-u, burst.beam === 'single' ? -v : v) : lit(u, v);
      // The hip barrel covers this quarter of a flash with no beam.
      if (k < 0 && !burst.beam && u > 0 && v > 0) k = lit(-u, v);
      if (k < 0) continue;
      const glass = aim[i + 3]! / 255;
      for (let c = 0; c < 3; c++) aim[i + c] = aim[i + c]! * glass + hip[k + c]! * (1 - glass);
      aim[i + 3] = 255;
    }
}
