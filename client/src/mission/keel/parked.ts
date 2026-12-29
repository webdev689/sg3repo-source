// The vehicles a commander owns, parked on the hangar's two lifts: the ones a mission drives, posed by their own rigs,
// at rest and pointing at the gate. They are made into one still model in the deck's own vertices, drawn with it.
import { parkedIn } from '../../../../shared/crew/hangar.ts';
import type { liveryOf } from '../../platform/liveries.ts';
import { hubs } from '../field/pantherDrive.ts';
import { mountMeerkat, PAINT } from '../field/meerkatRig.ts';
import { type Drawer, LAMP, turn } from '../field/pantherRig.ts';
import type { Point } from '../render/g.ts';
import { mountMastiff } from '../vehicles/mastiffRig.ts';
import { falling } from '../vehicles/rounds.ts';
import { loadMotors, motors } from '../vehicles/motorPool.ts';
import { mountPanther } from '../vehicles/pantherMount.ts';
import { supplyRack } from '../vehicles/supplyRack.ts';
import { type Group, VERTEX_BYTES } from './frame.ts';
import { paper, rgb } from './ink.ts';
import type { Ship } from './renderer.ts';

/** The top of the lifts, and the middle of the starboard one; the other lies as far to port. */
const LIFT = { y: -4.077, x: 2.97, z: 28.1 };
/** How far back from the middle the Meerkat stands, so its longest gun is clear of the gate. */
const BACK = 0.3;
/** The hangar's light on them: dimmer and colder than the sun their own shading was made under. */
const LIGHT: Point = [0.44, 0.47, 0.5];
/** The camouflage on the vehicles' sheet: left, top, width and height; and how bright its pixels are on average. */
const ARMOR = [0, 553, 1000, 437] as const;
const ARMOR_LIGHT = 88;
/** How much of the armor's own color the paint covers. */
const COAT = 0.7;

type Parts = Pick<Ship, 'groups' | 'buffer'>;

const lampLight = Math.fround(LAMP);

/** What `draw` draws, as vertices of the deck's. */
export function still(draw: (pen: Drawer) => void): ArrayBuffer {
  const pieces: { from: Float32Array; axes: readonly [Point, Point, Point]; origin: Point; tint: Point }[] = [];
  draw({
    model: ({ vertices }, right, up, back, origin, tint) =>
      pieces.push({ from: vertices, axes: [right, up, back], origin, tint }),
    // A shadow on the floor: the sheet's white corner, in the shadow's own color.
    quad(first, second, third, fourth, color) {
      const ink = rgb(String(color)).map((channel) => channel / 255);
      const corners = [first, second, third, first, third, fourth].flatMap((place) => [...place, ...ink, 0, 0]);
      pieces.push({ from: new Float32Array(corners), axes: turn(0), origin: [0, 0, 0], tint: [1, 1, 1] });
    },
  });
  const count = pieces.reduce((sum, { from }) => sum + from.length / 8, 0);
  const buffer = new ArrayBuffer(count * VERTEX_BYTES);
  const [places, sheet, lights] = [new Float32Array(buffer), new Uint16Array(buffer), new Uint8Array(buffer)];
  let at = 0;
  for (const { from, axes, origin, tint } of pieces) {
    const [right, up, back] = axes;
    for (let i = 0; i < from.length; i += 8, at += VERTEX_BYTES) {
      const [x, y, z] = [from[i]!, from[i + 1]!, from[i + 2]!];
      const lamp = from[i + 3] === lampLight && from[i + 4] === lampLight && from[i + 5] === lampLight;
      for (let k = 0; k < 3; k++) {
        places[at / 4 + k] = origin[k]! + x * right[k]! + y * up[k]! + z * back[k]!;
        lights[at + 16 + k] = lamp ? 255 : Math.min(255, 255 * from[i + 3 + k]! * tint[k]! * LIGHT[k]!);
      }
      sheet[at / 2 + 6] = Math.round(from[i + 6]! * 65535);
      sheet[at / 2 + 7] = Math.round(from[i + 7]! * 65535);
      lights[at + 19] = lamp ? 255 : 0;
    }
  }
  return buffer;
}

