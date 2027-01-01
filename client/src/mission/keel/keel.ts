import { patch, hullFor } from '../../platform/unionWear.ts';
import type { Sigil } from '../../../../shared/union/types.ts';
// The Keel, The Hollow Orbit's ship scenes: the account screen's ship, the close broadside, and the deck
// the meeting and the orbit play on (`src/deck.js`, the tail of ChatGPT's vendored Keel Yard in `assets/keel.js`).
// The deck and the hull come from the art; both atlases are painted here, on the game's thread, and each picture is
// drawn with WebGPU into a texture the caller gives.
import type { Orbit } from '../../gpu/bridge.ts';
import type { CourtFigure } from '../../gpu/courtFigures.ts';
import type { Stamps } from '../../gpu/gpuTimer.ts';
import type { Overhead } from '../render/g.ts';
import { worldAtlas } from '../../gpu/conquestAtlas.ts';
import { hangarOf, parkedIn } from '../../../../shared/crew/hangar.ts';
import { factions } from '../../../../shared/crew/portrait.ts';
import type { RecruitFaction } from '../../../../shared/crew/recruitRoster.ts';
import { artTable, inflated } from '../fetch.ts';
import { insignia } from '../insignia.ts';
import { markings, type Pattern } from './markings.ts';
import { liveryOf, patternOf } from '../../platform/liveries.ts';
import { interiorOf } from '../../platform/interiors.ts';
import { tiersOf } from '../../platform/vesselModules.ts';
import { vesselName } from '../../platform/vesselName.ts';
import { crossing } from './crossing.ts';
import { BRIDGE_GUTTER, bridgeSteel, coated, cut, DECK_GUTTER, guttered, steels } from './interior.ts';
import { deckLight, polishedDeck } from './deckLight.ts';
import { built, deckFittings, emptied, fitOut } from './fittings.ts';
import type { Gaps } from './pressureDoors.ts';
import { deckPieces } from './hangarPieces.ts';
import { flagship } from './flagship.ts';
import { hullPieces } from './hullPieces.ts';
import { HANGAR, SPACE } from './kit.ts';
import { adaptMaterials } from './adapter.ts';
import { aloft, type Aloft } from './aloft.ts';
import { type DeckCamera, type Group, joinedDeck, look, widened } from './frame.ts';
import { paper, rgb } from './ink.ts';
import { drawSheet, type Index, makeMaterials, type Materials } from './pixels.ts';
import { type Neighbour, REACH, sitting } from './hullPictures.ts';
import type { Neighbours } from './neighbours.ts';
import { Parked } from './parked.ts';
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
type Scene = Parts &
  Ship & {
    mark?: string;
    palette: string;
    pattern: Pattern;
    pledge: RecruitFaction | null;
    modules: number;
    interior: number;
  };
