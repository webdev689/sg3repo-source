// What a frame of the mission's drawing reads that ChatGPT's build kept in `game.js`'s globals: the run, the player's
// file and settings, the 2D layer and the world's renderer, and how the player is playing. `setFrame` binds them for
// the frame, and every scene module reads them by the names the reference gives them, so each line still reads as
// the line it came from. The run's own questions (`near`, `outside`, `readTag`) are asked here, of the bound run.
import type { Bunker } from '../operations/bunker.ts';
import type { CompanyMembers } from '../../platform/social.ts';
import type { FleetTask } from '../../../../shared/war/fleet.ts';
import type { ExpeditionPlan } from '../operations/expeditionPlan.ts';
import type { GroundChart } from '../operations/groundChart.ts';
import type { Aboard } from '../keel/keel.ts';
import type { Wrist } from '../wrist.ts';
import type { Camera, FieldG } from '../render/g.ts';
import { basis, modelPlanes, zoom } from '../render/geometry.ts';
import type { Prefs, Profile, Run } from '../run.ts';
import type { RoadState } from '../../rules/vehicles.ts';
import { edges, REF_SCREEN, type Edges, type Screen } from './screen.ts';
import { hypot } from './shared.ts';
import { mapStow, orbitalPose } from '../arms/orbitalWrist.ts';
import { stageOf } from '../../platform/introStage.ts';

/** A finger on the touch screen, as `touch.js` keeps one: what it holds (`k`), where it went down and where it is. */
export interface Finger {
  k: string;
  x: number;
  y: number;
  u: number;
  v: number;
}

/** The title film where the 2D layer reads it: the video's state, and its current picture. */
export interface Film {
  readyState: number;
  currentTime: number;
  image: ImageBitmap;
}

/** The 2D layer: the overlay, twice the screen's logical size (1536×864 at 16∶9), drawn in logical pixels through
 *  `setTransform(2,0,0,2,0,0)`, smoothing off. */
export type Ctx = OffscreenCanvasRenderingContext2D;

type Place = { readonly x: number; readonly z: number };

/** A mission's own ground, in place of the wreck and the yard. */
export interface Field {
  readonly shift?: ExpeditionPlan | undefined;
  readonly bunker?: Bunker | undefined;
  /** An optional order on this deployment. A new chart report never changes it after launch. */
  readonly fleetOrder?: FleetTask | undefined;
  /** How high the ground stands, or the deck of a bridge over it where that is no higher than `from`. */
  height(x: number, z: number, from?: number): number;
  /** The colour of its soil where that is turned over, `0xrrggbb`. */
  readonly bed?: number;
  /** What stands on it: its middle, how wide, high and deep it is, and how turned. */
  readonly solids: readonly Readonly<
    Record<'x' | 'y' | 'z' | 'w' | 'h' | 'd' | 'yaw', number> & {
      id?: number | string;
      kind?: string;
      glass?: boolean;
      loose?: string;
      built?: { readonly make: { readonly metal?: boolean } };
      storage?: string;
      storageY?: number;
      storey?: number;
      ceiling?: boolean;
      building?: string;
      stair?: 1 | -1;
    }
  >[];
  /** Whether the solid at `index` still stands. */
  stands(index: number): boolean;
  /** The file of the commander whose vessel the squad came down from, where it is not the player's own. */
  readonly home?: Profile | undefined;
  /** Open country from above, for the wrist map: a held place's walls are map enough. */
  readonly chart?: GroundChart | undefined;
  /** The corners of the way on foot between two points, over open country. */
  route?(from: Place, to: Place): [x: number, z: number][];
  /** Draws it from `cam` at the mission's time `t`, with `also` standing on it. */
  draw(cam: Camera, t: number, steady: boolean, also: () => void): void;
}

