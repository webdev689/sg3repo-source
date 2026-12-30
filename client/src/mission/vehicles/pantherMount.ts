// The Panther posed on whatever ground it stands on: the hull on its springs, each wheel at its own height, and the
// turret on its ring and the gun in it, or what it carries in their place.
import { alloy, black, chrome, dark, iron, metal, signal } from './mastiffMetal.ts';
import type { Model, Picture, Point } from '../render/g.ts';
import { WORN, type WornSides, wornAs } from '../render/wornShader.ts';
import { hubs, tyreRadius } from '../field/pantherDrive.ts';
import {
  type Axes,
  bank,
  compose,
  type Drawer,
  move,
  place,
  tilt,
  turn,
  type PantherRig,
} from '../field/pantherRig.ts';
import { cl, cos, max, sin, type V } from '../field/kit.ts';

const socket: Point = [0, 2.22, 0.303];
export const ROOF_JOINT: Point = [0, 2.519, -0.293];
/** Baked tip from the trunnion. The room casts from 1.62 m out. */
export const ROOF_BORE = 1.4;

// The narrow top face of the v13 barrel jacket sits at y=2.637. Its fasteners and vent lips
// only resolve in the gunner's optic. Share the barrel's paint sheet and moving transform.
let jacket: Model | undefined;
export function roofJacket(texture: Picture) {
  if (jacket && jacket.texture === texture) return jacket;
  const { panel, tube, finish } = metal(texture, true);
  panel(iron, 0, 2.637, -1.422, 0.151, 0.012, 0.365, 0.005);
  for (const side of [-1, 1]) {
    const x = side * 0.057;
    panel(alloy, x, 2.644, -1.427, 0.012, 0.005, 0.252);
    for (const z of [-1.575, -1.27]) {
      tube(black, [x, 2.642, z], [x, 2.647, z], 0.013, 8);
      tube(chrome, [x, 2.647, z], [x, 2.65, z], 0.008, 6);
    }
  }
  for (let i = 0; i < 5; i++) {
    const z = -1.537 + i * 0.046;
    panel(black, 0, 2.644, z, 0.084, 0.004, 0.021);
    panel(alloy, 0, 2.646, z + 0.012, 0.084, 0.004, 0.005);
  }
  panel(dark, 0, 2.644, -1.278, 0.082, 0.005, 0.04);
  panel(signal, 0, 2.647, -1.278, 0.064, 0.004, 0.022);
  return (jacket = finish());
}

export interface PantherPose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  /** The turret's turn from the hull, and the gun's tilt. */
  readonly gunYaw: number;
  readonly gunPitch: number;
  /** How far back its barrels are thrown, metres. */
  readonly kick?: number;
  /** How far a blown turret has sunk on its ring, metres. */
  readonly sag: number;
  /** Its axles are broken: a wheel droops only so far below the hull, then folds under it. */
  readonly loose: boolean;
  /** Bit for each tyre in contact, in hub order. Scripted poses use their height over the ground. */
  readonly down?: number | undefined;
  readonly tint: Point;
  /** Its four sides' damage and its dirt, where a player drives it. */
  readonly wear?: WornSides;
  /** What shows through its windows. Without it they are dark. */
  readonly inside?: Inside | undefined;
  /** What it carries in place of its turret (`supplyRack.ts`). */
  readonly rack?: Model | undefined;
}

/** A Panther's windows and all behind them (`cabin.ts`). */
export interface Inside {
  /** The hull with no glass in it. */
  readonly shell: Model;
  /** Draws the rest where the hull's own axes and middle are. */
  readonly fill: (body: Axes, base: Point) => void;
}

/** Where a wheel stands, how it is steered and the road it has still to roll: less, metres, the farther it has gone. */
export interface WheelPose {
  readonly x: number;
  readonly z: number;
  readonly steer: number;
  readonly travel: number;
  /** A shot through the steering knuckle leaves the axle bare. */
  readonly lost?: boolean;
  /** How far up into the hull its spring has let it, metres. Without one it stands on the ground under it. */
  readonly lift?: number | undefined;
}

