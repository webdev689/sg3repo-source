// The approved Meerkat, on the Panther's paint sheet. Its road wheels, sprockets, idlers and every shoe of both belts
// follow the ground each track has run, on arms that swing with their wheels; the turret turns on its ring, the gun
// tilts in it, the barrel recoils, the sight head turns to what its commander looks at and the hatch lifts.
import type { VehicleState } from '../../rules/vehicles.ts';
import { artBytes } from '../fetch.ts';
import type { Camera, G, Model, Picture, Point } from '../render/g.ts';
import { WORN, type WornSides, wornAs } from '../render/wornShader.ts';
import { armour } from './armour.ts';
import { atan2, cos, hypot, sin, type V } from './kit.ts';
import { gauge, SCALE } from './meerkatGauge.ts';
import { DROOP, shoeLoad, shoes } from './meerkatMotion.ts';
import { bank, compose, decodeVehicle, type Drawer, move, place, tilt, turn, type Axes } from './pantherRig.ts';

/** The three trades of the tank, each by the gun it carries: the muzzle ahead of the ring, and how far it recoils, in
 *  the model's metres. */
const guns = {
  auto: { muzzle: [0, 1.5, -1.8], recoil: 0.085 },
  cannon: { muzzle: [0, 1.5, -2.02], recoil: 0.3 },
  launcher: { muzzle: [0, 1.5, -1.12], recoil: 0.12 },
} as const;
export type MeerkatGun = keyof typeof guns;

const parts = [
  'hull',
  'turret',
  'wheelL',
  'wheelR',
  'sprocketL',
  'sprocketR',
  'idlerL',
  'idlerR',
  'link',
  'hatch',
  'head',
  'armL',
  'armR',
  'autoKit',
  'autoMount',
  'autoGun',
  'cannonKit',
  'cannonMount',
  'cannonGun',
  'launcherKit',
  'launcherMount',
  'launcherGun',
] as const;
export type MeerkatRig = Record<(typeof parts)[number], Model>;

const { ring, joint: trunnion, head, hatch, track, belt, hub, wheel, stations, sprocket, idler } = gauge;
/** A wheel's arm: how far behind its wheel and how high it hangs from the hull, and how it lies at rest. */
const [behind, hung] = gauge.arm;
const drop = hypot(behind, hung - hub);
const [sag, reach] = [(hub - hung) / drop, behind / drop];

/** Each wheel moves vertically in the rules. Swing the arm and adjust its reach along the strut alone so its
 * two pins stay at the hinge and hub even at the limits of travel. Keep the strut's transverse thickness. */
function strut(lift: number): Axes {
  const fall = hub + lift - hung;
  const length = hypot(behind, fall);
  // Resolve each axis onto the original arm and its perpendicular, then map them to the loaded arm.
  const axis = (along: number, across: number): Point => [
    0,
    (fall * along) / drop + (behind * across) / length,
    (behind * along) / drop - (fall * across) / length,
  ];
  return [[1, 0, 0], axis(sag, reach), axis(reach, -sag)];
}
/** How far the hatch swings up on its hinge, and how far the sight head tips down and up, radians. */
const [LID, TIPS] = [1.92, [-0.5, 0.7]] as const;

export const decodeMeerkat = (data: ArrayBuffer, texture: Picture): MeerkatRig =>
  decodeVehicle('Meerkat', 0x4d4b5431, parts, data, texture);

export async function loadMeerkat(): Promise<MeerkatRig> {
  const [texture, hull] = await Promise.all([armour(), artBytes('mission/field/meerkat')]);
  return decodeMeerkat(hull, texture);
}

export { shoes, SHOES } from './meerkatMotion.ts';

/** Free driving sends all ten spring heights. The chase sends the hull pose alone, so its wheels reach down
 * to the same road that takes the marks. A delivery has no contact shadow while it is suspended in its frame. */