export interface Registry {
  /** The Union mark on the hull, null for none; absent, the player's own. */
  readonly unionSigil?: Sigil | null;
  readonly pledge?: RecruitFaction | null;
  readonly intro?: {
    readonly vessel: string;
    readonly livery: number;
    readonly modules?: number;
    /** The coat on the steel inside (`platform/interiors.ts`). */
    readonly interior?: number;
    /** The ranks of its ordnance, whose vehicles stand in the hangar; or, of a leader's vessel, the hangar itself. */
    readonly ordnance?: unknown;
    readonly hangar?: number;
  };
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

/** Who else is on the deck, as the camera sees them on a picture of that shape. */
export type Aboard = (c: Camera, aspect: number) => { figures: readonly CourtFigure[]; gaps: Gaps };

const makeKeel = adaptMaterials(makeMaterials, { floor: 'deck', wall: 'wall', grate: 'grate', hazard: 'lip' });

let badges: Awaited<ReturnType<typeof insignia>> = [];
let carrier: { source: Scene; image: ImageData } | undefined;
let inside: Scene | undefined, exterior: Scene | undefined, draw: Draw | undefined, sky: Neighbours | undefined;
let gpu: GPUDevice | undefined;
/** The other players' vessels around the planet, for the deck's windows. */
let others: readonly Neighbour[] = [];
/** How much of the deck's windows the streaks of a vessel under way have, 0 to 1. */
let streaks = 0;
let war: Orbit['war'];
let skyTime: number | undefined;
const parked = new Parked();

/** Same deck furniture footprints as the room's deck_blocks.rs, already loaded with the mesh. */
export function deckBlocks() {
  return inside?.blocks ?? [];
}

/** The ship `name` of the art: its parts and its vertices, unzipped. */
async function unpack(name: 'deck' | 'hull'): Promise<Parts & Pick<Ship, 'buffer'>> {
  const [parts, buffer] = await Promise.all([
    artTable<Parts>(`mission/keel/${name}-parts`),
    inflated(`mission/keel/${name}`, 'gzip'),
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
  const materials = makeKeel(seed, palette, scene.name, scene.ext, wear, tiersOf(), tiles);
  if (!scene.ext) {
    deckLight(scene, materials.colors);
    polishedDeck(scene);
  }
  return {
    ...scene,
    palette,
    pattern: 'yard',
    pledge: null,
    modules: 0,
    interior: 0,
    lamps: interiorOf().light,
    paint: paintOf(materials),
    texture: painted(materials, scene.atlas),
  };
}

// An absent override means the active slot. Guests and other vessels pass
// their own mark or explicit null, independent of the commander's callsign.
export function vesselSigil(registry?: Registry) {
  return registry?.unionSigil === null ? undefined : (registry?.unionSigil ?? hullFor());
}

// A keystroke repaints only two small engravings. A palette change also
// updates the atlas’s pigment fields and signs. Structural steel stays in its yard finish.
// Keep the original vertex buffer, atlas and bindings throughout the preview.
// The steel inside is never the paint's: it takes the coat the commander chose for it.
function fitted(scene: Scene, registry?: Registry): Scene {
  const name = vesselName(registry?.intro).toUpperCase();
  const { palette } = liveryOf(registry?.intro?.livery);
  const pattern = scene.ext ? patternOf(registry?.intro?.livery).id : 'yard';
  const pledge = registry?.pledge ?? null;
  const modules = registry?.intro?.modules ?? 0;
  const paintChanged = palette !== scene.palette;
  const interior = scene.ext ? 0 : (registry?.intro?.interior ?? 0);
  const sigil = vesselSigil(registry);
  const mark = sigil ? JSON.stringify(sigil) : '';
  const markingsChanged =
    (scene.mark ?? '') !== mark || scene.pattern !== pattern || scene.pledge !== pledge || paintChanged;
  if (scene.name === name && scene.modules === modules && scene.interior === interior && !markingsChanged) return scene;
  const emblem = pledge ? badges[factions.indexOf(pledge)] : null;
  const { tiles, seed, wear } = scene.atlas;
  const changed = (key: string) =>
    key === 'screenShip' ||
    (key.startsWith('label_') && (scene.name !== name || !scene.ext)) ||
    (paintChanged && scene.fields.includes(key) && (scene.ext || !(key in steels)));
  const entries = Object.entries(tiles).filter(([key]) => changed(key));
  const materials = makeKeel(seed, palette, name, scene.ext, wear, tiersOf(modules), Object.fromEntries(entries));
  const schematic = materials.tiles['screenShip'];
  if (emblem && schematic) paper(schematic.canvas).drawImage(emblem, 225, 20, 20, 20);
  if (sigil && schematic) patch(paper(schematic.canvas), sigil, 200, 20, 20);
  const updates = entries.map(([key, { x, y, w, h }]) => ({
    x: x - 2,
    y: y - 2,
    image: painted(materials, { size: [w + 4, h + 4], tiles: { [key]: { x: 2, y: 2, w, h } } }),
  }));
  if (scene.ext && markingsChanged) updates.push(markings(materials.colors, pattern, emblem, sigil));
  // Keep the CPU sheet current. The yard consumes its dirty rectangles on the GPU,
  // but an arrival can be the next view or the first thing drawn after a reload.
  if (scene.ext) {
    for (const { x, y, image } of updates) {
      const row = image.width * 4;
      for (let i = 0; i < image.height; i++) {
        scene.texture.data.set(image.data.subarray(i * row, (i + 1) * row), ((y + i) * scene.texture.width + x) * 4);
      }
    }
  }
  if (scene.updates) updates.unshift(...scene.updates);
  const fresh = {
    ...scene,
    mark,
    palette,
    name,
    pattern,
    pledge,
    modules,
    interior,
    paint: paintOf(materials),
    updates,
  };
  if (scene.interior === interior) return fresh;
  const { data, width } = scene.texture;
  const coats = Object.keys(steels).flatMap((key) => {
    const slot = tiles[key];
    return slot ? [{ key, slot, tile: coated(cut(data, width, slot), slot.w, key, interior) }] : [];
  });
  for (const { slot, tile } of coats)
    updates.push({
      x: slot.x - DECK_GUTTER,
      y: slot.y - DECK_GUTTER,
      image: guttered(tile, slot.w, slot.h, DECK_GUTTER),
    });
  const bridge = coats.flatMap(({ key, slot, tile }) => {
    const at = bridgeSteel[key];
    const image = () => guttered(tile, slot.w, slot.h, BRIDGE_GUTTER);
    return at ? [{ x: at[0] - BRIDGE_GUTTER, y: at[1] - BRIDGE_GUTTER, image: image() }] : [];
  });
  return { ...fresh, lamps: interiorOf(interior).light, bridge };
}

/** The ships drawn with `draw`. */
function drawn(): [Scene, Scene, Draw] {
  if (!inside || !exterior || !draw) throw Error('The Keel is drawn only once it is prepared');
  return [inside, exterior, draw];
}

/** The degrees across a 16∶9 picture `fov` radians high. */
const across = (fov: number) => (2 * Math.atan((Math.tan(fov * 0.5) * 16) / 9) * 180) / Math.PI;

/** How many times as long as a picture took to draw a mission goes on before the next, so none is felt in a fight. */
const MISSION_RESTS = 10;

/** Has the nearest of `ships` that lacks its picture drawn, as `HullPictures` rests between two. */
function picture(ships: readonly Neighbour[], rests = 0): void {
  sky?.pictures.sit(
    ships,
    (ship, into) => {
      const [, hull, paint] = drawn();
      if (ship.capital !== undefined) {
        paint(flagship(factions.indexOf(ship.capital), ship.paint, ship.unionSigil), sitting(ship), {}, into);
        return;
      }
      const { vessel, livery, modules, pledge } = ship;
      exterior = fitted(hull, { intro: { vessel, livery, modules }, pledge, unionSigil: ship.unionSigil ?? null });
      paint(exterior, sitting(ship), tiersOf(modules), into);
    },
    rests,
  );
}

/** The Keel's scenes. `show` and `ship` draw a picture of the size of the texture they are given, 768 by 432 as the
 *  reference draws it, seeing more at the sides where it is wider and more above and below where it is narrower,
 *  premultiplied by its alpha: the ship's is clear around the hull but for the glow, the deck's is opaque. */
export const Keel = {
  /** Loads the deck and the hull, paints their atlases and readies the renderer on `device`, its
   *  pictures drawn into textures of `format`, each pass timed by `stamps`. */
  async prepare(device: GPUDevice, format: GPUTextureFormat, stamps: Stamps): Promise<void> {
    // The renderer's largest picture needs nothing of the deck, so it comes beside it. The renderer asks again for
    // one that failed.
    worldAtlas(device).catch(() => undefined);
    const [deck, hull, marks] = await Promise.all([unpack('deck'), unpack('hull'), insignia()]);
    badges = marks;
    gpu = device;
    carrier = undefined;
    const map = deck.atlas.tiles['screenMap'];
    if (!map) throw new Error('The vessel has no galaxy table pane');
    ({ draw, neighbours: sky } = await gpuRenderer(device, format, map, stamps));
    inside = paintScene(emptied(built(fitOut(joinedDeck(deck), deckFittings), deckPieces, HANGAR)));
    exterior = paintScene(built(hull, hullPieces, SPACE));
  },

  /** One immutable snapshot per fit, even when the yard has already drawn the ship. */
  hullAtlas(registry?: Registry): ImageData {
    const [, hull] = drawn();
    exterior = fitted(hull, registry);
    if (carrier?.source !== exterior) {
      const { data, width, height } = exterior.texture;
      carrier = { source: exterior, image: new ImageData(data.slice(), width, height) };
    }
    return carrier.image;
  },

  /** Has the deck's windows show `ships` from now on, and answers which of them the last picture showed, by id. */
  around(ships: readonly Neighbour[]): ReadonlySet<string> {
    others = ships;
    const visible = new Set<string>();
    if (sky) for (const ship of ships) if (sky.seen.has(ship.id) && sky.pictures.of(ship)) visible.add(ship.id);
    return visible;
  },

  /** `ships` as a mission's sky shows them, each once its picture is drawn. */
  overhead(ships: readonly Neighbour[]): Overhead[] {
    picture(ships, MISSION_RESTS);
    return ships.flatMap((ship) => {
      const view = sky?.pictures.of(ship);
      return view ? { at: ship.at, half: REACH, picture: view } : [];
    });
  },

  /** Has the deck's windows show `share` of the vessel under way from now on, 0 to 1. */
  warp(share: number, report?: Orbit['war'], seconds?: number): void {
    skyTime = seconds;
    streaks = share;
    war = report;
  },

  /** Draws the deck from the game's camera `c` into `target`, with the pilot's current orbit, the vessels in it and who
   *  else is aboard. `wound` is how hard the Axis's strike burns on the planet, 0 to 1. */
  show(
    c: Camera,
    t: number,
    target: GPUTexture,
    planet: string,
    profile?: Registry,
    aboard?: Aboard,
    wound = 0,
    projection = 0,
  ): void {
    const [deck, , paint] = drawn();
    picture(others);
    const hfov = widened(across(c.fov), target.width, target.height);
    inside = fitted(deck, profile);
    const company = aboard?.(c, target.width / target.height);
    const hangar = profile?.intro?.hangar ?? hangarOf(profile?.intro?.ordnance);
    const { panther, meerkat, mastiff } = parkedIn(hangar);
    paint(
      inside,
      {
        eye: [c.x, c.y, c.z],
        yaw: c.yaw,
        pitch: c.pitch,
        hfov,
        ...(company && { gaps: company.gaps }),
        orbit: { time: t, planet, streaks, wound, war, skyTime, projection },
      },
      {
        ...tiersOf(inside.modules),
        starboard: panther || mastiff ? 1 : 0,
        port: meerkat || (panther && mastiff) ? 1 : 0,
      },
      target,
      company?.figures,
      others,
      parked.of(hangar, liveryOf(profile?.intro?.livery)),
    );
  },

  /** The vessel from the game's camera `c`, over the planet it orbits; `wound` as `show` takes it. */
  over(c: Camera, t: number, target: GPUTexture, planet: string, wound: number, profile?: Registry): void {
    const [, hull, paint] = drawn();
    exterior = fitted(hull, profile);
    const hfov = widened(across(c.fov), target.width, target.height);
    const lens = { eye: [c.x, c.y, c.z] as const, yaw: c.yaw, pitch: c.pitch, hfov };
    paint(exterior, { ...lens, orbit: { time: t, planet, wound } }, tiersOf(exterior.modules), target);
  },

  /** The hull as the large screen's window looks at it. */
  inspect(camera: DeckCamera, target: GPUTexture, profile: Registry): void {
    const [, hull, paint] = drawn();
    exterior = fitted(hull, profile);
    paint(exterior, camera, tiersOf(exterior.modules), target);
  },

  /** The hull as it hangs over the ground, with its lit ports, for a mission's sky. */
  async aloft(profile: Registry): Promise<Aloft> {
    const [, hull] = drawn();
    exterior = fitted(hull, profile);
    return aloft(gpu!, exterior, tiersOf(exterior.modules));
  },

  cross(time: number, target: GPUTexture, profile?: Registry): void {
    const [, hull, paint] = drawn();
    exterior = fitted(hull, profile);
    paint(exterior, crossing(time, target.width / target.height), tiersOf(exterior.modules), target);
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
    paint(exterior, cam, tiersOf(exterior.modules), target);
  },
};