/** The vehicles of `hangar` (`hangarOf`) on their lifts. */
export function park(hangar: number, rigs = motors): Parts {
  const { panther, meerkat, mastiff } = parkedIn(hangar);
  const rest = { y: LIFT.y, z: LIFT.z, yaw: Math.PI, pitch: 0, roll: 0 };
  const buffer = still((pen) => {
    if (panther)
      mountPanther(
        pen,
        rigs.panther,
        {
          ...{ ...rest, x: LIFT.x, gunYaw: 0, gunPitch: 0, sag: 0, loose: false, tint: PAINT },
          rack: panther === 'rack' ? supplyRack(rigs.panther.hull.texture, 8, 8) : undefined,
        },
        (index) => ({ x: LIFT.x - hubs[index]![1], z: LIFT.z - hubs[index]![2], steer: 0, travel: 0 }),
        () => LIFT.y,
      );
    if (mastiff) {
      // Stand clear of the hoist at z=29.29, with the barrel below the transfer beam.
      const base: Point = [panther ? -LIFT.x : LIFT.x, LIFT.y, LIFT.z - 1.19];
      const frame = falling({ frame: 'mastiff', side: null }, base, rest.yaw, 0);
      const car = { ...frame, turret: { ...frame.turret, pitch: -0.33 } };
      mountMastiff(pen, car, () => LIFT.y, {
        arms: mastiff,
        age: -1,
        kick: 0,
        tint: [1, 1, 1],
        lid: 0,
        airborne: false,
        fine: true,
        texture: rigs.panther.hull.texture,
      });
    }
    if (meerkat)
      mountMeerkat(pen, rigs.meerkat, {
        ...rest,
        ...{ x: -LIFT.x, z: LIFT.z - BACK, left: 0, right: 0, turret: 0, gun: 0, kick: 0, arms: meerkat },
      });
  });
  const group: Group = { name: 'Parked', slot: 'fixed', tier: 0, zone: 'bay', first: 0, count: 0 };
  return { buffer, groups: [{ ...group, count: buffer.byteLength / VERTEX_BYTES }] };
}

/** Paints the armor on the vehicles' `image`: the camouflage keeps its light and dark, and nothing else changes. */
export function coat(image: Pick<ImageData, 'data' | 'width'>, paint: string): void {
  const [left, top, width, height] = ARMOR;
  const [red = 0, green = 0, blue = 0] = rgb(paint);
  const { data } = image;
  for (let y = top; y < top + height; y++)
    for (let at = (y * image.width + left) * 4, end = at + width * 4; at < end; at += 4) {
      const light = (0.3 * data[at]! + 0.59 * data[at + 1]! + 0.11 * data[at + 2]!) / ARMOR_LIGHT;
      data[at] = data[at]! + COAT * (red * light - data[at]!);
      data[at + 1] = data[at + 1]! + COAT * (green * light - data[at + 1]!);
      data[at + 2] = data[at + 2]! + COAT * (blue * light - data[at + 2]!);
    }
}

function painted(paint: string): ImageData {
  const sheet = motors.panther.hull.texture;
  const image = paper(sheet).getImageData(0, 0, sheet.width, sheet.height);
  coat(image, paint);
  return image;
}

/** The parked vehicles, loaded the first time a commander owns one and made again as they or the paint change. */
export class Parked {
  private shown: { readonly hangar: number; readonly paint: string; readonly ship: Ship } | undefined;
  private state: 'none' | 'loading' | 'ready' | 'failed' = 'none';

  /** What to draw for `hangar` in `livery`: nothing for an empty one, or while its vehicles load. */
  of(hangar: number, { paint }: Pick<ReturnType<typeof liveryOf>, 'paint'>): Ship | undefined {
    if (!hangar) return undefined;
    if (this.state === 'none') this.load();
    if (this.state !== 'ready') return undefined;
    const { shown } = this;
    if (shown?.hangar === hangar && shown.paint === paint) return shown.ship;
    const parts = shown?.hangar === hangar ? shown.ship : park(hangar);
    const { width: w, height: h } = motors.panther.hull.texture;
    const texture = shown?.paint === paint ? shown.ship.texture : painted(paint);
    // One tile: each of the sheet's own already has a gutter as wide as the deck's.
    const atlas = { tiles: { sheet: { x: 0, y: 0, w, h } } };
    const ship = { ...{ ext: false, groups: parts.groups, buffer: parts.buffer }, texture, atlas, paint: [0, 0, 0] };
    this.shown = { hangar, paint, ship };
    return ship;
  }

  private load(): void {
    this.state = 'loading';
    loadMotors().then(
      () => (this.state = 'ready'),
      (error: unknown) => {
        // The hangar stays empty: nothing else on the deck waits for it.
        this.state = 'failed';
        console.error("The hangar's vehicles did not load:", error);
      },
    );
  }
}
