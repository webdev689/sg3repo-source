// The Keel, The Hollow Orbit's ship scenes: the account screen's ship, the close broadside, and the deck
// the meeting and the orbit play on (`src/deck.js`, the tail of ChatGPT's vendored Keel Yard in `assets/keel.js`).
// The deck and the hull come from the art; both atlases are painted here, on the game's thread, and each picture is
// drawn with WebGPU into a texture the caller gives.
import type { Stamps } from '../../gpu/gpuTimer.ts';
import { artAt, type ArtName } from '../../platform/art.ts';
import { crossing } from './crossing.ts';
import { adaptMaterials } from './adapter.ts';
import { type DeckCamera, type Group, inflate, joinedDeck, look, widened } from './frame.ts';
import { paper, rgb } from './ink.ts';
import { drawSheet, type Index, makeMaterials } from './pixels.ts';
import { type Draw, gpuRenderer, type Ship } from './renderer.ts';

/** A ship's parts besides its vertices, as `assets/keel.js` carries them. */
interface Parts {
  ext: boolean;
  name: string;
  groups: Group[];
  blocks?: readonly { x: number; z: number; w: number; d: number }[];
  atlas: Index & { seed: number; wear: number };
}

/** A ship ready to draw: its parts, its vertices and its painted atlas. */
type Scene = Parts & Ship & { paint: number[] };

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
// The mission's Keel never changes from this fit: steel, the Iron Vow, every module at its higher tier. The seed and
// the wear are the deck atlas's own.
const state = { bays: 1, drives: 1, bridge: 1, faction: 'steel', name: 'IRON VOW', seed: 0, wear: 0 };

let inside: Scene | undefined, exterior: Scene | undefined, draw: Draw | undefined;

/** Same deck furniture footprints as the room's deck_blocks.rs, already loaded with the mesh. */
export function deckBlocks() {
  return inside?.blocks ?? [];
}

/** The ship `name` of the art: its parts and its vertices, unzipped. */
async function unpack(name: 'deck' | 'hull'): Promise<Omit<Scene, 'texture' | 'paint'>> {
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

/** `scene` with its atlas painted from the materials of the Keel's fit. */
function paintScene(scene: Omit<Scene, 'texture' | 'paint'>): Scene {
  const b = scene.atlas;
  const materials = makeKeel(state.seed, state.faction, scene.name, scene.ext, state.wear, {}, b.tiles);
  const paint = rgb(materials.colors['paint']!).map((channel) => channel / 255);
  const c = drawSheet(materials, b);
  return { ...scene, paint, texture: paper(c).getImageData(0, 0, c.width, c.height) };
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
    state.seed = deck.atlas.seed;
    state.wear = deck.atlas.wear;
    const map = deck.atlas.tiles['screenMap'];
    if (!map) throw new Error('The vessel has no galaxy table pane');
    const fitted = paintScene(joinedDeck(deck));
    draw = await gpuRenderer(device, format, map, fitted.paint, stamps);
    inside = fitted;
    exterior = paintScene(hull);
  },

  /** Draws the deck from the game's camera `c` into `target`, with the pilot's current orbit. */
  show(c: Camera, t: number, target: GPUTexture, planet: string): void {
    const [deck, , paint] = drawn();
    const wide = (2 * Math.atan((Math.tan(c.fov * 0.5) * 16) / 9) * 180) / Math.PI;
    const hfov = widened(wide, target.width, target.height);
    paint(deck, { eye: [c.x, c.y, c.z], yaw: c.yaw, pitch: c.pitch, hfov, orbit: { time: t, planet } }, state, target);
  },

  cross(time: number, target: GPUTexture): void {
    const [, hull, paint] = drawn();
    paint(hull, crossing(time, target.width / target.height), state, target);
  },

  /** Draws the ship from outside into `target`; it holds still whatever the time `_t`. */
  ship(_t: number, target: GPUTexture): void {
    const [, hull, paint] = drawn();
    const cam: DeckCamera = look({
      eye: [-14, 6.5, 15],
      target: [0.4, 0, 0],
      hfov: widened(51, target.width, target.height),
    });
    paint(hull, cam, state, target);
  },
};
