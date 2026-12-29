// Prepare only the equipped sheet's ready and ready-fire layers. Keep the native sheet for hands,
// flash, reload and ADS. No canvas readback or pixel processing on the draw path.
import type { GunAtlas, Tile } from './firearmAtlas.ts';
import { refineReady } from './readyEdges.ts';

type Box = readonly [number, number, number, number];
export type ReadyPlate = { image: OffscreenCanvas; boxes: ReadonlyMap<number, Box> };

export function prepareReady(sheet: ImageBitmap, gun: GunAtlas[string]): ReadyPlate | undefined {
  type Job = { part: Tile; covers: Tile[]; strip: readonly (number | null)[] };
  const jobs = new Map<number, Job>();
  // Index by the actual source tile. Identical exposures in the gun pack share their pixels.
  for (const v of gun.views) {
    if (!v.held && !v.optic?.held) continue;
    // A dropped weapon may have only the body, with no hand layer to protect.
    const arm = v.hands?.[0];
    for (let tick = -1; tick < v.shot[0].length; tick++) {
      const cel = (layer?: Pick<typeof v, 'held' | 'shot'>) => (tick < 0 ? layer?.held : layer?.shot[0][tick]);
      const body = cel(v),
        sight = cel(v.optic),
        hand = cel(arm);
      for (const part of [body, sight]) {
        if (!part || jobs.has(part[0])) continue;
        const [, , w, h] = gun.at[part[0]]!;
        if (w < 3 || h < 3) continue;
        const covers = [hand, part === body ? sight : body].filter((t): t is Tile => !!t);
        const strip = v.fluid?.[0][v.turns && tick >= 0 ? tick + 1 : 0] ?? [];
        jobs.set(part[0], { part, covers, strip });
      }
    }
  }
  if (!jobs.size) return;
  const boxes = new Map<number, Box>();
  let left = 0,
    top = 0,
    row = 0,
    width = 0;
  for (const id of jobs.keys()) {
    const [, , w, h] = gun.at[id]!;
    if (left + w > 512) {
      top += row;
      row = left = 0;
    }
    boxes.set(id, [left * 2, top * 2, w * 2, h * 2]);
    left += w;
    width = Math.max(width, left);
    row = Math.max(row, h);
  }
  const image = new OffscreenCanvas(width * 2, (top + row) * 2);
  const out = image.getContext('2d')!;
  const stage = new OffscreenCanvas(192, 136).getContext('2d', { willReadFrequently: true })!;
  for (const [id, { part, covers, strip }] of jobs) {
    const [u, v, w, h] = gun.at[id]!;
    const [x, y] = boxes.get(id)!;
    const origin = gun.ready?.[id];
    if (origin) {
      // The kit painted this exposure on the finer grid, including contact and charge masks.
      out.drawImage(sheet, origin[0], origin[1], 2 * w, 2 * h, x, y, 2 * w, 2 * h);
      continue;
    }
    stage.clearRect(0, 0, w, h);
    for (const [n, a, b] of covers) {
      const [s, t, c, d] = gun.at[n]!;
      stage.drawImage(sheet, s, t, c, d, a - part[1], b - part[2], c, d);
    }
    const guard = stage.getImageData(0, 0, w, h).data;
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < mask.length; i++) mask[i] = guard[4 * i + 3]!;
    for (let i = 0; i < strip.length; i += 3) {
      const p = strip[i]!,
        a = (p % 192) - part[1],
        b = Math.floor(p / 192) - part[2];
      if (a >= 0 && a < w && b >= 0 && b < h) mask[b * w + a] = 1;
    }
    stage.clearRect(0, 0, w, h);
    stage.drawImage(sheet, u, v, w, h, 0, 0, w, h);
    const data = stage.getImageData(0, 0, w, h);
    const fine = out.createImageData(2 * w, 2 * h);
    refineReady(data.data, w, h, fine.data, mask);
    out.putImageData(fine, x, y);
  }
  return { image, boxes };
}
