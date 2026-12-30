// The sight turns above the original sprung hull. The outside turret shell encloses the
// camera, so only its lower hardware and the fitted gun belong inside the sight.
import type { VehicleState } from '../../rules/vehicles.ts';
import { bank, compose, move, place, tilt, turn, type Axes } from '../field/pantherRig.ts';
import { dot, mul, sub } from '../ordnance/kit.ts';
import type { G, Model, Picture, Point } from '../render/g.ts';
import { basis } from '../render/geometry.ts';
import { wornAs, WORN } from '../render/wornShader.ts';
import { alloy, black, chalk, chrome, dark, edge, iron, metal, paint, signal } from './mastiffMetal.ts';
import { ROOF_JOINT } from './pantherMount.ts';
import { gauge, SCALE } from '../field/meerkatGauge.ts';

interface Section {
  radius: number;
  top: number;
}
const rails = new WeakMap<Model, { detail: Model; profile: Section[]; ceiling: number }>();
const collars = [new WeakMap<Picture, Model>(), new WeakMap<Picture, Model>()] as const;

/** Lower guard of the roof bearing or periscope. Dimensions are metres from the optic.
 * The guard is fixed to the outer ring, independent of recoil, magnification and gun elevation. */
function collar(texture: Picture, tank: boolean): Model {
  const cache = collars[tank ? 1 : 0];
  const cached = cache.get(texture);
  if (cached) return cached;
  const { panel, tube, pipe, finish } = metal(texture, true);
  const bolt = (x: number, y: number, z: number, r: number) => {
    tube(black, [x, y, z], [x, y + 0.006, z], r, 10);
    tube(alloy, [x, y + 0.006, z], [x, y + 0.011, z], r * 0.68, 6);
    tube(dark, [x, y + 0.011, z], [x, y + 0.012, z], r * 0.31, 6);
  };
  if (tank) {
    // Sloped cheeks over the gun port, two inspection covers and a recessed cooling pack.
    panel(iron, 0, -0.54, -0.61, 1.67, 0.34, 0.58, 0.12);
    panel(paint, 0, -0.428, -0.63, 1.56, 0.119, 0.51, 0.05);
    panel(black, 0, -0.37, -0.652, 0.47, 0.026, 0.35, 0.009);
    panel(iron, 0, -0.353, -0.652, 0.435, 0.018, 0.327, 0.007);
    for (let i = 0; i < 7; i++) {
      const z = -0.79 + i * 0.043;
      panel(black, 0, -0.341, z, 0.38, 0.013, 0.031);
      panel(iron, 0, -0.333, z, 0.37, 0.012, 0.015, 0.003, tilt(-0.23));
    }
    for (const side of [-1, 1]) {
      const x = side * 0.52;
      panel(dark, x, -0.371, -0.61, 0.479, 0.108, 0.536, 0.038);
      panel(paint, x, -0.328, -0.617, 0.45, 0.094, 0.511, 0.042);
      panel(edge, x, -0.285, -0.84, 0.378, 0.014, 0.018, 0.005);
      panel(iron, x, -0.279, -0.664, 0.288, 0.007, 0.146, 0.003);
      panel(paint, x, -0.273, -0.664, 0.263, 0.008, 0.121, 0.003);
      for (const sign of [-1, 1]) for (const z of [-0.78, -0.54]) bolt(x + sign * 0.164, -0.281, z, 0.018);
      if (side < 0) {
        // Recessed filler, lock bar and the paint mark across cap and rim.
        const z = -0.668;
        tube(black, [x, -0.279, z], [x, -0.263, z], 0.101, 12);
        tube(alloy, [x, -0.263, z], [x, -0.251, z], 0.093, 12, 0.086);
        tube(dark, [x, -0.251, z], [x, -0.244, z], 0.079, 12);
        tube(iron, [x, -0.244, z], [x, -0.236, z], 0.068, 10, 0.059);
        panel(black, x, -0.235, z, 0.107, 0.009, 0.033, 0.004, turn(-0.29));
        panel(alloy, x, -0.225, z, 0.091, 0.016, 0.021, 0.006, turn(-0.29));
        panel(signal, x + 0.076, -0.249, z, 0.031, 0.008, 0.012);
        panel(chalk, x + 0.11, -0.267, z, 0.022, 0.009, 0.012);
        for (const sign of [-1, 1]) {
          panel(dark, x + sign * 0.131, -0.269, z, 0.016, 0.009, 0.082, 0.003);
          for (const dz of [-0.025, 0, 0.025]) panel(iron, x + sign * 0.131, -0.262, z + dz, 0.015, 0.006, 0.009);
        }
      } else {
        // Hinged service hatch with a retained handle and two inset hinges.
        for (const sign of [-1, 1]) {
          const u = x + sign * 0.088;
          panel(iron, u, -0.265, -0.636, 0.042, 0.02, 0.078, 0.009);
          tube(alloy, [u, -0.265, -0.64], [u, -0.22, -0.66], 0.012, 8);
          tube(iron, [u - 0.03, -0.271, -0.737], [u + 0.03, -0.271, -0.737], 0.011, 8);
          tube(alloy, [u - 0.012, -0.271, -0.737], [u + 0.012, -0.271, -0.737], 0.012, 8);
        }
        tube(iron, [x - 0.091, -0.22, -0.66], [x + 0.091, -0.22, -0.66], 0.013, 8);
        tube(black, [x - 0.054, -0.22, -0.66], [x + 0.054, -0.22, -0.66], 0.015, 8);
        panel(signal, x - 0.16, -0.278, -0.667, 0.046, 0.009, 0.091);
        panel(chalk, x - 0.16, -0.271, -0.64, 0.046, 0.005, 0.012);
      }
    }
  } else {
    // Low, narrow twin bearing guards on the Panther, with a drive cable and clamped guide.
    panel(dark, 0, -0.289, -0.337, 0.79, 0.119, 0.37, 0.049);
    panel(iron, 0, -0.244, -0.34, 0.73, 0.063, 0.357, 0.027);
    panel(black, 0, -0.214, -0.41, 0.306, 0.013, 0.148, 0.006);
    for (const s of [-1, 1]) bolt(0.139 * s, -0.209, -0.459, 0.011);
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.037;
      panel(iron, x, -0.207, -0.41, 0.016, 0.012, 0.118, 0.003, bank(0.2));
      panel(alloy, x + 0.004, -0.201, -0.41, 0.003, 0.002, 0.11);
    }
    panel(dark, 0, -0.207, -0.335, 0.273, 0.019, 0.015, 0.005);
    panel(iron, 0, -0.198, -0.335, 0.26, 0.006, 0.007);
    for (const side of [-1, 1]) {
      const x = side * 0.294;
      panel(black, x, -0.238, -0.37, 0.196, 0.119, 0.341, 0.038);
      panel(paint, x, -0.208, -0.37, 0.175, 0.086, 0.326, 0.031);
      panel(iron, x, -0.165, -0.414, 0.108, 0.014, 0.144, 0.006);
      for (const sign of [-1, 1]) bolt(x + sign * 0.055, -0.165, -0.498, 0.011);
      if (side < 0) {
        // Power lead is clamped at the motor, then drops back into the bearing.
        panel(dark, x, -0.156, -0.42, 0.078, 0.01, 0.114, 0.004);
        tube(black, [x, -0.158, -0.438], [x, -0.14, -0.438], 0.032, 8);
        tube(alloy, [x, -0.14, -0.438], [x, -0.133, -0.438], 0.026, 6);
        tube(iron, [x, -0.133, -0.438], [x, -0.12, -0.438], 0.021, 8);
        pipe(
          black,
          0.012,
          [x, -0.128, -0.438],
          [x, -0.112, -0.426],
          [x, -0.112, -0.39],
          [x + 0.018, -0.133, -0.348],
          [x + 0.023, -0.167, -0.333],
        );
        tube(iron, [x, -0.112, -0.418], [x, -0.112, -0.397], 0.014, 8);
        tube(signal, [x, -0.112, -0.415], [x, -0.112, -0.41], 0.015, 8);
      } else {
        for (let j = 0; j < 3; j++) {
          const z = -0.454 + 0.036 * j;
          panel(black, x, -0.156, z, 0.079, 0.007, 0.018);
          panel(iron, x, -0.151, z - 0.007, 0.082, 0.007, 0.01, 0.002, tilt(-0.3));
        }
      }
      const u = side * 0.183;
      tube(dark, [u, -0.197, -0.49], [u, -0.197, -0.25], 0.021, 10);
      for (const z of [-0.453, -0.34]) {
        tube(chrome, [u, -0.197, z], [u, -0.197, z + 0.021], 0.024, 10);
        tube(iron, [u, -0.197, z + 0.004], [u, -0.197, z + 0.017], 0.025, 10);
      }
      panel(signal, x, -0.163, -0.311, 0.091, 0.009, 0.013);
      panel(alloy, x, -0.163, -0.292, 0.091, 0.009, 0.006);
    }
  }
  const result = finish();
  cache.set(texture, result);
  return result;
}