export function meerkatSupport(car: VehicleState, floor: (x: number, z: number) => number) {
  const { roam } = car;
  if (roam)
    return {
      springs: roam.springs.map((up) => up / SCALE),
      down: roam.tumbles || roam.tipped || !roam.contact ? 0 : roam.down,
    };
  if (!car.running) return { down: car.y > floor(car.x, car.z) + DROOP ? 0 : undefined };
  const body = compose(turn(car.yaw), compose(tilt(car.pitch), bank(car.roll)));
  const springs: number[] = [];
  let down = 0;
  for (const f of stations) {
    for (const side of [-1, 1]) {
      const [dx, dy, dz] = move(body, [side * track * SCALE, 0, -f * SCALE]);
      const up = (floor(car.x + dx, car.z + dz) - car.y - dy) / Math.max(0.7, body[1][1]);
      if (up >= -DROOP && up <= 0.13) down |= 1 << springs.length;
      springs.push(Math.max(-DROOP, Math.min(0.13, up)) / SCALE);
    }
  }
  return { springs, down };
}

export interface MeerkatPose {
  /** The middle of the tank on the ground, metres. */
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** Metres each track has run. */
  left: number;
  right: number;
  /** The turret's turn from the hull, and the gun's tilt. */
  turret: number;
  gun: number;
  /** How far back the barrel is thrown, 0 to 1. */
  kick: number;
  arms?: MeerkatGun;
  /** How far up into the hull each road wheel is, in the model's metres: front to rear, left before right. */
  springs?: readonly number[] | undefined;
  /** One bit for each supported road wheel, in spring order. A parked display keeps the baked shadow. */
  down?: number | undefined;
  tint?: Point;
  /** Its four sides' damage and its dirt, where a player drives it. */
  wear?: WornSides | undefined;
  /** How far its hatch is open, 0 to 1. */
  lid?: number | undefined;
  /** The place its sight head looks at. Without one it looks along the gun. */
  sight?: Point | undefined;
  /** Burnt out: scorched, its turret off the ring and its gun down. */
  wrecked?: boolean;
}

const grown: Axes = [
  [SCALE, 0, 0],
  [0, SCALE, 0],
  [0, 0, SCALE],
];
export const PAINT: Point = [1.22, 1.18, 1.12];
const scorched: Point = [0.53, 0.44, 0.4];

/** The sight head's axes on a hull of the axes `on`, turned from `eyes` to a place. */
function looks(on: Axes, eyes: Point, place: Point): Axes {
  const [u, v, w] = on.map((way) => way.reduce((sum, k, i) => sum + k * (place[i]! - eyes[i]!), 0)) as [
    number,
    number,
    number,
  ];
  const tip = Math.max(TIPS[0], Math.min(TIPS[1], atan2(v, hypot(u, w))));
  return compose(on, compose(turn(atan2(u, -w)), tilt(tip * 0.8)));
}

/** Draws the tank as posed, and answers with where its hull, its gun and its muzzle have come to. Its places and axes
 *  are the model's, `SCALE` times as long in the field. */
