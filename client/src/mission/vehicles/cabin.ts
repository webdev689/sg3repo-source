// What shows through the windows of a Panther a commander called down, as its page has it: the cabin, the wheel its
// driver turns, how fast it goes on the dash, a soldier in each seat somebody has and the belts of the others.
import type { Chair, RoamState, VehicleState } from '../../rules/vehicles.ts';
import { getTone, handSheet, handsOf, type HandTable } from '../arms/hands.ts';
import { inflated, artBytes, artPicture, artTable, retryMs } from '../fetch.ts';
import { rgba } from '../field/kit.ts';
import {
  type Axes,
  bank,
  compose,
  decodeVehicle,
  type Drawer,
  move,
  type PantherRig,
  place,
  tilt,
} from '../field/pantherRig.ts';
import type { G, Model, Point } from '../render/g.ts';
import { fill, repainted } from '../render/repainted.ts';
import { WORN, wornAs } from '../render/wornShader.ts';
import { armySeat, type Occupants } from './pantherCrew.ts';
import { motors } from './motorPool.ts';
import { seatedSoldier } from './seatedSoldier.ts';
import type { Inside } from './pantherMount.ts';
import { DRIVER, GRIP_CELL, SEATS } from './pantherSeat.ts';

const parts = ['cabin', 'glass', 'wheel', 'beltFL', 'beltFR', 'beltRL', 'beltRR', 'speed'] as const;
export type CabinRig = Record<(typeof parts)[number], Model>;

const belts = ['beltFL', 'beltFR', 'beltRL', 'beltRR'] as const;
/** Where the driver's wheel turns, how far its column leans and how far round full lock is. */
export const COLUMN: Point = [-0.505, 1.395, -0.865];
// The measured top of the packed rim is behind the column, towards -Z.
// Rotate in that plane. The previous positive lean swung the rim out of the driver's hands.
const [LEANS, LOCK] = [-0.42, 1.08];
export const wheelLean = () => tilt(LEANS);
export const wheelTurn = (input: number) => {
  const steer = Math.round(24 * Math.max(-1, Math.min(1, input))) / 24;
  return compose(wheelLean(), compose(bank(-LOCK * steer), tilt(-LEANS)));
};
/** A soldier's picture, pixels, and how many of them the driver and each other has for each of eight sides. */
const [WIDE, HIGH, SIDES] = [56, 52, 8];
export const PICTURES = [49, 24, 24, 24] as const;
/** The speed's picture, and the fastest it shows, kilometres an hour. */
const [DIAL_WIDE, DIAL_HIGH, FASTEST] = [176, 50, 120];

/** Pictures packed as what changed from the one before, whole again: `runs` of them, each from a whole one. */
export function whole(bytes: Uint8Array<ArrayBuffer>, size: number, runs: Iterable<number>): typeof bytes {
  let at = 0;
  for (const run of runs) {
    for (let i = at + size; i < at + run * size; i++) bytes[i]! ^= bytes[i - size]!;
    at += run * size;
  }
  if (at !== bytes.length) throw new Error('Incomplete Panther pictures');
  return bytes;
}

/** The driver's hands follow the wheel, hard right to hard left, and passengers breathe. */
function phaseAt(seat: number, steer: number, t: number) {
  return seat ? (Math.floor(t * 10) + 7 * seat) % PICTURES[seat]! : Math.round(24 - 24 * steer);
}

export function pictureOf(seat: number, side: number, steer: number, t: number): number {
  const before = PICTURES.slice(0, seat).reduce((sum, count) => sum + count * SIDES, 0);
  return before + side * PICTURES[seat]! + phaseAt(seat, steer, t);
}

/** A flat picture's six corners, `x` across and `y` up. */
function card(left: number, top: number, right: number, bottom: number): Float32Array {
  const corner = (x: number, y: number) => [x ? right : left, y ? bottom : top, 0, 1, 1, 1, x, y];
  return new Float32Array([corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 0), corner(1, 1), corner(0, 1)].flat());
}
/** Three centimetres to a pixel, from the hips. */
const FIGURE = card(-0.8265, 0.9715, 0.7975, -0.5365);

