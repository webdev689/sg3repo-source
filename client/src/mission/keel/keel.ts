// The Keel, The Hollow Orbit's ship scenes: the account screen's ship, the close broadside, and the deck
// the meeting and the orbit play on (`src/deck.js`, the tail of ChatGPT's vendored Keel Yard in `assets/keel.js`).
// The deck and the hull come from the art; both atlases are painted here, on the game's thread, and each picture is
// drawn with WebGPU into a texture the caller gives.
import type { Stamps } from '../../gpu/gpuTimer.ts';
import { artAt, type ArtName } from '../../platform/art.ts';
import { liveryOf } from '../../platform/liveries.ts';
import { vesselName } from '../../platform/vesselName.ts';
import { crossing } from './crossing.ts';
import { adaptMaterials } from './adapter.ts';
import { type DeckCamera, type Group, inflate, joinedDeck, look, widened } from './frame.ts';
import { paper, rgb } from './ink.ts';
import { drawSheet, type Index, makeMaterials, type Materials } from './pixels.ts';
import { type Draw, gpuRenderer, type Ship } from './renderer.ts';

/** A ship's parts besides its vertices, as `assets/keel.js` carries them. */
interface Parts {
  ext: boolean;
  name: string;
  fields: readonly string[];
  groups: Group[];
  blocks?: readonly { x: number; z: number; w: number; d: number }[];
  atlas: Index & { seed: number; wear: number };
}

/** A ship ready to draw: its parts, its vertices and its painted atlas. */
type Scene = Parts & Ship & { palette: string };
interface Registry {
  readonly intro?: { readonly vessel: string; readonly livery: number };
}

/** A camera of the game's: its eye, yaw and pitch, and its vertical field of view, radians. */
export interface Camera {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  fov: number;
}

const keelRecipe = { version: 1, replace: { floor: 'deck', wall: 'wall', grate: 'grate', hazard: 'lip' } };
const makeKeel = adaptMaterials(makeMaterials, keelRecipe);
// A new registry changes the pigments and lettering, never the deck footprint or installed modules.
const state = { bays: 1, drives: 1, bridge: 1 };

let inside: Scene | undefined, exterior: Scene | undefined, draw: Draw | undefined;

/** Same deck furniture footprints as the room's deck_blocks.rs, already loaded with the mesh. */
export function deckBlocks() {
  return inside?.blocks ?? [];
}

/** The ship `name` of the art: its parts and its vertices, unzipped. */
async function unpack(name: 'deck' | 'hull'): Promise<Parts & Pick<Ship, 'buffer'>> {
  const fetched = async (art: ArtName) => {
    const response = await fetch(artAt(art));
    if (!response.ok || !response.body) throw Error(`Could not restore the Keel's ${art}: ${response.status}`);
    return response;
  };
  const [parts, buffer] = await Promise.all([
    fetched(`mission/keel/${name}-parts`).then((response) => response.json() as Promise<Parts>),
    fetched(`mission/keel/${name}`).then((response) => inflate(response.body!)),
  ]);
  return { ...parts, buffer };
}

function painted(materials: Materials, index: Index) {
  const c = drawSheet(materials, index);
  return paper(c).getImageData(0, 0, c.width, c.height);
}

/** The round bridge shades its trim with the livery's paint rather than from the atlas. */
const paintOf = (materials: Materials) => rgb(materials.colors['paint']!).map((channel) => channel / 255);

function paintScene(scene: Parts & Pick<Ship, 'buffer'>): Scene {
  const { seed, wear, tiles } = scene.atlas;
  const palette = 'steel';
  const materials = makeKeel(seed, palette, scene.name, scene.ext, wear, {}, tiles);
  return { ...scene, palette, paint: paintOf(materials), texture: painted(materials, scene.atlas) };
}