export function mountMeerkat(
  g: Drawer & Partial<Pick<G, 'contact'>>,
  rig: MeerkatRig,
  a: MeerkatPose,
  optic?: Pick<G, 'cam' | 'model' | 'quad'>,
) {
  const { arms = 'cannon', wrecked = false, tint = wrecked ? scorched : PAINT } = a;
  const body = compose(grown, compose(turn(a.yaw), compose(tilt(a.pitch), bank(a.roll))));
  const base: Point = [a.x, a.y, a.z];
  const hull = (u: number, v: number, w: number) => move(body, [u, v, w], base);
  // A live contact shadow belongs to the grounded shoes. The hangar still takes its single quad.
  if (a.down === undefined)
    g.quad(
      hull(-1.05, 0.008, -1.42),
      hull(1.05, 0.008, -1.42),
      hull(1.05, 0.008, 1.42),
      hull(-1.05, 0.008, 1.42),
      '#251e20',
    );
  const [plate, rolls, top] = [WORN.hull, WORN.wheel, WORN.turret].map((part) => wornAs(a.wear, WORN.meerkat, part));
  place(g, rig.hull, body, base, tint, undefined, plate);
  for (const [k, [side, far, rim, cog, tail, arm]] of (
    [
      [-1, a.left / SCALE, rig.wheelL, rig.sprocketL, rig.idlerL, rig.armL],
      [1, a.right / SCALE, rig.wheelR, rig.sprocketR, rig.idlerR, rig.armR],
    ] as const
  ).entries()) {
    const x = side * track;
    const lifts = a.springs && stations.map((_, i) => a.springs![2 * i + k] ?? 0);
    // Spin about the baked axle. Suspension moves the axle's destination, never the pivot in the mesh.
    const spin = (mesh: Model, f: number, y: number, r: number, own = f, lift = 0) =>
      place(g, mesh, compose(body, tilt(-far / (r + belt / 2))), hull(x, y + lift, -f), tint, [x, y, -own], rolls);
    // One wheel and its arm, baked amidships, stand at all five stations. The arm swings until it meets the hub.
    for (const [i, f] of stations.entries()) {
      const lift = lifts?.[i] ?? 0;
      spin(rim, f, hub, wheel, 0, lift);
      if (a.down !== undefined && a.down & (1 << (2 * i + k))) {
        const pressure = shoeLoad(lift * SCALE);
        g.contact?.(...hull(x, lift + 0.01, -f), 0.68, 0.68, 0.35 + 0.42 * pressure);
      }
      place(g, arm, compose(body, strut(lift)), hull(x, hung, -f - behind), tint, [x, hung, -behind], rolls);
    }
    spin(cog, ...sprocket);
    spin(tail, ...idler);
    for (const [f, y, way] of shoes(far, lifts)) {
      // A shoe's plate was baked facing up, so it darkens as the belt turns it under.
      const shade = 0.66 + 0.34 * cos(way);
      const tone: Point = [tint[0] * shade, tint[1] * shade, tint[2] * shade];
      place(g, rig.link, compose(body, tilt(way)), hull(x, y, -f), tone, undefined, rolls);
    }
  }
  const lean = wrecked ? compose(tilt(-0.06), bank(0.1)) : undefined;
  const mount = lean ? compose(body, lean) : body;
  const traverse = compose(mount, turn(a.turret));
  const pivot = hull(ring[0], ring[1] + (wrecked ? 0.05 : 0), ring[2]);
  place(g, rig.turret, traverse, pivot, tint, ring, top);
  place(g, rig[`${arms}Kit`], traverse, pivot, tint, ring, top);
  const onTop = (at: Point) => move(traverse, [at[0] - ring[0], at[1] - ring[1], at[2] - ring[2]], pivot);
  const lifted = compose(traverse, tilt(LID * (a.lid ?? 0)));
  place(g, rig.hatch, lifted, onTop(hatch), tint, hatch, top);
  const eyes = onTop(head);
  place(g, rig.head, a.sight && !wrecked ? looks(mount, eyes, a.sight) : traverse, eyes, tint, head, top);
  const joint = onTop(trunnion);
  const gun: Axes = compose(traverse, tilt(wrecked ? -0.16 : a.gun));
  const { muzzle, recoil } = guns[arms];
  place(g, rig[`${arms}Mount`], gun, joint, tint, trunnion, top);
  const end: V = move(gun, [0, muzzle[1] - trunnion[1], muzzle[2] - trunnion[2] + recoil * a.kick], joint);
  // A bridge can force the optic beneath the top of the tube. In that case use the clear
  // periscope feed. Never move the world model, muzzle or camera to fake clearance.
  const visible = optic && belowOptic(optic.cam, joint, end, arms);
  const barrel = visible ? optic : g;
  const slide = move(gun, [0, 0, recoil * a.kick], joint);
  place(barrel, rig[`${arms}Gun`], gun, slide, tint, trunnion, top);
  return { hull, gun, joint, muzzle: end, visible, slide, arms };
}

/** Both ends of the bore must lie below the line of sight by the tube's radius plus a small sight gap. */
function belowOptic(cam: Camera, joint: Point, muzzle: Point, arms: MeerkatGun) {
  const down = cam.pitch - 0.035;
  const radius = SCALE * (arms === 'launcher' ? 0.155 : arms === 'auto' ? 0.075 : 0.106);
  for (const [x, y, z] of [joint, muzzle]) {
    const forward = (x - cam.x) * sin(cam.yaw) - (z - cam.z) * cos(cam.yaw);
    if (forward * sin(down) + (cam.y - y) * cos(down) < radius) return false;
  }
  return true;
}