/** Close-up fasteners on the original roof lip and lifting eyes on the tank's front plate.
 * These use the hull's model metres and take the same suspension travel, dirt and dents. */
function rail(hull: Model, tank: boolean) {
  const known = rails.get(hull);
  if (known) return known;
  const { panel, tube, finish } = metal(hull.texture, true);
  for (const side of [-1, 1]) {
    const x = side * (tank ? 0.412 : 0.285);
    const y = tank ? 1.129 : 2.149;
    const z = tank ? -1.34 : -0.98;
    const half = tank ? 0.111 : 0.118;
    const h = tank ? 0.107 : 0.089;
    const r = tank ? 0.021 : 0.015;
    panel(dark, x, y, z, half * 2 + 0.111, 0.057, 0.122, 0.017);
    panel(paint, x, y + 0.031, z, half * 2 + 0.092, 0.032, 0.11, 0.011);
    for (const d of [-1, 1]) {
      const p = x + d * half;
      tube(iron, [p, y + 0.04, z], [p, y + h, z - 0.029], r, 8);
      tube(alloy, [p, y + h, z - 0.029], [p - d * 0.038, y + h + 0.026, z - 0.036], r, 8);
      tube(black, [p, y + 0.046, z + 0.029], [p, y + 0.052, z + 0.029], 0.012, 8);
      tube(chrome, [p, y + 0.052, z + 0.029], [p, y + 0.057, z + 0.029], 0.008, 6);
    }
    const u = half - 0.038;
    tube(alloy, [x - u, y + h + 0.026, z - 0.036], [x + u, y + h + 0.026, z - 0.036], r, 8);
    tube(iron, [x - u * 0.65, y + h + 0.026, z - 0.036], [x + u * 0.65, y + h + 0.026, z - 0.036], r + 0.003, 8);
    if (!tank) {
      panel(black, side * 0.716, 2.201, -1.091, 0.172, 0.023, 0.129, 0.009);
      panel(iron, side * 0.716, 2.215, -1.091, 0.158, 0.015, 0.113, 0.005);
      for (const dz of [-0.035, 0, 0.035]) panel(dark, side * 0.716, 2.225, -1.091 + dz, 0.13, 0.006, 0.015);
    }
  }
  // Bound each ten-centimetre layer of the actual mesh, including lifting eyes.
  // A single bounding box would put the entire nose as high as the roof.
  const detail = finish();
  const layers = new Map<number, Section>();
  const size = tank ? SCALE : 1;
  for (const { vertices } of [hull, detail]) {
    for (let i = 0; i < vertices.length; i += 8) {
      const y = size * vertices[i + 1]!;
      const layer = Math.floor(y * 10);
      let edge = layers.get(layer);
      if (!edge) {
        edge = { radius: 0, top: y };
        layers.set(layer, edge);
      }
      edge.radius = Math.max(edge.radius, size * Math.hypot(vertices[i]!, vertices[i + 2]!));
      edge.top = Math.max(edge.top, y);
    }
  }
  const profile = [...layers.values()];
  const result = { detail, profile, ceiling: Math.max(...profile.map((layer) => layer.top)) };
  rails.set(hull, result);
  return result;
}

