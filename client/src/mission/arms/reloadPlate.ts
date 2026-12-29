// One texel at each half-pixel centre in the gun camera. Upper bits identify
// the solid and lower three bits index the same eight tones used at rest.
// No colour, coverage, optic or hand information is stored in the film.
import { metalTones } from './reloadLight.ts';

const width = 384;
const height = 232;
const area = width * height;
export type ReloadRelief = { film: string; poses: readonly number[] };

export async function openRelief(relief?: ReloadRelief) {
  if (!relief) return;
  const encoded = atob(relief.film);
  const bytes = new Uint8Array(encoded.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = encoded.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  const film = new Uint8Array(await new Response(stream).arrayBuffer());
  const count = film.length / area;
  if (!Number.isInteger(count) || !count || relief.poses.some((n) => !Number.isInteger(n) || n < 0 || n >= count))
    throw Error('Invalid firearm reload film');
  return film;
}
const tones = metalTones();
const flat = new Uint32Array(12 * 8);
for (const tone of tones.values()) flat[tone.row * 8 + tone.level] = tone.flat;

/** Only relight the matching solid. A magazine, lamp or sight can pass in
 * front of that surface. Never grow an edge or change a contact mask. */
export function reloadPlate(
  data: Uint8ClampedArray,
  w: number,
  left: number,
  top: number,
  mask: Uint8Array,
  film?: Uint8Array,
  pose?: number,
) {
  const dst = new Uint32Array(data.buffer, data.byteOffset, data.length / 4);
  const start = pose === undefined ? -1 : pose * area;
  // Travel away from the lower right. On older packs and uncovered parts we
  // still have the original upper and left neighbours to find a moving lip.
  for (let i = dst.length - 1; i >= 0; i--) {
    const colour = dst[i]!;
    if (!colour) continue;
    const tone = tones.get(colour);
    if (!tone) continue;
    const x = i % w,
      y = Math.floor(i / w);
    dst[i] = tone.flat;
    if (!tone.level || mask[(x >> 1) + (y >> 1) * (w >> 1)]) continue;
    const u = left * 2 + x,
      v = top * 2 + y;
    const sample = film && start >= 0 && u >= 0 && u < width && v >= 0 && v < height ? film[start + v * width + u] : 0;
    if (sample && sample >> 3 === tone.material + 1) {
      const light = sample & 7;
      if (!light) continue;
      // Keep the hand-painted cuts and fasteners while restoring the fine
      // bevels that the native exposure's sample resolve flattened.
      const level = tone.level === 1 && light > 3 ? 2 : Math.round((2 * light + tone.level) / 3);
      dst[i] = flat[tone.row * 8 + level]!;
    } else if (tone.level > 1 && tone.level < 7) {
      const leftPixel = x ? dst[i - 1] : 0;
      const above = dst[i - w];
      const neighbour = leftPixel === colour ? above : above === colour ? leftPixel : 0;
      const beside = neighbour && neighbour !== colour && tones.get(neighbour);
      if (beside && beside.level >= tone.level + 2) dst[i] = tone.shade;
      else if (beside && beside.level <= tone.level - 2 && tone.level >= 3) dst[i] = tone.lip;
    }
  }
}
