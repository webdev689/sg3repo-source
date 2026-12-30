// The guns in the hand, drawn in code by tools/guns and baked by its mission.cjs: one sheet of tiles for each gun, and
// a view of it for each sight. Only the chosen gun's sheet is decoded, in the finish it wears.
import { isMovingSkin, type WeaponSkin } from '../../../../shared/armory.ts';
import { enamelPicture, finishMetal } from '../../platform/weaponEnamel.ts';
import { skinned } from '../../platform/armory.ts';
import { prepareOptic, type OpticPlate } from './opticPlate.ts';
import { sightFor } from './sights.ts';
import { prepareReady, type ReadyPlate } from './readyPlate.ts';
import { openRelief, type ReloadRelief } from './reloadPlate.ts';
import { artTable, retryMs } from '../fetch.ts';

/** A tile of the gun's sheet, and where it stands on the 192 × 108 cel. */
export type Tile = readonly [number, number, number];
export type Point = readonly [number, number];
export type Clip = { ms: readonly number[]; total: number };
type Cel = Tile | null;
/** From the hip, and down the sights. */
type Pair<T> = readonly [T, T];
interface Layer {
  held: Cel;
  aim: Cel;
  /** The exposures a shot changes. Null where the resting cel only moves with the kick. */
  shot: Pair<readonly Cel[]>;
  poses: readonly Cel[];
}
export interface Firearm extends Layer, Clip {
  /** The side view, as wide as the inspector shows it and half as wide. */
  icon: string;
  icon64: string;
  zoom: number;
  port: Pair<Point>;
  /** How far each exposure throws the muzzle, and with it a long gun, for the class's two frames. A handgun turns, so
   *  its cels hold their own. The bursts are drawn where the first frame throws it. */
  kick: Pair<Pair<readonly Point[]>>;
  turns: boolean;
  /** What burns at the muzzle behind the gun, three bursts taken in turn. */
  bursts: Pair<readonly (readonly Cel[])[]>;
  /** The class's two frames, whose reloads differ in length. Each cel is one of the poses. */
  reload: Pair<Clip & { cells: readonly number[] }>;
  /** The arm in seven skins, the last of them metal, over the gun. */
  hands: readonly Layer[];
  /** Original fitting. Equip separates its paintable housing from the glass and markings. */
  optic?: Layer;
  /** A Jovian gun's charge strip, `[texel, level, colour]` in turn: a level under a texel's own puts it out. The
   *  resting picture first, then a turned gun's exposures, whose blended edges can hold a texel with no colour. */
  fluid?: Pair<readonly (readonly (number | null)[])[]>;
  /** Half the width and height of a sniper scope's glass and its corners' radius, in pixels of the cel. */
  glass?: readonly [number, number, number];
}
interface Gun {
  /** Half-pixel receiver exposures, shared across sights and both clocks. */
  relief?: ReloadRelief;
  sheet: string;
  at: readonly (readonly [number, number, number, number])[];
  views: readonly Firearm[];
  /** Upper left of each double-resolution ready body in the same sheet, indexed by its native tile. */
  ready?: Readonly<Record<number, Point>>;
}
export type GunAtlas = Record<string, Gun>;

const image = (encoded: string) => {
  const bytes = atob(encoded);
  const picture = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) picture[i] = bytes.charCodeAt(i);
  return createImageBitmap(new Blob([picture]));
};
const icons = new Map<Firearm, { full: ImageBitmap; small: ImageBitmap }>();
/** Each side view in the finishes it has been asked for. */
const coated = new WeakMap<ImageBitmap, Partial<Record<WeaponSkin, ImageBitmap>>>();
let atlas: GunAtlas | undefined;
type Chosen = { weapon: string; finish: WeaponSkin | undefined };
/** The chosen gun's sheet in the finish it wears, once it is decoded. */
export let active:
  | (Chosen & {
      sheet: ImageBitmap;
      at: Gun['at'];
      optics: ReadonlyMap<Firearm, OpticPlate>;
      ready: ReadyPlate | undefined;
    })
  | undefined;

export function lookup(weapon: string, sight: number): Firearm | undefined {
  const views = atlas?.[weapon]?.views;
  return views?.[sight] ?? views?.[0];
}
/** The gun's side view, in the `finish` it wears, or undefined for one that wears none. */
export function firearmIcon(weapon: string, sight: number, small: boolean, finish: WeaponSkin | undefined) {
  const view = lookup(weapon, sight);
  const icon = view && icons.get(view)?.[small ? 'small' : 'full'];
  if (!finish || !icon) return icon;
  const worn = coated.get(icon) ?? {};
  coated.set(icon, worn);
  // These are flattened side views, so limit the dye to known enamel colours.
  return (worn[finish] ??= coat(icon, [[0, 0, icon.width, icon.height]], finish, finishMetal));
}

export async function loadFirearms() {
  const data = await artTable<GunAtlas>('mission/arms/firearms');
  await Promise.all(
    Object.values(data)
      .flatMap((gun) => gun.views)
      .map(async (view) => {
        const [full, small] = await Promise.all([image(view.icon), image(view.icon64)]);
        icons.set(view, { full: enamelPicture(full), small: enamelPicture(small) });
      }),
  );
  atlas = data;
}

