// Registration of the front post in Armory v13 R5. The first frame of the Jovian
// and Saturnian clips is a blank exposure. The opaque scopes have a fixed eye.
import type { Firearm, GunAtlas, Tile } from './firearmAtlas.ts';
import { barrels, sills } from './barrels.ts';
import { aimFlash, cel, clearFlash, hasBurst } from './muzzleFlash.ts';

type Point = [number, number];
const rest: Point = [0, 0];
// Solstice and Longwatch use the same rigid lift. Longwatch starts on
// ignition, while Solstice leads with a blank cel.
const rifleLift: Point[] = [
  [0, -1],
  [1, -3],
  [1, -4],
  [1, -3],
  [0, -2],
  [0, -1],
  [0, -1],
];
const posts: Record<string, Point[]> = {
  Horizon: [rest, [0, 1], [-1, 0], [0, 1]],
  Firmament: [rest, rest, [1, 0], rest, [0, 1]],
  Oracle: [rest, [0, -1], [1, -4], [1, -3], [1, -2], [0, -1], [0, -1], rest, rest, [0, 1]],
  Warden: [rest, [0, -2], [0, -4], [0, -4], [0, -4], [0, -3], [0, -3], [0, -2], [0, -1], [0, -1]],
  Furrow: [rest, [0, -1], [1, -2], [1, -2], [0, -1]],
  Thresher: [rest, [0, -1], [0, -3], [-1, -3], [0, -2], [0, -1]],
  Solstice: [rest, ...rifleLift],
  Longwatch: rifleLift,
  Sickle: [rest, [0, -2], [1, -4], [1, -4], [1, -4], [1, -3], [1, -2], [0, -1], [0, -1]],
};
function post(weapon: string, sight: number, tick: number) {
  return sight === 3 && (weapon === 'Solstice' || weapon === 'Longwatch') ? rest : (posts[weapon]?.[tick] ?? rest);
}

/** The optic raises the eye over the Crimson and Jovian barrels by four cel pixels, and hides the others' under its
 *  glass. */
export function aimedPort(weapon: string, sight: number, tick: number, bore: number): Point {
  const [x, y] = post(weapon, sight, tick);
  const sill = sills[weapon]?.[sight - 1];
  if (sill) return [96 + x, sill + y];
  const elevated =
    sight > 0 &&
    (['Claret', 'Sanguine', 'Insurgent', 'Horizon', 'Firmament', 'Oracle', 'Warden'].includes(weapon) ||
      (weapon === 'Rouge' && sight === 1));
  return [96 + x, bore + y + (elevated ? 4 : 0)];
}

// Only the active sight keeps these small patches. Read the baked exposures once
// at decode, never from the game canvas, and leave the shared atlas untouched.
const left = 48,
  top = 24,
  width = 96,
  height = 80;
const at = (x: number, y: number) => (y - top) * width + x - left;
const rgb = (data: Uint8ClampedArray, i: number) => (data[4 * i]! << 16) | (data[4 * i + 1]! << 8) | data[4 * i + 2]!;
const alpha = (data: Uint8ClampedArray, i: number) => data[4 * i + 3]!;
const words = (data: Uint8ClampedArray) => new Uint32Array(data.buffer, data.byteOffset, data.byteLength / 4);