interface Loaded {
  readonly rig: CabinRig;
  readonly shell: Model;
  readonly crew: Uint8Array<ArrayBuffer> | undefined;
  readonly dial: Uint8Array<ArrayBuffer>;
}
let loaded: Loaded | undefined;
let pending: Promise<void> | undefined;
export const cabinReady = () => loaded !== undefined;

export const decodeCabin = (data: ArrayBuffer, sheet: Model['texture']): CabinRig =>
  decodeVehicle('Panther cabin', 0x50433133, parts, data, sheet);

/** The hull without its glass, which is the end of it. */
export const shellOf = ({ texture, vertices }: Model, { glass }: CabinRig): Model => ({
  texture,
  vertices: vertices.subarray(0, vertices.length - glass.vertices.length),
});

/** Loads it for the Panther `rig`. Until it is there the windows are dark. */
export function loadCabin(
  { hull }: PantherRig,
  embedded?: readonly [mesh: ArrayBuffer, crew: Uint8Array<ArrayBuffer>, dial: Uint8Array<ArrayBuffer>],
): Promise<void> {
  const speed = async () => new Uint8Array(await inflated('mission/field/panther-speed', 'gzip'));
  const read = async () => {
    if (embedded) return embedded;
    const [mesh, dial] = await Promise.all([artBytes('mission/field/panther-cabin'), speed()]);
    return [mesh, undefined, dial] as const;
  };
  return (pending ??= read()
    .then(([mesh, crew, dial]) => {
      const rig = decodeCabin(mesh, hull.texture);
      // Only standalone v13 surveys supply the original four fixed actors. Game
      // missions already have the native rig and need no second 11 MB atlas.
      if (crew) {
        const runs = PICTURES.flatMap((count) => Array.from({ length: SIDES }, () => count));
        whole(crew, WIDE * HIGH * 4, runs);
        for (let i = 3; i < crew.length; i += 4) if (crew[i]) crew[i] = 255;
      }
      whole(dial, DIAL_WIDE * DIAL_HIGH * 4, [FASTEST + 1]);
      loaded = { rig, shell: shellOf(hull, rig), crew, dial };
    })
    .catch((error: unknown) => {
      // The next mission that needs it asks again.
      pending = undefined;
      throw error;
    }));
}

/** The dash at each speed it has shown. */
const dials = new Map<number, Model>();
function dialAt(kmh: number, { rig, dial }: Loaded): Model {
  let made = dials.get(kmh);
  if (!made) {
    const texture = rgba(DIAL_WIDE, DIAL_HIGH);
    const size = DIAL_WIDE * DIAL_HIGH * 4;
    const pixels = new Uint8ClampedArray(dial.buffer, kmh * size, size);
    texture.getContext('2d')!.putImageData(new ImageData(pixels, DIAL_WIDE, DIAL_HIGH), 0, 0);
    made = { texture, vertices: dialled(rig.speed.vertices) };
    dials.set(kmh, made);
  }
  return made;
}
/** The dash's display with its own picture in place of its corner of the paint sheet. */
export function dialled(from: Float32Array): Float32Array {
  const vertices = from.slice();
  for (const axis of [6, 7]) {
    const along = vertices.filter((_value, i) => i % 8 === axis);
    const [low, high] = [Math.min(...along), Math.max(...along)];
    for (let i = axis; i < vertices.length; i += 8) vertices[i] = (vertices[i]! - low) / (high - low);
  }
  return vertices;
}

