// The world's drawing calls, as The Hollow Orbit's renderer gives them to everything it draws: the wreck, Raum, the
// hostiles, the arms and the mission's effects all build their geometry through these, the same calls in the same
// order as ChatGPT's build makes them, and the WebGPU renderer draws what they built.

import type { FieldSun } from './fieldSun.ts';
import type { Daylight } from './daylight.ts';
import type { StrikeLayer, Went } from './strikeLayer.ts';

/** A point in the world, metres: x east, y up, z south. */
export type Point = readonly [number, number, number];

/** A colour as the reference names one: `'#rrggbb'`, or the same as a number. */
export type Colour = string | number;
export type FlashKind = 'player' | 'muzzle' | 'blast' | 'lattice';

/** A corner of open ground: its colour already lit, how much bare rock shows, 0 none to 1 a cliff, and how squarely it
 *  faces the sun, 0 to 1. Below 0 the slope tells how near to level the ground is, which water needs to lie on it. */
export interface Soil {
  readonly light: readonly [number, number, number];
  readonly slope: number;
  /** Wet hollow at this corner of the height field, 0 dry to 1 ponded. */
  readonly puddle?: number;
  readonly sun: number;
}

/** A picture a tile or a sprite shows: one texture each, drawn with nearest sampling, its top row at v=0. */
export type Picture = OffscreenCanvas;

/** Local triangles, eight floats per vertex: xyz, RGB multiplier, UV.
 *  Reuse a part by identity so all its poses share one GPU buffer. */
export interface Model {
  readonly texture: Picture;
  readonly vertices: Float32Array;
  /** An articulated surface reuses one buffer. Update its revision once before drawing its new pose.
   * Its conservative local bounds include every stance. Other models remain immutable. */
  readonly stream?: { readonly low: Point; readonly high: Point; revision: number };
}

/** How far gone each side of a driven vehicle is, how dirty it is, which vehicle it is and which part (`WORN`). */
export type Wear = readonly [
  ...sides: readonly [front: number, right: number, rear: number, left: number],
  dirt: number,
  vehicle: number,
  part: number,
];

/** The camera a frame is drawn from. `fov` is vertical, radians (`EYE_FOV` when absent). `vault` is the vault's tint,
 *  `[rise, emit, surge]`, absent outside the vault's reveal. */
export interface Camera {
  /** Only the matching vehicle is seen from this gun station or through this cabin's glass. */
  gunner?: number;
  /** Pilot preference for inertial travel of the gun in the mount. */
  mountMotion?: number;
  cabin?: number;
  economy?: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** How far it leans to its right, radians. */
  roll?: number;
  /** The way the player looks, yaw and pitch, where their hands turn the picture off it. */
  look?: readonly [number, number];
  fov?: number;
  /** Shoulder lens convergence point in world metres. */
  focus?: Point;
  skyTime?: number;
  /** Optional rendering budget. The full field uses tier 2. */
  visualTier?: 0 | 1 | 2;
  /** A solid roof shields the eye. Only set where the scene knows the actual occupied space. */
  sheltered?: boolean;
  /** Optional local clock for a generated outdoor field. */
  solar?: FieldSun;
  /** Hold plant motion without pausing weather, light, combat or the rest of the sky clock. */
  steadyLeaves?: boolean;
  /** Active ground contact (metres) and bend radius. Independent of a chase camera's orbit. */
  wake?: readonly [number, number, number, number];
  /** The mine has its own fixtures and no light from Raum's wreck. */
  gallery?: boolean;
  /** The short training gallery occupies the same Z range as the ship's final conduit. */
  drill?: boolean;
  /** Combustion haze from a battle. Never reduces the view distance. */
  soot?: number;
  /** Set only for generated outdoor operations. Fog distance is independent of the clipping plane. */
  atmosphere?: {
    haze: Colour;
    zenith: Colour;
    visibility: number;
    front: number;
    water: Colour;
    daylight?: Daylight;
    strata?: Point;
    sunKey?: string;
    terrainKey?: string;
    /** Slopes along X and Z, reciprocal bed spacing and local phase. */
    bedding?: readonly [number, number, number, number];
    /** Wind direction in XZ and phase of the travelling front, with a fixed survey override. */
    weather?: {
      wave: Point;
      climate: number;
      fixed: boolean;
      lightning: number;
      bolt?: readonly [number, number];
      residue?: number;
      patina?: number;
    };
    moons: readonly { direction: Point; radius: number; seed: number }[];
  };
  vault?: readonly [number, number, number];
  /** What a scope keeps in focus, in the screen's pixels: half its width and its height from the middle, its corners'
   *  radius, and that of the blur outside it. */
  glass?: readonly [number, number, number, number];
}

/** A world point on the screen: its pixel, its depth along the view and its scale `k`, pixels a metre. */
export interface Projected {
  x: number;
  y: number;
  depth: number;
  k: number;
}

/** The ground under a picture as the eye sees it: its height, how far it rises with each metre toward the eye, and for
 *  a picture that lies on it how far it rises with each metre to the right. */
export interface Bed {
  readonly y: number;
  readonly toward: number;
  readonly across?: number;
  /** Crop at this height on a thin load-bearing floor. Lower pixels would hang into the room below. */
  readonly trim?: boolean;
}

/** Where a batch is drawn: into the sun's shadow map, into the view, or into both. */
export type Usage = 'light' | 'visible' | 'both';