export function gunnerDeck(
  g: Pick<G, 'cam' | 'model' | 'quad'>,
  car: VehicleState,
  hull: Model,
  tint: Point,
  mount: { body: Axes; base: Point },
) {
  const tank = car.frame === 'meerkat';
  const wear = wornAs(car.roam, tank ? WORN.meerkat : WORN.panther, WORN.hull);
  const { cam } = g;
  const eye: Point = [cam.x, cam.y, cam.z];
  const height = tank ? gauge.joint[1] * SCALE + 0.86 : ROOF_JOINT[1] + 0.16;
  const drop = mount.base[1] + height - cam.y;
  const { detail, profile, ceiling } = rail(hull, tank);
  const { F, R, U } = basis({ ...cam, roll: 0 });
  const normal = mul(mount.body[1], tank ? 1 / SCALE : 1);
  // The shot can be depressed through our own armour. Stop only the lower view at
  // the edge of the guard. Rotate about the eye so the platform keeps its full span.
  // The eye stays vertical as the deck banks. Resolve its height and offset in
  // the sprung frame, leaving a clear cone around the reticle on cross-slopes.
  // Near the suspension limits a vertical eye can enter the plane of the
  // grab rails. Re-establish the bearing gap along the roof normal first.
  // A negative height above the rail would invalidate the angular bound.
  const lift = Math.max(0, ceiling + 0.16 - height * normal[1]);
  const above = height * normal[1] + lift;
  const offset = height * Math.hypot(normal[0], normal[2]);
  let limit = tank ? 0.31 : 0.2;
  for (const { radius, top } of profile) {
    limit = Math.min(limit, Math.atan2(above - top, radius + offset) - 0.065);
  }
  const pitch = Math.atan2(dot(normal, F), dot(normal, U));
  const stop = Math.max(0, -pitch - limit);
  const guard = stop ? compose(turn(cam.yaw), compose(tilt(-stop), turn(-cam.yaw))) : undefined;
  const lowered: Point = drop > 1e-6 ? [mount.base[0], mount.base[1] - drop, mount.base[2]] : mount.base;
  const base = lift ? sub(lowered, mul(normal, lift)) : lowered;
  const axes = guard ? compose(guard, mount.body) : mount.body;
  const at = guard ? move(guard, sub(base, eye), eye) : base;
  place(g, hull, axes, at, tint, undefined, wear);
  place(g, detail, axes, at, tint, undefined, wear);
  // The bearing lags with the actual gun and banks with the sprung platform.
  // Limit its travel at the edge of the periscope while the barrel catches up.
  const lag = 0.17 * Math.sin(car.turret.yaw - cam.yaw);
  const roll = -0.125 * Math.tanh(4 * dot(normal, R));
  const ring = compose(turn(cam.yaw + lag), compose(tilt(Math.min(0, cam.pitch + 0.044)), bank(roll)));
  place(g, collar(hull.texture, tank), ring, eye, tint);
}