export function mountPanther(
  g: Drawer | undefined,
  rig: PantherRig,
  a: PantherPose,
  wheel: (index: number) => WheelPose,
  floor: (x: number, z: number) => number,
) {
  const { x, y, z, yaw, tint, wear } = a;
  const body = compose(turn(yaw), compose(tilt(a.pitch), bank(a.roll)));
  const base: Point = [x, y, z];
  const hull = (u: number, v: number, w: number) => move(body, [u, v, w], base);
  const traverse = compose(body, turn(a.gunYaw));
  const pivot = move(body, socket, base);
  pivot[1] -= a.sag;
  const joint = move(traverse, [0, ROOF_JOINT[1] - socket[1], ROOF_JOINT[2] - socket[2]], pivot);
  const gun = compose(traverse, tilt(a.gunPitch));
  // The roof optic needs the exact same aim and chassis as the field. Skip all
  // tyre placement and contact probes when the exterior is hidden.
  const pose = { hull, gun, joint, body, base };
  if (!g) return pose;
  const ground = (u: number, w: number): V => {
    const at = x + u * cos(yaw) - w * sin(yaw),
      v = z + u * sin(yaw) + w * cos(yaw);
    return [at, floor(at, v) + 0.01, v];
  };
  // A chamfered contact shadow follows the running gear, including
  // the portions of the tyres outside the skid plate.
  if (a.down !== 0) {
    g.quad(ground(-1.03, -2.24), ground(1.03, -2.24), ground(1.04, 2.07), ground(-1.04, 2.07), '#251e20');
    for (const side of [-1, 1]) {
      g.quad(
        ground(1.03 * side, -2.24),
        ground(1.28 * side, -1.91),
        ground(1.29 * side, 1.86),
        ground(1.04 * side, 2.07),
        '#251e20',
      );
    }
  }
  place(g, a.inside?.shell ?? rig.hull, body, base, tint, undefined, wornAs(wear, WORN.panther, WORN.hull));
  a.inside?.fill(body, base);
  for (const [i, [id, u, w]] of hubs.entries()) {
    const { steer, travel, x: cx, z: cz, lift, lost } = wheel(i);
    if (lost) continue;
    const spin = tilt(travel / tyreRadius);
    const sprung = lift !== undefined;
    // A known suspension height and contact bit already settle both the hub and its shadow.
    const rest = !sprung || a.loose || a.down === undefined ? tyreRadius + floor(cx, cz) : 0;
    const pos: V = sprung ? hull(u, tyreRadius + lift, w) : [cx, rest, cz];
    let axle = sprung ? compose(body, turn(steer)) : turn(yaw + steer);
    if (a.loose) {
      // Limit droop while the sprung body jumps, then fold only the
      // loaded corners. A blown tyre can sink into the soft shoulder.
      const joint = hull(u, tyreRadius, w);
      const crush = cl((rest - joint[1]) / 0.2);
      const spread = 0.175 * crush * u;
      pos[0] = joint[0] + spread * cos(yaw);
      pos[1] = max(rest - 0.155 * crush, joint[1] - 0.091);
      pos[2] = joint[2] + spread * sin(yaw);
      axle = compose(turn(yaw + u * crush * 0.18), bank(u * crush * 0.33));
    }
    const [px, py, pz] = pos;
    if (a.down === undefined ? py - rest < 0.12 : a.down & (1 << i)) {
      const corner = (dx: number, dz: number): V => {
        const at = px + dx * axle[0][0] + dz * axle[2][0],
          v = pz + dx * axle[0][2] + dz * axle[2][2];
        return [at, floor(at, v) + 0.017, v];
      };
      g.quad(corner(-0.246, -0.26), corner(0.246, -0.26), corner(0.243, 0.31), corner(-0.243, 0.31), '#181416');
    }
    const rolls = wornAs(wear, WORN.panther, WORN.wheel);
    place(g, rig[id], compose(axle, spin), pos, tint, [u, tyreRadius, w], rolls);
  }
  if (a.rack) place(g, a.rack, body, base, tint, undefined, wornAs(wear, WORN.panther, WORN.hull));
  else place(g, rig.turret, traverse, pivot, tint, socket);
  if (!a.rack) place(g, rig.barrel, gun, move(gun, [0, 0, a.kick ?? 0], joint), tint, ROOF_JOINT);
  return pose;
}
