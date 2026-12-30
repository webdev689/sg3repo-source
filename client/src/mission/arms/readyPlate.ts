// Prepare the equipped weapon's carry, aim, fire and reload plates together. Hands, bursts and glass
// keep their own layers. No canvas readback on the draw path.
import { isMovingSkin, type WeaponSkin } from '../../../../shared/armory.ts';
import { finishFilm, type Film } from './finishFilm.ts';
import type { Firearm, GunAtlas, Tile } from './firearmAtlas.ts';
import { finishMount } from './mountLight.ts';
import { restorePrism } from './offAxisGlass.ts';
import { refineReady } from './readyEdges.ts';
import { reloadPlate } from './reloadPlate.ts';
import { shoulder } from './receiverLight.ts';
import { handRim } from './weaponFacets.ts';
import { steelHand, weaponPixels } from './weaponPixels.ts';

type Box = readonly [number, number, number, number];
export type ReadyPlate = {
  image: OffscreenCanvas;
  films?: ReadonlyMap<number, Film>;
  boxes: ReadonlyMap<number, Box>;
  housings: ReadonlyMap<number, Box>;
};

/** Milliseconds of work before the game's own thread has a turn: a gun has up to 207 tiles. */
const TURN = 8;

export async function prepareReady(
  sheet: ImageBitmap,
  gun: GunAtlas[string],
  finish?: WeaponSkin,
  plain = sheet,
  name = '',
  film?: Uint8Array,
): Promise<ReadyPlate | undefined> {
  type Job = {
    part: Tile;
    hand: Tile | null | undefined;
    covers: Tile[];
    strip: readonly (number | null)[];
    glass: Firearm | undefined;
    bionic: boolean;
    load: boolean;
    aim: boolean;
    shotAge: number;
    tick: number;
  };
  const jobs = new Map<number, Job>();
  // Index by the actual source tile. Identical exposures in the gun pack share their pixels.
  for (const v of gun.views) {
    if (!v.held && !v.optic?.held) continue;
    // mission.cjs splits exactly the same pixels out of the body for every hand.
    const arm = v.hands?.[0];
    const add = (tick: number, load: boolean, aim = false) => {
      const side = aim ? 1 : 0;
      const cel = (layer?: Pick<typeof v, 'held' | 'aim' | 'shot' | 'poses'>) =>
        load ? layer?.poses[tick] : tick < 0 ? (aim ? layer?.aim : layer?.held) : layer?.shot[side][tick];
      const body = cel(v),
        sight = cel(v.optic),
        hand = cel(arm),
        bionic = cel(v.hands?.[6]);
      for (const part of aim ? [body, bionic] : [body, sight, bionic]) {
        if (!part || jobs.has(part[0])) continue;
        const [, , w, h] = gun.at[part[0]]!;
        if (w < 3 || h < 3) continue;
        const covers = [hand, part === body ? sight : body].filter((t): t is Tile => !!t);
        const strip = load ? [] : (v.fluid?.[side][v.turns && tick >= 0 ? tick + 1 : 0] ?? []);
        const shotAge = load || tick < 0 ? 74 : (v.ms?.slice(0, tick).reduce((sum, ms) => sum + ms, 0) ?? 74);
        jobs.set(part[0], {
          part,
          hand,
          covers,
          strip,
          glass: part === sight ? v : undefined,
          bionic: part === bionic,
          load,
          shotAge,
          tick,
          aim,
        });
      }
    };
    for (let tick = -1; tick < v.shot[0].length; tick++) add(tick, false);
    // The fitted sight still has its own plate. Keep just the original receiver
    // under it, including the live charge mask and the clipped iron seat.
    if (v.aim || v.shot[1]?.some(Boolean)) for (let i = -1; i < v.shot[1].length; i++) add(i, false, true);
    // Both frame clocks index this same list. A pose reusing its ready tile takes the original bake.
    if (v.reload) for (let i = 0; i < v.poses.length; i++) add(i, true);
  }
  if (!jobs.size) return;
  const moving = isMovingSkin(finish) ? finish : undefined;
  const still = moving ? undefined : finish;
  const films = new Map<number, Film>();
  const boxes = new Map<number, Box>();
  const housings = new Map<number, Box>();
  let left = 0,
    top = 0,
    row = 0,
    width = 0;
  // Keep the tall magazine lifts together, without leaving a row of wasted space under each lens.
  const ordered = [...jobs.keys()].sort((a, b) => gun.at[b]![3] - gun.at[a]![3]);
  function reserve(id: number, slots: Map<number, Box>) {
    const [, , w, h] = gun.at[id]!;
    if (left + w > 512) {
      top += row;
      row = left = 0;
    }
    slots.set(id, [left * 2, top * 2, w * 2, h * 2]);
    left += w;
    width = Math.max(width, left);
    row = Math.max(row, h);
  }
  for (const id of ordered) {
    reserve(id, boxes);
    if (jobs.get(id)!.glass) reserve(id, housings);
  }
  const image = new OffscreenCanvas(width * 2, (top + row) * 2);
  const out = image.getContext('2d')!;
  const stage = new OffscreenCanvas(384, 272).getContext('2d', { willReadFrequently: true })!;
  let since = performance.now();
  for (const [id, { part, hand, covers, strip, glass, bionic, load, shotAge, tick, aim }] of jobs) {
    if (performance.now() - since > TURN) {
      await new Promise<void>((resume) => setTimeout(resume, 0));
      since = performance.now();
    }
    const [u, v, w, h] = gun.at[id]!;
    const [x, y] = boxes.get(id)!;
    if (bionic) {
      stage.clearRect(0, 0, w, h);
      stage.drawImage(plain, u, v, w, h, 0, 0, w, h);
      const metal = stage.getImageData(0, 0, w, h);
      steelHand(metal.data, shotAge);
      // Retain every authored silhouette and contact texel. Only corners
      // wholly inside the steel hand can change on the fine grid.
      const silhouette = new Uint8Array(w * h);
      for (let i = 0; i < silhouette.length; i++) if (metal.data[4 * i + 3] !== 255) silhouette[i] = 1;
      const fine = out.createImageData(w * 2, h * 2);
      refineReady(metal.data, w, h, fine.data, silhouette);
      handRim(new Uint32Array(fine.data.buffer), 2 * w);
      out.putImageData(fine, x, y);
      continue;
    }
    const origin = gun.ready?.[id];
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < strip.length; i += 3) {
      const p = strip[i]!,
        a = (p % 192) - part[1],
        b = Math.floor(p / 192) - part[2];
      if (a >= 0 && a < w && b >= 0 && b < h) mask[b * w + a] = 1;
    }
    const mark = glass || aim ? undefined : shoulder(name, part[1], part[2], load, tick);
    const remember = (image: ImageData, keys: Uint8Array | Uint32Array) => {
      if (!moving) return;
      const face = new Uint32Array(image.data.buffer);
      // The mounting foot shares the same projected coordinates as the rail it rests on.
      const track = glass ? shoulder(name, part[1], part[2], load, tick) : mark;
      films.set(id, finishFilm(moving, face, keys, w * 2, part[1], part[2], track));
    };
    if (origin) {
      // Draw from the approved fine bake, including its contact and charge masks.
      stage.clearRect(0, 0, 2 * w, 2 * h);
      stage.drawImage(plain, origin[0], origin[1], 2 * w, 2 * h, 0, 0, 2 * w, 2 * h);
      const fine = stage.getImageData(0, 0, 2 * w, 2 * h);
      remember(fine, weaponPixels(fine.data, 2 * w, 'ready', still, mask, shotAge, mark));
      out.putImageData(fine, x, y);
      continue;
    }
    const pad = glass ? 1 : 0;
    const pitch = w + 2 * pad,
      rows = h + 2 * pad;
    stage.clearRect(0, 0, pitch, rows);
    for (const cover of covers) {
      const [n, a, b] = cover;
      const [s, t, c, d] = gun.at[n]!;
      // Both layers guard corners. Only an opaque receiver can turn the edge
      // of a mounting foot into a contact shadow. A moving hand cannot.
      if (glass && cover === hand) stage.globalAlpha = 0.5;
      stage.drawImage(sheet, s, t, c, d, a - part[1] + pad, b - part[2] + pad, c, d);
      if (glass && cover === hand) stage.globalAlpha = 1;
    }
    const guard = stage.getImageData(0, 0, pitch, rows).data;
    const coverage = glass ? new Uint8Array(pitch * rows) : mask;
    for (let i = 0; i < coverage.length; i++) coverage[i] ||= guard[4 * i + 3]!;
    if (glass) for (let j = 0; j < h; j++) mask.set(coverage.subarray((j + 1) * pitch + 1, (j + 2) * pitch - 1), j * w);
    stage.clearRect(0, 0, w, h);
    // Two different materials can map to one bright skin colour. Key moving parts before tinting.
    stage.drawImage((load || aim) && !glass ? plain : sheet, u, v, w, h, 0, 0, w, h);
    const data = stage.getImageData(0, 0, w, h);
    const fine = out.createImageData(2 * w, 2 * h);
    if (glass?.zoom === 2) restorePrism(data.data, w, h, mask);
    refineReady(data.data, w, h, fine.data, mask);
    if (glass) {
      const metal = finishMount(fine.data, w * 2, h * 2, coverage, glass, still, shotAge);
      if (moving) remember(fine, new Uint32Array(metal.buffer));
      const [mx, my] = housings.get(id)!;
      const housing = out.createImageData(w * 2, h * 2);
      housing.data.set(metal);
      out.putImageData(housing, mx, my);
    } else if (aim || (moving && !load)) {
      remember(fine, weaponPixels(fine.data, w * 2, 'aim', still, mask, shotAge, mark));
    } else if (load) {
      reloadPlate(fine.data, w * 2, part[1], part[2], mask, film, gun.relief?.poses[tick]);
      remember(fine, weaponPixels(fine.data, w * 2, 'ready', still, undefined, 74, mark));
    }
    out.putImageData(fine, x, y);
  }
  return { image, boxes, housings, ...(moving && { films }) };
}