/** Whoever is in a seat of a vehicle: one small picture, painted again as they move. */
const figures = new Map<string, Model & { shows: number }>();
export function figure(
  g: G,
  car: number,
  seat: number,
  shows: number,
  { crew }: { crew: Uint8Array<ArrayBuffer> },
): Model {
  const key = `${car}.${seat}`;
  let made = figures.get(key);
  if (!made) figures.set(key, (made = { texture: repainted(WIDE, HIGH), vertices: FIGURE, shows: -1 }));
  if (made.shows !== shows) {
    made.shows = shows;
    const size = WIDE * HIGH;
    fill(made.texture, (pixels) => pixels.set(new Uint32Array(crew.buffer, shows * size * 4, size)));
    g.dirty(made.texture);
  }
  return made;
}

/** The side of a soldier the eye sees, of eight from their front round, and the axes of a picture turned to it. */
export function turned(body: Axes, hips: Point, eye: Point): { side: number; axes: Axes } {
  const to = eye.map((value, i) => value - hips[i]!);
  const along = (axis: Point) => axis.reduce((sum, value, i) => sum + value * to[i]!, 0);
  const angle = Math.atan2(along(body[0]), -along(body[2]));
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  return {
    side: (Math.round((angle * 4) / Math.PI) + SIDES) % SIDES,
    axes: [move(body, [-cos, 0, -sin]), body[1], move(body, [sin, 0, -cos])],
  };
}

/** Project the 49 steering cells on a fixed plane inside the cabin. A glance
 * sideways leaves the hands at the wheel, including on a wide screen. */
export function wheelPoses(texture: OffscreenCanvas, combined = false) {
  const { seat, pitch, focal } = DRIVER;
  const { w, h } = combined ? { w: 192, h: 108 } : GRIP_CELL;
  if (texture.width !== 7 * w || texture.height !== 7 * h) throw new Error('Incomplete driving sheet');
  const poses = Array.from({ length: PICTURES[0] }, (_, frame) => {
    const unit = 0.225 / (54 * focal);
    const corner = (x: number, y: number) => [
      (x - 96) * unit,
      (54 - y) * unit,
      -0.225,
      1,
      1,
      1,
      (x + w * (frame % 7)) / texture.width,
      (y + h * Math.floor(frame / 7)) / texture.height,
    ];
    const left = combined ? 16 : 1;
    const top = combined ? 45 : 40;
    const a = corner(left, top),
      b = corner(w - left, top),
      c = corner(w - left, h - 0.5),
      d = corner(left, h - 0.5);
    return { texture, vertices: new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]) };
  });
  return { poses, seat, pitch, combined };
}
type Grip = ReturnType<typeof wheelPoses>;
interface WheelRequest {
  tone: number;
  ready: Promise<void>;
  grip?: Grip;
  retryAt: number;
}
let request: WheelRequest | undefined;

/** One active soldier's wheel sheet. The mission asks when the vehicle arrives.
 * A survey can carry the same files in memory. A late response after switching
 * soldiers never paints over the current hands. */
export function loadWheel(
  hand: string | number,
  embedded?: readonly [sheet: ImageBitmap, table: HandTable],
): Promise<void> {
  const tone = getTone(hand);
  if (request?.tone === tone && performance.now() < request.retryAt) return request.ready;
  const entry: WheelRequest = { tone, ready: Promise.resolve(), retryAt: Infinity };
  request = entry;
  const source = embedded
    ? Promise.resolve(embedded)
    : Promise.all([artPicture(`mission/field/wheel-${handSheet(tone)}`), artTable<HandTable>('mission/arms/hands')]);
  entry.ready = source.then(async ([sheet, table]) => {
    const hands = await handsOf(table, sheet, tone);
    const texture = rgba(hands.sheet.width, hands.sheet.height);
    texture.getContext('2d')!.drawImage(hands.sheet, 0, 0);
    if (!embedded) sheet.close();
    if (hands.sheet !== sheet) hands.sheet.close();
    entry.grip = wheelPoses(texture);
  });
  entry.ready.catch((cause: unknown) => {
    entry.retryAt = performance.now() + retryMs;
    console.warn('Could not load the driving hands', cause);
  });
  return entry.ready;
}

