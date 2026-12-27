// The guns in the hand, drawn in code by tools/guns and baked by its mission.cjs: one sheet of tiles for each gun, and
// a view of it for each sight. Only the chosen gun's sheet is decoded.
import { prepareReflex, type Reflex } from './reflex.ts';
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
  /** The pixels of a glass sight, which keeps the finish it came with under any skin. */
  optic?: Layer;
  /** A Jovian gun's charge strip, `[texel, level, colour]` in turn: a level under a texel's own puts it out. The
   *  resting picture first, then a turned gun's exposures, whose blended edges can hold a texel with no colour. */
  fluid?: Pair<readonly (readonly (number | null)[])[]>;
  /** Half the width and height of a sniper scope's glass and its corners' radius, in pixels of the cel. */
  glass?: readonly [number, number, number];
}
interface Gun {
  sheet: string;
  at: readonly (readonly [number, number, number, number])[];
  views: readonly Firearm[];
}
export type GunAtlas = Record<string, Gun>;

const image = (encoded: string) => {
  const bytes = atob(encoded);
  const picture = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) picture[i] = bytes.charCodeAt(i);
  return createImageBitmap(new Blob([picture]));
};
const icons = new Map<Firearm, { full: ImageBitmap; small: ImageBitmap }>();
let atlas: GunAtlas | undefined;
/** The chosen gun's sheet, once it is decoded. */
export let active: { weapon: string; sheet: ImageBitmap; at: Gun['at']; reflex: Reflex } | undefined;

export function lookup(weapon: string, sight: number): Firearm | undefined {
  const views = atlas?.[weapon]?.views;
  return views?.[sight] ?? views?.[0];
}
export function firearmIcon(weapon: string, sight: number, small = false): ImageBitmap | undefined {
  const view = lookup(weapon, sight);
  const icon = view && icons.get(view);
  return small ? icon?.small : icon?.full;
}

export async function loadFirearms() {
  const data = await artTable<GunAtlas>('mission/arms/firearms');
  await Promise.all(
    Object.values(data)
      .flatMap((gun) => gun.views)
      .map(async (view) => {
        const [full, small] = await Promise.all([image(view.icon), image(view.icon64)]);
        icons.set(view, { full, small });
      }),
  );
  atlas = data;
}

// Serialize decodes so rapidly cycling through a locker cannot leave a stale sheet attached, or decode every weapon in
// parallel on a phone. One that fails is tried again after a pause, the gun left undrawn until it decodes.
let requested = '',
  decoding = false,
  retryAt = 0;
async function decode(art: GunAtlas) {
  decoding = true;
  try {
    while (requested !== active?.weapon) {
      const weapon = requested,
        gun = art[weapon]!;
      active?.sheet.close();
      active = undefined;
      const sheet = await image(gun.sheet);
      active = { weapon, sheet, at: gun.at, reflex: prepareReflex(sheet, gun) };
    }
  } finally {
    decoding = false;
  }
}
export function selectView(weapon: string, sight: number) {
  const view = lookup(weapon, sight);
  if (!atlas || !view) return;
  requested = weapon;
  if (active?.weapon === weapon) return view;
  if (!decoding && performance.now() >= retryAt)
    void decode(atlas).catch((cause: unknown) => {
      retryAt = performance.now() + retryMs;
      console.warn('Could not decode ' + weapon + ' firearm sheet:', cause);
    });
  return undefined;
}
