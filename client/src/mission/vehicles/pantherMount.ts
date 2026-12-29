// The Panther posed on whatever ground it stands on: the hull on its springs, each wheel at its own height, and the
// turret on its ring and the gun in it, or what it carries in their place.
import type { Model, Point } from '../render/g.ts';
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
const trunnion: Point = [0, 2.519, -0.293];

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
  /** How far up into the hull its spring has let it, metres. Without one it stands on the ground under it. */
  readonly lift?: number | undefined;
}

export function mountPanther(
  g: Drawer,
  rig: PantherRig,
  a: PantherPose,
  wheel: (index: number) => WheelPose,
  floor: (x: number, z: number) => number,
) {
  const { x, y, z, yaw, tint, wear } = a;
  const body = compose(turn(yaw), compose(tilt(a.pitch), bank(a.roll)));
  const base: Point = [x, y, z];
  const hull = (u: number, v: number, w: number) => move(body, [u, v, w], base);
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
    const { steer, travel, x: cx, z: cz, lift } = wheel(i);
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
  const traverse = compose(body, turn(a.gunYaw));
  const pivot = move(body, socket, base);
  pivot[1] -= a.sag;
  if (a.rack) place(g, a.rack, body, base, tint, undefined, wornAs(wear, WORN.panther, WORN.hull));
  else place(g, rig.turret, traverse, pivot, tint, socket);
  const joint = move(traverse, [0, trunnion[1] - socket[1], trunnion[2] - socket[2]], pivot);
  const gun = compose(traverse, tilt(a.gunPitch));
  if (!a.rack) place(g, rig.barrel, gun, move(gun, [0, 0, a.kick ?? 0], joint), tint, trunnion);
  return { hull, gun, joint };
}