// A keystroke repaints only two small engravings. A palette change also
// updates the atlas’s pigment fields and signs. Structural steel stays in its yard finish.
// Keep the original vertex buffer, atlas and bindings throughout the preview.
function fitted(scene: Scene, registry?: Registry): Scene {
  const name = vesselName(registry?.intro).toUpperCase();
  const { palette } = liveryOf(registry?.intro?.livery);
  if (scene.name === name && scene.palette === palette) return scene;
  const { tiles, seed, wear } = scene.atlas;
  const changed = (key: string) =>
    key === 'screenShip' || key.startsWith('label_') || (palette !== scene.palette && scene.fields.includes(key));
  const entries = Object.entries(tiles).filter(([key]) => changed(key));
  const materials = makeKeel(seed, palette, name, scene.ext, wear, {}, Object.fromEntries(entries));
  const updates = entries.map(([key, { x, y, w, h }]) => ({
    x: x - 2,
    y: y - 2,
    image: painted(materials, { size: [w + 4, h + 4], tiles: { [key]: { x: 2, y: 2, w, h } } }),
  }));
  return { ...scene, palette, name, paint: paintOf(materials), updates };
}

/** The ships drawn with `draw`. */
function drawn(): [Scene, Scene, Draw] {
  if (!inside || !exterior || !draw) throw Error('The Keel is drawn only once it is prepared');
  return [inside, exterior, draw];
}

/** The Keel's scenes. `show` and `ship` draw a picture of the size of the texture they are given, 768 by 432 as the
 *  reference draws it, seeing more at the sides where it is wider and more above and below where it is narrower,
 *  premultiplied by its alpha: the ship's is clear around the hull but for the glow, the deck's is opaque. */
export const Keel = {
  /** Loads the deck and the hull, paints their atlases and readies the renderer on `device`, its
   *  pictures drawn into textures of `format`, each pass timed by `stamps`. */
  async prepare(device: GPUDevice, format: GPUTextureFormat, stamps: Stamps): Promise<void> {
    const [deck, hull] = await Promise.all([unpack('deck'), unpack('hull')]);
    const map = deck.atlas.tiles['screenMap'];
    if (!map) throw new Error('The vessel has no galaxy table pane');
    draw = await gpuRenderer(device, format, map, stamps);
    inside = paintScene(joinedDeck(deck));
    exterior = paintScene(hull);
  },

  /** Draws the deck from the game's camera `c` into `target`, with the pilot's current orbit. */
  show(c: Camera, t: number, target: GPUTexture, planet: string, profile?: Registry): void {
    const [deck, , paint] = drawn();
    const wide = (2 * Math.atan((Math.tan(c.fov * 0.5) * 16) / 9) * 180) / Math.PI;
    const hfov = widened(wide, target.width, target.height);
    inside = fitted(deck, profile);
    paint(
      inside,
      { eye: [c.x, c.y, c.z], yaw: c.yaw, pitch: c.pitch, hfov, orbit: { time: t, planet } },
      state,
      target,
    );
  },

  cross(time: number, target: GPUTexture, profile?: Registry): void {
    const [, hull, paint] = drawn();
    exterior = fitted(hull, profile);
    paint(exterior, crossing(time, target.width / target.height), state, target);
  },

  /** The registry leaves the right side clear for the form. The same lens
   * settles over 1.2 s, or shows its final position immediately in steady mode. */
  ship(age: number, target: GPUTexture, profile?: Registry, commission = false): void {
    const [, hull, paint] = drawn();
    exterior = fitted(hull, profile);
    const remaining = commission ? Math.max(0, 1 - age / 1.2) ** 3 : 0;
    const cam: DeckCamera = look({
      eye: [-14 - remaining * 3, 6.5 + remaining * 1.5, 15],
      target: [commission ? -1.7 : 0.4, 0, 0],
      hfov: widened(51, target.width, target.height),
    });
    if (commission) cam.preview = true;
    paint(exterior, cam, state, target);
  },
};