const CLEAN: Point = [1, 1, 1];

/** Omit only the actual occupant and the smoked glass when the eye is inside.
 * A gunner's exterior view, and every other vehicle, keeps its crew and windows. */
export function insideOf(
  g: G,
  car: VehicleState & { roam?: RoamState },
  t: number,
  chair?: Chair,
  hand?: string | number | Grip,
  occupants?: Occupants,
): Inside | undefined {
  const now = loaded;
  const { roam } = car;
  if (!now || (!roam && !occupants)) return undefined;
  const { rig, shell } = now;
  const steer = Math.round(24 * Math.max(-1, Math.min(1, car.steer))) / 24;
  const kmh = Math.min(FASTEST, Math.round(Math.abs(car.speed) * 3.6));
  let grip: Grip | undefined;
  if (chair === 'wheel' && hand !== undefined) {
    if (typeof hand === 'object') grip = hand;
    else {
      void loadWheel(hand);
      grip = request?.grip;
    }
  }
  return {
    shell,
    fill(body, base) {
      const pen: Drawer = g;
      place(pen, rig.cabin, body, base, CLEAN);
      place(pen, dialAt(kmh, now), body, base, CLEAN);
      if (!grip?.combined)
        place(pen, rig.wheel, compose(body, wheelTurn(steer)), move(body, COLUMN, base), CLEAN, COLUMN);
      if (grip) {
        const pose = grip.poses[pictureOf(0, 0, steer, t)]!;
        place(pen, pose, compose(body, tilt(grip.pitch)), move(body, grip.seat, base), CLEAN);
      }
      for (const [seat, [name, at]] of SEATS.entries()) {
        if (chair === name) continue;
        const look = occupants?.[name];
        if (!look && !((roam?.crew ?? 0) & (1 << seat))) {
          place(pen, rig[belts[seat]!], body, base, CLEAN);
          continue;
        }
        const hips = move(body, at, base);
        const { side, axes } = turned(body, hips, [g.cam.x, g.cam.y, g.cam.z]);
        const model = look
          ? seatedSoldier(
              g,
              car.id,
              seat,
              look,
              side,
              phaseAt(seat, steer, t),
              seat ? undefined : { centre: COLUMN, axes: compose(wheelTurn(steer), wheelLean()) },
            )
          : !occupants && now.crew
            ? figure(g, car.id, seat, pictureOf(seat, side, steer, t), { crew: now.crew })
            : undefined;
        if (model) pen.model(model, ...axes, hips, CLEAN);
      }
      if (!chair)
        place(
          pen,
          rig.glass,
          body,
          base,
          CLEAN,
          undefined,
          wornAs(roam ?? { sides: [0, 0, 0, 0], dirt: 0 }, WORN.panther, WORN.glass),
        );
    },
  };
}

let retryAt = 0;

/** The introductory crew take the same seats without ever calling a chassis.
 * A checkpoint can start directly on the road with no trip through the yard. */
export function roadCabin(g: G, car: VehicleState, t: number, occupants?: Occupants) {
  if (
    car.frame !== 'panther' ||
    car.wrecked !== null ||
    g.cam.gunner === car.id ||
    Math.hypot(g.cam.x - car.x, g.cam.z - car.z) >= 70
  )
    return;
  if (!loaded && !pending && performance.now() >= retryAt) {
    void loadCabin(motors.panther).catch((error: unknown) => {
      retryAt = performance.now() + retryMs;
      console.warn('Could not load the road crew', error);
    });
  }
  if (!loaded) return;
  if (!occupants) {
    const wheel = armySeat(car, 0),
      gun = armySeat(car, 1);
    if (!wheel || !gun) return;
    occupants = { wheel, gun };
  }
  return insideOf(g, car, t, undefined, undefined, occupants);
}