// The Dorset flash is painted into the gun's own cels, so its colours tell it from the metal, the smoke, the ejected
// shells and the front blade. The two coated lenses tint them.
const flare = new Set([
  0xffe9a4, 0xe46226, 0xffc962, 0xfffbea, 0xff9639, 0xf9e4a2, 0xdf6229, 0xf9c563, 0xf9f5e6, 0xf9943b, 0xf9e3a2,
  0xdf6128, 0xf9c462, 0xf9f5e5, 0xf9933b,
]);
// Its smoke and embers, plain and through the same two lenses.
const haze = new Set([
  0xcecac0, 0xafaead, 0xafadac, 0x968e92, 0x968d91, 0x857780, 0x84767f, 0x82747f, 0x645762, 0x635661, 0x938a90,
  0xaaa8a9, 0xae7b7a, 0xab3f24, 0xab3e24, 0xae3e21, 0xd7612e, 0xefbd64, 0xefeade,
]);
// R5 gives Longwatch a reflected rim in place of any frontal flash. For its
// open sights turn the first two hip-fire exposures down the bore. The post,
// reticle and glass frame stay in front. Preserve the recorded 20 ms spacing.
export function aperture(
  data: Uint8ClampedArray,
  source: Uint8ClampedArray,
  tick: number,
  bore: number = barrels.Longwatch![2],
) {
  const [x, y, , frames] = barrels.Longwatch!;
  const [dx, dy] = frames![tick]!;
  const dst = words(data),
    src = words(source);
  for (let row = -18; row <= 2; row++)
    for (let col = -18; col <= 2; col++) {
      const i = at(x + dx + col, y + dy + row);
      if (!flare.has(rgb(source, i))) continue;
      const u = 96 + Math.round((col - row) * 0.56),
        v = bore + Math.round((col + row) * 0.32);
      const j = at(u, v);
      if (alpha(data, j) < 100) dst[j] = src[i]!;
    }
}
/** The guns whose cels hold their flash and its smoke. */
const dorset = new Set(['Sentry', 'Barrage', 'Breacher']);
/** The row of the line of sight. */
const eye = 54;
const patches = new Map<Tile, { canvas: OffscreenCanvas; x: number; y: number }>();
type Read = (tile: Tile, x?: number, y?: number, w?: number, h?: number) => OffscreenCanvasRenderingContext2D;

// The Longwatch ready sheets include the three poses of the spent case.
// Isolate it from the stock once, then let it travel independently of the sight.
const brass = new Set([0x301923, 0x784627, 0xb17a38, 0xf0b95f, 0xffe59e, 0xfff4dc]);
const cases = [
  [155, 84, 7, 9, 116, 74],
  [163, 68, 9, 9, 141, 59],
  [176, 54, 8, 11, 178, 48],
] as const;

/** Take the smoke out of the open glass of an aimed cel, whose resting cel is moved by `[dx, dy]`, and let it out `by`
 *  rows lower, behind everything there. */
export function lower(aim: Uint8ClampedArray, rest: Uint8ClampedArray, [dx, dy]: Point, by: number) {
  const moved: [number, number[]][] = [];
  for (let y = Math.max(0, dy); y < Math.min(cel.height, cel.height + dy); y++)
    for (let x = Math.max(0, dx); x < Math.min(cel.width, cel.width + dx); x++) {
      const i = y * cel.width + x,
        j = (y - dy) * cel.width + x - dx;
      if (alpha(rest, j) >= 180 || alpha(aim, i) < 180 || !haze.has(rgb(aim, i))) continue;
      moved.push([i + by * cel.width, [...aim.subarray(4 * i, 4 * i + 4)]]);
      aim.set(rest.subarray(4 * j, 4 * j + 4), 4 * i);
    }
  for (const [i, pixel] of moved) if (4 * i < aim.length && alpha(aim, i) < 180) aim.set(pixel, 4 * i);
}

/** Run a lifted cel on down in perspective from its last row, `base`, over the `rows` its lift would leave open. Never
 *  rescale the sight or the visible receiver. */
function footing(ctx: OffscreenCanvasRenderingContext2D, across: number, base: number, rows: number) {
  ctx.imageSmoothingEnabled = false;
  for (let i = 1; i <= rows; i++) ctx.drawImage(ctx.canvas, 0, base, across, 1, -i, base + i, across + 2 * i, 1);
}