/** The renderer's calls. Everything between `begin` and `end` is one frame; `cache` builds its batch once, by key,
 *  and draws it on each frame that names it. */
export interface G {
  /** The camera of the frame being drawn. */
  cam: Camera;
  viewport?(): readonly [number, number];
  /** Starts a frame from `cam`, outdoors (Raum's sky and fog) or in. */
  begin(cam: Camera, exterior: boolean): void;
  /** Where a world point falls on the screen. */
  project(x: number, y: number, z: number): Projected;
  /** One point light. The last fixture competes with the most prominent combat flash. */
  light(x: number, y: number, z: number, color: Colour, energy: number, range: number, kind?: FlashKind): void;
  /** RGB reaching the hands from this frame's winning light, excluding the player's own flash. */
  readonly spill?: Point;
  /** Uploads `canvas` again before it is next drawn: its pixels changed. */
  dirty(canvas: Picture): void;
  /** Draws the batch `key`, built by `draw` the first time. A different revision replaces
   * the key's GPU geometry, as for a shell crater. Use one revision per key each frame. An
   * unseen batch is built and drawn nowhere, to be there when it comes into view. */
  cache(key: string, draw: () => void, revision?: string, usage?: Usage | 'unseen'): void;
  /** Place a model by the world directions of its three local axes, translation and RGB multiplier, and as `wear`
   *  has left it. */
  model(mesh: Model, x: Point, y: Point, z: Point, origin: Point, tint: Point, wear?: Wear): void;
  /** For a loose chip only, how far its peak r settles into the earth at the end of the detail range. */
  tri(p: Point, q: Point, r: Point, color: Colour, settle?: number): void;
  quad(p: Point, q: Point, r: Point, s: Point, color: Colour): void;
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: Colour,
    ry?: number,
    rx?: number,
    rz?: number,
  ): void;
  rod(p: Point, q: Point, r: number, color: Colour, sides?: number): void;
  /** An optional normalised texture rectangle keeps many animated cells or terrain pieces in one batch. */
  tile(
    canvas: Picture,
    p: Point,
    q: Point,
    r: Point,
    s: Point,
    uv?: readonly [number, number, number, number],
    /** Positive virtual distance behind an upright observation window. UV then gives metres from the horizon centre. */
    beyond?: number,
  ): void;
  /** A billboard `w`×`h` standing at its foot; with `deck`, the strip below the deck's height is drawn at the depth
   *  where the eye's ray meets the deck, so claws reaching toward the camera stay in front of the floor. A `Bed` is a
   *  deck that leans, and what lies on one is laid along it. */
  sprite(
    canvas: Picture,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    deck?: number | Bed,
    /** Foliage can carry an RGB multiplier and a zero-based cell of the ground-cover or tree sheet. */
    sway?:
      | boolean
      | {
          readonly tint: number;
          readonly mirror: boolean;
          readonly cell?: number;
          readonly dx?: number;
          readonly dz?: number;
        },
    /** What a strike did to this body. */
    went?: Went,
    /** Emission inside living Lattice tissue, 0 to 1. */
    heat?: number,
  ): void;
  /** Whether anything is cast. On a mission only what stands still is: a body there has the contact shadow alone. */
  readonly casts?: boolean;
  /** With a UV crop the rig supplies its light-facing view. A full cell
   * uses the visible pose, anchored to its camera-facing feet.
   * A fall also contains red spray and stains that cannot block light. */
  cast(
    canvas: Picture,
    x: number,
    bottom: number,
    z: number,
    w: number,
    h: number,
    uv?: readonly [number, number, number, number] | 'fall',
  ): void;
  /** Soft, depth-tested occlusion under a body. The radii are in metres.
   * An optional native boot strip gives its atlas and pixel pivot, and `rise`
   * how far uneven ground stands over `y` at a point. */
  contact(
    x: number,
    y: number,
    z: number,
    across: number,
    depth: number,
    opacity?: number,
    sole?: readonly [Picture, number, number],
    rise?: (x: number, z: number) => number,
    detail?: 'blade' | 'chip',
  ): void;
  glow(x: number, y: number, z: number, r: number, color: Colour, intensity?: number): void;
  /** Draws the frame. */
  end(): void;
}

/** A vessel's picture in the sky, twice as wide as it is high: its middle from the eye, whose length only says which is
 *  before which, and half its width. */
export interface Overhead {
  readonly at: Point;
  readonly half: number;
  readonly picture: GPUTexture;
}

/** What an outdoor region draws on besides: open ground, its light and slope blended between a triangle's corners. */
export interface FieldG extends G {
  /** The two nearest openings that admit light onto a gallery floor. */
  aperture?(slot: 0 | 1, projection: Float32Array): void;
  /** The vessels in orbit over it, from this frame on. */
  overhead(ships: readonly Overhead[]): void;
  /** What a strike's picture is made of, in a mission. */
  readonly strikes?: StrikeLayer;
  /** The same layer for dust, marks and sparks alone, where no strike touches the ground. It is made the first time it
   *  is asked for, and undefined until then. */
  cards(): StrikeLayer | undefined;
  ground(p: Point, q: Point, r: Point, a: Soil, b: Soil, c: Soil): void;
  /** A triangle of a picture, each corner with its own place on it, 0 to 1 across and down. */
  patch(canvas: Picture, corners: readonly Point[], places: readonly (readonly [number, number])[]): void;
  /** Lets go of all it keeps to draw the mission just left, which the next frame makes again as it needs it. Between
   *  frames only. */
  release(): void;
}
