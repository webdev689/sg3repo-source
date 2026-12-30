// The active gun owns the masks. Keep only the opaque metal samples, never a stack of animated atlases.
// The two small paint layers can be reused for every exposure of the receiver and its sight.
import type { MovingSkin } from '../../../../shared/armory.ts';
import { finishLight, finishPaint } from '../../platform/weaponMotion.ts';
import { tracks } from './reflectionTracks.ts';
import type { Catch } from './receiverLight.ts';

export interface Film {
  finish: MovingSkin;
  width: number;
  height: number;
  place: Uint32Array;
  light: Uint8Array;
}

/** The projected shoulder runs from the muzzle toward the stock. Keep the design on that axis when
 * the gun turns to reload. In ADS the irons, frame and receiver share the aim camera instead. */
export function finishFilm(
  finish: MovingSkin,
  base: Uint32Array,
  mask: Uint8Array | Uint32Array,
  width: number,
  left: number,
  top: number,
  mark?: Catch,
): Film {
  let count = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i] && finishLight(base[i]!)) count++;
  const place = new Uint32Array(count);
  const light = new Uint8Array(count);
  const span = mark ? Math.hypot(mark.dx, mark.dy) : 1;
  const along = mark ? mark.dx / span : 1,
    across = mark ? mark.dy / span : 0;
  // A receiver swings broadside on reload and its projected length can double.
  // Pin both ends of the pattern to the kit's measured shoulder at every pose.
  const rest = mark?.name && tracks[mark.name]?.at;
  const projection = rest ? Math.hypot(rest[2]! - rest[0]!, rest[3]! - rest[1]!) / span : 1;
  const ox = mark?.x ?? -2 * left,
    oy = mark?.y ?? -2 * top;
  let n = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const level = finishLight(base[i]!);
    if (!level) continue;
    const x = (i % width) - ox,
      y = Math.floor(i / width) - oy;
    const d = (x * along + y * across) * projection;
    // The forward part of the rail recedes. Pack the two six-bit coordinates above the tile index.
    const scale = mark ? 0.65 / Math.max(0.67, Math.min(1.64, 0.9 + d / 205)) : 0.48;
    const u = Math.round(d * scale);
    const v = Math.round((y * along - x * across) * scale);
    place[n] = i | ((u & 63) << 20) | ((v & 63) << 26);
    light[n++] = level;
  }
  return { finish, width, height: base.length / width, place, light };
}

/** No canvas readback on a phase change. A new pose clears only the small working surface. */
export function paintFilm() {
  let pen: OffscreenCanvasRenderingContext2D | undefined;
  let last: Film | undefined;
  let step = -1;
  let design: MovingSkin | undefined;
  let frame: ImageData, dst: Uint32Array;
  return (film: Film, phase: number) => {
    if (pen && last === film && step === phase && design === film.finish) return pen.canvas;
    const { width, height, finish, place, light } = film;
    if (!pen || pen.canvas.width < width || pen.canvas.height < height) {
      pen = new OffscreenCanvas(
        Math.max(width, pen?.canvas.width ?? 0),
        Math.max(height, pen?.canvas.height ?? 0),
      ).getContext('2d')!;
    }
    if (last !== film) {
      if (last && last.width === width && last.height === height) dst.fill(0);
      else {
        frame = pen.createImageData(width, height);
        dst = new Uint32Array(frame.data.buffer);
      }
    }
    const paint = finishPaint(finish);
    for (let i = 0; i < place.length; i++) {
      const sample = place[i]!;
      dst[sample & 0xfffff] = paint(light[i]!, (sample >>> 20) & 63, sample >>> 26, phase);
    }
    pen.putImageData(frame, 0, 0);
    design = finish;
    step = phase;
    last = film;
    return pen.canvas;
  };
}

export const receiverPaint = paintFilm();
export const sightPaint = paintFilm();

// The sight plate keeps its own pixels between calls. Do not composite the same
// coating again at display rate, especially with steady motion enabled.
const drawn = new WeakMap<OffscreenCanvas, { film: Film; finish: MovingSkin; phase: number }>();
export function coatSight(image: OffscreenCanvas, film: Film, phase: number) {
  const last = drawn.get(image);
  if (last?.film === film && last.finish === film.finish && last.phase === phase) return;
  const { width, height } = film;
  image.getContext('2d')!.drawImage(sightPaint(film, phase), 0, 0, width, height, 0, 0, width, height);
  drawn.set(image, { film, finish: film.finish, phase });
}