// The baked open views inherited the scope reflection and shrink toward
// the crosshair. Use the fitted sight's actual rest art for the whole stroke.
// Bake only the active view, once. Sight, barrel and flash share one offset.
function prepareLongwatch(view: Firearm, sight: number, read: Read) {
  const rows = 108 - top;
  const idle = read(view.rest.cells[0]!, left, top, width, rows).getImageData(0, 0, width, rows);
  // The final moving cell already starts to narrow. Seat it at rest before
  // the two idle exposures in the original 520 ms clip.
  for (let tick = 0; tick <= rifleLift.length; tick++) {
    const [dx, dy] = post('Longwatch', sight, tick);
    const hip = view.fire.frames[tick]?.[4];
    const shell = cases[tick - 4];
    const canvas = new OffscreenCanvas(shell ? 192 - left : width, rows);
    const ctx = canvas.getContext('2d')!;
    let image = idle;
    if (tick < 2 && hip) {
      image = ctx.createImageData(width, rows);
      image.data.set(idle.data);
      const [, bore] = aimedPort('Longwatch', sight, -1, barrels.Longwatch![2]);
      aperture(image.data, read(hip).getImageData(0, 0, width, height).data, tick, bore);
    }
    ctx.putImageData(image, dx, dy);
    footing(ctx, width, rows - 1 + dy, -dy);
    if (shell && hip) {
      const [x, y, w, h, outX, outY] = shell;
      const surface = read(hip, x, y, w, h);
      const casing = surface.getImageData(0, 0, w, h);
      const pixels = words(casing.data);
      for (let i = 0; i < pixels.length; i++) if (!brass.has(rgb(casing.data, i))) pixels[i] = 0;
      surface.putImageData(casing, 0, 0);
      ctx.drawImage(surface.canvas, outX - left, outY - top);
    }
    patches.set(view.aim.cells[tick]!, { canvas, x: left, y: top });
  }
}
export function prepareFlashes(
  art: GunAtlas,
  pages: Map<number, ImageBitmap>,
  view: Firearm,
  weapon: string,
  sight: number,
) {
  patches.clear();
  const watch = weapon === 'Longwatch' && sight !== 3;
  const sill = sills[weapon]?.[sight - 1];
  // Solstice's long scope is opaque and shows its own shot.
  if (!watch && !sill && (!hasBurst(weapon, sight) || (weapon === 'Solstice' && sight === 3))) return;
  function read(tile: Tile, l = left, t = top, w = width, h = height) {
    const [id, x, y] = tile;
    const [page, u, v, W, H] = art.at[id]!;
    const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
    c.drawImage(pages.get(page)!, u, v, W, H, x - l, y - t, W, H);
    return c;
  }
  if (watch) return prepareLongwatch(view, sight, read);
  const whole = (tile: Tile) => read(tile, 0, 0, cel.width, cel.height).getImageData(0, 0, cel.width, cel.height);
  const idle = whole(view.rest.cells[0]!).data;
  for (const [tick, tile] of view.aim.cells.entries()) {
    if (!tile) continue;
    const image = whole(tile),
      shift = post(weapon, sight, tick);
    // A Dorset optic shows the smoke round its dot. It rises from below, where the barrel is.
    if (sill && dorset.has(weapon)) lower(image.data, idle, shift, sill - eye);
    burn(image.data, tick, shift);
    const ctx = new OffscreenCanvas(cel.width, cel.height).getContext('2d')!;
    ctx.putImageData(image, 0, 0);
    // Oracle's cels lift clear of the foot of the screen.
    const open = -shift[1];
    if (weapon === 'Oracle' && open > 0) footing(ctx, cel.width, cel.height - 1 - open, open);
    patches.set(tile, { canvas: ctx.canvas, x: 0, y: 0 });
  }
  function burn(aim: Uint8ClampedArray, tick: number, shift: Point) {
    const frame = view.fire.frames[tick];
    // The Dorset flashes last three cels of a clip whose every cel is the whole gun.
    const baked = dorset.has(weapon) && tick < 3 ? frame?.[4] : undefined;
    const source = baked ?? frame?.[2];
    if (!source) return;
    const hip = whole(source).data;
    const bore = aimedPort(weapon, sight, tick, barrels[weapon]![2]);
    if (baked) {
      for (let i = 0; i < hip.length / 4; i++) if (!flare.has(rgb(hip, i))) hip[4 * i + 3] = 0;
      // The climbing sight uncovers painted flash on both sides of its post that the resting one would cover.
      for (let v = 0; v <= 9; v++)
        for (let u = -16; u <= 16; u++) {
          const i = (bore[1] + v) * cel.width + bore[0] + u;
          if (Math.abs(u) > 3 && flare.has(rgb(aim, i))) aim[4 * i + 3] = 0;
        }
    }
    // The arms and feeds beside the other receivers move on their own.
    const foot = 9 + (sill ? barrels[weapon]![2] + shift[1] : bore[1]);
    clearFlash(aim, idle, shift, (i, x, y) =>
      baked ? flare.has(rgb(aim, i)) : y <= foot || Math.abs(x - bore[0]) <= 20,
    );
    aimFlash(weapon, tick, aim, hip, bore);
  }
}
export function applyFlash(c: OffscreenCanvasRenderingContext2D, tile: Tile) {
  const patch = patches.get(tile);
  if (patch) {
    c.clearRect(patch.x, patch.y, patch.canvas.width, patch.canvas.height);
    c.drawImage(patch.canvas, patch.x, patch.y);
  }
}