/** Everything a frame of drawing reads beyond the scene's own modules. */
export interface Frame {
  /** A player can finish a mission after leaving the Company that started it. */
  companyMembers?: CompanyMembers;
  /** Sol Court has its own transfer into orbit, including the reveal. */
  courtArrival?: boolean;
  wrist?: Wrist;
  /** The field grids own input while the room may still advance behind them. */
  looting?: boolean;
  orbitalsOpen?: boolean;
  /** Whether the squad's orders are held open. */
  ordersOpen?: boolean;
  orbitalWrist?: number;
  run: Run;
  /** The ground the run stands on, where it is a mission's own. */
  field?: Field | undefined;
  profile: Profile;
  prefs: Prefs;
  ctx: Ctx;
  g: FieldG;
  /** The last input was a finger, or a controller. */
  touchMode: boolean;
  padMode: boolean;
  /** Whoever drives looks behind the vehicle. */
  rearView?: boolean;
  /** Local camera choice while mounted. An omitted choice always starts in the cockpit. */
  vehicleThirdPerson?: boolean;
  /** The fingers down, by pointer id. */
  touches: Map<number, Finger>;
  /** The saved file the title offers to resume, if any. */
  saved: Profile | null;
  /** The display is lost: nothing plays. */
  frozen: boolean;
  /** The title's poster, and its film. */
  poster: ImageBitmap;
  video: Film;
  /** The Keel's picture, the screen's size, which the reference drew on its own `#bridge` canvas. */
  bridge: GPUTexture;
  /** The walking commander's camera, shared with the station hit tests. */
  deckCamera?: Camera;
  /** The others on its deck, while the player's Company is aboard. */
  aboard?: Aboard | undefined;
  /** The screen the frame is drawn for. */
  screen: Screen;
}

/** Whether the lens stands back from the pilot and whoever they carry, so the world draws them both. */
export let outsideView = false;
export function setOutsideView(value: boolean) {
  outsideView = value;
}
export let run: Run;
export let companyMembers: CompanyMembers;
export let field: Field | undefined;
/** The road the run drives, in a pursuit. */
export let road: RoadState | undefined;
export let profile: Profile;
export let prefs: Prefs;
export let ctx: Ctx;
export let g: FieldG;
export let touchMode = false;
export let padMode = false;
export let rearView = false;
export let vehicleThirdPerson = false;
/** How far the left wrist has put the weapon out of view, with its map or the Orbital list: at 1 it is gone. */
export let stowed = 0;
export let touches = new Map<number, Finger>();
export let saved: Profile | null = null;
export let frozen = false;
export let poster: ImageBitmap;
export let video: Film;
export let bridge: GPUTexture;
export let aboard: Aboard | undefined;
/** Where what the reference drew by each edge sits on this frame's screen, and its size. */
export let edge: Edges = edges(REF_SCREEN);

/** Binds `frame` for what is drawn next. */
export function setFrame(frame: Frame): void {
  companyMembers = frame.companyMembers;
  ({ run, field, profile, prefs, ctx, g, touchMode, padMode, touches, saved, frozen, poster, video, bridge, aboard } =
    frame);
  road = run.pursuit?.road;
  rearView = !!frame.rearView;
  vehicleThirdPerson = !!frame.vehicleThirdPerson;
  stowed = Math.max(mapStow(frame.wrist?.progress ?? 0), orbitalPose(frame.orbitalWrist ?? 0, false).stow);
  outsideView = false;
  edge = edges(frame.screen);
}

/** Whether the player is in control: a step they move in, not paused, down or frozen. */
export function playable() {
  return !!run && stageOf(run.step).play && !run.paused && !run.dead && !frozen;
}

/** The sides of the view in this frame: what lies wholly outside them is not drawn at all. */
export const viewSides = () => modelPlanes(g.cam, basis(g.cam), ...zoom(...(g.viewport?.() ?? [768, 432])));

/** The player's distance to a point on the floor. */
export const near = (x: number, z: number) => hypot(x - run.p.x, z - run.p.z);

/** Whether the step is outside the wreck, on Raum. */
export function outside(current: Run = run) {
  return stageOf(current.step).outside;
}