/** A picture with `finish` on the boxes of it named, laid on the pixels as Safari has no filter for a canvas. */
function coat(plain: ImageBitmap, boxes: Gun['at'], finish: WeaponSkin, colour = skinned) {
  const canvas = new OffscreenCanvas(plain.width, plain.height);
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(plain, 0, 0);
  // A gun has a few hundred colours, each worked out once. What is clear stays clear.
  const worn = new Map([[0, 0]]);
  const animated = isMovingSkin(finish);
  for (const [x, y, w, h] of boxes) {
    const cut = g.getImageData(x, y, w, h);
    const pixels = new Uint32Array(cut.data.buffer);
    let from = 0,
      to = 0;
    for (let i = 0; i < pixels.length; i++) {
      if (animated) {
        const scale = w <= 64 ? 2 : 1;
        pixels[i] = colour(pixels[i]!, finish, (i % w) * scale, Math.floor(i / w) * scale);
        continue;
      }
      if (pixels[i] !== from) {
        from = pixels[i]!;
        to = worn.get(from) ?? colour(from, finish);
        worn.set(from, to);
      }
      pixels[i] = to;
    }
    g.putImageData(cut, x, y);
  }
  return canvas.transferToImageBitmap();
}

/** The boxes of the sheet that hold the gun itself, and not the arms, a glass sight or what burns at the muzzle. */
function ownBoxes({ at, views, ready }: Gun) {
  const cels = views.flatMap(({ held, aim, shot, poses }) => [held, aim, ...shot.flat(), ...poses]);
  const boxes = [...new Set(cels.flatMap((cel) => (cel ? [cel[0]] : [])))].map((tile) => at[tile]!);
  for (const [tile, [x, y]] of Object.entries(ready ?? {})) {
    const [, , w, h] = at[Number(tile)]!;
    boxes.push([x, y, 2 * w, 2 * h]);
  }
  return boxes;
}

// Serialize decodes so rapidly cycling through a locker cannot leave a stale sheet attached, or decode every weapon in
// parallel on a phone. One that fails is tried again after a pause, the gun left undrawn until it decodes.
let requested: Chosen = { weapon: '', finish: undefined },
  decoding = false,
  retryAt = 0;
// The prepared fittings belong to these exact view objects. Reloading an atlas under
// the same weapon name invalidates their keys along with the tile coordinates.
function ready() {
  if (!active || active.weapon !== requested.weapon || active.at !== atlas?.[requested.weapon]?.at) return false;
  if (active.finish === requested.finish) return true;
  // All moving finishes use the unmodified weapon sheet and identical masks.
  // Keep the gun drawn when cycling paints, even if the choice changed during decode.
  const { finish } = requested;
  if (!isMovingSkin(finish) || !isMovingSkin(active.finish)) return false;
  for (const film of active.ready?.films?.values() ?? []) film.finish = finish;
  for (const plate of active.optics.values()) if (plate.film) plate.film.finish = finish;
  active.finish = finish;
  return true;
}
async function decode(art: GunAtlas) {
  decoding = true;
  try {
    while (art === atlas && !ready()) {
      const { weapon, finish } = requested,
        gun = art[weapon]!;
      active?.sheet.close();
      active = undefined;
      const [plain, film] = await Promise.all([image(gun.sheet), openRelief(gun.relief)]);
      // Animated coatings use the original masked surfaces and leave the sheet intact.
      const sheet = finish && !isMovingSkin(finish) ? coat(plain, ownBoxes(gun), finish) : plain;
      const fine = await prepareReady(sheet, gun, finish, plain, weapon, film);
      if (plain !== sheet) plain.close();
      const optics = new Map<Firearm, OpticPlate>();
      for (const [i, view] of gun.views.entries()) {
        const plan = sightFor(weapon, view, i === 0);
        const plate = plan && prepareOptic(sheet, gun, view, plan, finish);
        if (plate) optics.set(view, plate);
      }
      active = { weapon, finish, sheet, at: gun.at, optics, ready: fine };
    }
  } finally {
    decoding = false;
  }
}
/** An offline field study owns a fresh worker with one staged gun and no inventory screen. */
export async function primeFirearm(data: GunAtlas, weapon: string, finish?: WeaponSkin) {
  if (atlas || decoding || !data[weapon]?.views[0]) throw new Error('Expected a fresh worker with its field weapon');
  atlas = data;
  requested = { weapon, finish };
  await decode(data);
  return data[weapon].views[0];
}

/** The gun's view for the sight, once its sheet is decoded in `finish`. */
export function selectView(weapon: string, sight: number, finish?: WeaponSkin) {
  const view = lookup(weapon, sight);
  if (!atlas || !view) return;
  requested = { weapon, finish };
  if (ready()) return view;
  if (!decoding && performance.now() >= retryAt)
    void decode(atlas).catch((cause: unknown) => {
      retryAt = performance.now() + retryMs;
      console.warn('Could not decode ' + weapon + ' firearm sheet:', cause);
    });
  return undefined;
}
