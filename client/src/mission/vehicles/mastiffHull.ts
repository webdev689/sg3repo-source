// Mastiff 07. The armoured pressure cell sits low between two unequal shoulder shields.
// Each jump unit sits on its own trunnion outboard of the gearbox, under a louvred intake.
import { bank, compose, tilt, turn } from '../field/pantherRig.ts';
import { along, heading, norm } from '../ordnance/kit.ts';
import type { Point } from '../render/g.ts';
import {
  alloy,
  amber,
  black,
  chalk,
  chrome,
  dark,
  edge,
  hot,
  iron,
  lens,
  paint,
  signal,
  type Metal,
} from './mastiffMetal.ts';

/** The mouth and thrust line in the swivelling cell's coordinates. The jet starts inside the lip. */
export function mastiffJet(side: number) {
  const exit: Point = [side * 0.96, 0.37, 1.39];
  return { exit, axis: norm([side * 0.18, -1, 0.56]) };
}

/** A heat shield over the gimbal, then a flared bell with a recessed throat and overlapping petals. */
function nozzle({ fine, panel, tube }: Metal, s: number) {
  const { exit, axis } = mastiffJet(s);
  const at = (distance: number) => along(exit, axis, -distance);
  const [x, y, z] = at(0.606);
  tube(dark, [x - 0.342, y, z], [x + 0.342, y, z], 0.281, 10);
  tube(iron, at(0.614), at(0.379), 0.331, 12, 0.275);
  tube(alloy, at(0.39), at(0.316), 0.286, 12, 0.271);
  tube(black, at(0.327), at(0.191), 0.222, 10, 0.211);
  if (!fine) {
    tube(iron, at(0.25), at(0.012), 0.231, 6, 0.317);
    tube(black, at(0.013), exit, 0.226);
    return;
  }
  tube(alloy, [x + s * 0.334, y, z], [x + s * 0.38, y, z], 0.184, 10);
  tube(black, [x + s * 0.38, y, z], [x + s * 0.397, y, z], 0.123);
  tube(signal, [x + s * 0.397, y, z], [x + s * 0.411, y, z], 0.069, 6);
  tube(iron, at(0.291), at(0.238), 0.247, 10);
  tube(hot, at(0.192), at(0.181), 0.167, 10);
  tube(black, at(0.18), at(0.163), 0.133, 10);
  for (let i = 0; i < 10; i++) {
    const frame = heading(axis, (Math.PI * i) / 5);
    const petal = along(at(0.148), frame[1], 0.228);
    panel(i % 2 ? dark : iron, ...petal, 0.179, 0.067, 0.234, 0, compose(frame, tilt(-0.28)));
    const lip = along(at(i % 2 ? 0.029 : 0.033), frame[1], 0.253);
    panel(i % 2 ? alloy : iron, ...lip, 0.188, 0.096, 0.058, 0, frame);
  }
}

function booster(m: Metal, s: number) {
  const { fine, panel, tube, pipe } = m;
  const x = 0.83 * s;
  // Each unit hangs off a short bridge. The outboard shoe protects the feed lines from the shoulder.
  panel(dark, x, 1.61, 0.936, 0.8, 1.483, 0.824, 0.169);
  panel(paint, x, 1.776, 1.073, 0.821, 1.263, 0.681, 0.162);
  panel(edge, x, 2.294, 0.981, 0.747, 0.356, 0.902, 0.125, tilt(-0.136));
  panel(iron, 1.19 * s, 1.531, 0.927, 0.194, 1.079, 0.634, 0.091, bank(-s * 0.095));
  panel(black, x, 1.719, 1.412, 0.589, 0.731, 0.067, 0.104);
  panel(hot, x, 1.695, 1.451, 0.406, 0.502, 0.018);
  const rows = fine ? 6 : 4;
  for (let j = 0; j < rows; j++)
    panel(iron, x, 1.402 + (0.624 * (j + 0.5)) / rows, 1.477, 0.51, 0.453 / rows, 0.093, 0, tilt(0.42));
  panel(iron, x, 1.156, 1.346, 0.846, 0.312, 0.313, 0.102, tilt(-0.173));
  panel(signal, x, 1.146, 1.508, 0.502, 0.106, 0.02, 0, tilt(-0.173));
  nozzle(m, s);
  if (!fine) return;
  // Canted warning bars on the heat shield. A recessed lift handle spans the intake cap.
  for (const i of [-1, 0, 1])
    panel(black, x + i * 0.135, 1.148, 1.522, 0.064, 0.118, 0.008, 0, compose(tilt(-0.173), bank(-0.49 * s)));
  panel(dark, x, 2.456, 0.954, 0.379, 0.048, 0.472, 0, tilt(-0.136));
  pipe(alloy, 0.035, [x, 2.465, 0.822], [x, 2.551, 0.822], [x, 2.512, 1.122], [x, 2.409, 1.122]);
  panel(chalk, x, 2.244, 1.446, 0.34, 0.073, 0.017, 0, tilt(-0.136));
  for (const k of [-1, 1]) {
    const side = x + k * 0.335;
    tube(alloy, [side, 1.28, 1.202], [side, 0.871, 1.256], 0.051, 6);
    tube(chrome, [side, 1.987, 1.399], [side, 1.987, 1.44], 0.03, 6);
  }
  // Braided return and the thinner hard line, turning down to the gimbal.
  pipe(
    black,
    0.062,
    [1.18 * s, 2.023, 1.168],
    [1.328 * s, 1.875, 1.222],
    [1.343 * s, 1.243, 1.263],
    [1.169 * s, 0.98, 1.174],
  );
  pipe(
    alloy,
    0.035,
    [1.216 * s, 1.89, 1.011],
    [1.339 * s, 1.727, 1.019],
    [1.338 * s, 1.229, 1.067],
    [1.201 * s, 0.982, 1.074],
  );
  panel(signal, 1.34 * s, 1.442, 1.155, 0.139, 0.081, 0.325, 0.024);
}

/** The shop number is cut into the shoulder and the rear armour. */
function number({ panel }: Metal, x: number, y: number, z: number, s: number) {
  const stroke = (dx: number, dy: number, w: number, h: number, a = 0) =>
    panel(chalk, x + s * dx, y + dy, z, w, h, 0.009, 0, bank(a * s));
  for (const a of [-1, 1]) {
    stroke(-0.103 + a * 0.063, 0, 0.036, 0.213);
    stroke(-0.103, a * 0.096, 0.129, 0.035);
  }
  stroke(0.093, 0.096, 0.152, 0.035);
  stroke(0.097, -0.012, 0.044, 0.223, -0.39);
}

export function cell(m: Metal) {
  const { fine, panel, tube, pipe, hub } = m;
  // Relative to the waist bearing, 2.5 metres up.
  tube(black, [0, -0.14, 0], [0, 0.48, 0], 0.5, 12, 0.59);
  tube(alloy, [0, 0.05, 0], [0, 0.18, 0], 0.56, 12);
  panel(dark, 0, 0.93, 0.02, 1.47, 1.55, 1.09, 0.33);
  panel(paint, 0, 1.41, 0.03, 1.7, 1.43, 1.25, 0.32);
  panel(iron, 0, 1.65, 0.14, 2.34, 0.63, 0.98, 0.18);
  panel(iron, 0, 1.79, -0.34, 1.46, 0.91, 0.89, 0.26, tilt(0.15));
  panel(black, 0, 1.8, -0.68, 1.24, 0.71, 0.49, 0.21, tilt(0.13));
  // A deep eye and two independent short baseline rangefinders under a peaked brow.
  panel(paint, 0, 2.17, -0.34, 1.41, 0.34, 1.19, 0.145, tilt(-0.17));
  panel(edge, 0, 2.29, -0.22, 0.82, 0.15, 0.78, 0.07, tilt(-0.17));
  panel(iron, 0, 1.76, -0.925, 1.03, 0.34, 0.1, 0.11);
  panel(black, 0, 1.76, -0.986, 0.92, 0.216, 0.05, 0.08);
  panel(lens, -0.119, 1.77, -1.02, 0.51, 0.093, 0.022, 0.034);
  tube(dark, [0.259, 1.764, -0.99], [0.259, 1.764, -1.072], 0.142, 10);
  tube(lens, [0.259, 1.764, -1.073], [0.259, 1.764, -1.083], 0.089, 10);
  panel(iron, 0, 1.27, -0.659, 1.21, 0.59, 0.44, 0.19, tilt(-0.31));
  panel(paint, -0.13, 1.31, -0.771, 0.92, 0.42, 0.32, 0.135, tilt(-0.31));
  panel(chalk, -0.356, 1.32, -0.943, 0.14, 0.33, 0.019, 0, tilt(-0.31));
  panel(dark, 0, 1.01, 0.72, 1.31, 1.6, 0.54, 0.16);
  panel(iron, 0, 1.21, 0.968, 0.66, 1.59, 0.34, 0.105);
  panel(paint, 0, 1.56, 1.139, 0.58, 0.68, 0.14, 0.08);
  panel(signal, 0, 1.29, 1.213, 0.45, 0.056, 0.01);
  panel(black, 0, 0.85, 1.14, 0.53, 0.53, 0.07, 0.068);
  if (fine) {
    number(m, 0, 1.6, 1.214, 1);
    // A metal bezel under the glass with two notches along its lower edge.
    tube(alloy, [0.259, 1.764, -1.064], [0.259, 1.764, -1.078], 0.116, 10);
    for (const k of [-1, 1]) panel(black, 0.259 + k * 0.052, 1.676, -1.08, 0.022, 0.031, 0.009);
    for (let i = 0; i < 6; i++) panel(alloy, 0, 0.667 + 0.071 * i, 1.186, 0.437, 0.03, 0.04, 0, tilt(0.32));
    for (let j = 0; j < 4; j++) panel(black, -0.088 + j * 0.074, 1.3, -0.95, 0.042, 0.142, 0.016, 0, tilt(-0.31));
    for (const s of [-1, 1]) {
      pipe(dark, 0.052, [0.19 * s, 0.47, 0.94], [0.2 * s, 0.22, 0.79], [0.36 * s, 0.12, 0.4]);
      tube(iron, [s * 0.396, 2.023, 0.559], [s * 0.364, 2.38, 0.617], 0.044);
      tube(dark, [s * 0.364, 2.36, 0.617], [s * 0.391, s === 1 ? 2.88 : 2.64, 0.82], 0.019, 5, 0.009);
    }
  }
  for (const s of [-1, 1]) {
    const x = 1.14 * s;
    // A cast shoulder fork, spaced armour and a separate blast lip.
    hub(x, 1.56, -0.02, 0.315, 0.423);
    panel(dark, x, 1.93, -0.02, 0.81, 0.67, 1.08, 0.16, bank(-s * 0.19));
    panel(s === 1 ? signal : paint, x, 2.065, -0.093, 0.835, 0.63, 1.19, 0.145, bank(-s * 0.17));
    panel(s === 1 ? signal : edge, 1.467 * s, 1.89, -0.056, 0.216, 0.6, 1.04, 0.092, bank(-s * 0.21));
    panel(iron, x, 1.726, -0.55, 0.66, 0.112, 0.32, 0.04);
    panel(black, x, 1.765, -0.722, 0.45, 0.081, 0.037);
    panel(amber, x, 1.77, -0.745, 0.28, 0.038, 0.024);
    panel(iron, 1.157 * s, 2.342, -0.066, 0.51, 0.142, 0.91, 0.048, bank(-s * 0.17));
    if (s === -1) {
      for (const d of [-0.09, 0.1]) panel(chalk, x + d, 2.05, -0.692, 0.106, 0.44, 0.015, 0, bank(-0.29));
    } else if (fine) number(m, x, 2.07, -0.693, -1);
    booster(m, s);
    panel(iron, 0.686 * s, 1.749, -0.645, 0.21, 0.76, 0.33, 0.088, bank(-0.18 * s));
    if (!fine) continue;
    for (const k of [-1, 1]) tube(chrome, [x + k * 0.274, 2.06, -0.694], [x + k * 0.274, 2.06, -0.709], 0.029, 6);
    for (let j = 0; j < 5; j++) {
      panel(black, 1.613 * s, 1.921, -0.335 + j * 0.138, 0.041, 0.245, 0.073, 0.016, bank(-s * 0.21));
      panel(black, x, 2.414, -0.338 + j * 0.14, 0.373, 0.022, 0.095, 0, bank(-s * 0.17));
    }
    pipe(
      alloy,
      0.035,
      [x - 0.14, 2.351, 0.379],
      [x - 0.14, 2.468, 0.379],
      [x + 0.14, 2.468, 0.379],
      [x + 0.14, 2.312, 0.379],
    );
  }
}

/** Hinged at the top of the cell. */
export function hatch({ panel, tube }: Metal) {
  panel(iron, 0, 0.045, -0.309, 0.68, 0.086, 0.625, 0.073);
  panel(paint, 0, 0.099, -0.315, 0.566, 0.041, 0.495, 0.044);
  tube(black, [-0.36, 0.052, 0], [0.36, 0.052, 0], 0.071);
  panel(chrome, 0, 0.144, -0.479, 0.256, 0.045, 0.052);
}

export function hips({ panel, hub, tube, fine }: Metal) {
  panel(iron, 0, -0.184, 0.024, 1.48, 0.54, 0.886, 0.16);
  panel(paint, 0, -0.225, -0.449, 0.611, 0.47, 0.257, 0.115, tilt(-0.18));
  panel(dark, 0, -0.196, 0.43, 0.903, 0.325, 0.195, 0.087);
  hub(0, -0.196, 0.074, 0.8, 0.247);
  for (const s of [-1, 1]) {
    panel(paint, s * 0.647, -0.243, -0.212, 0.38, 0.545, 0.601, 0.095, bank(0.18 * s));
    panel(dark, s * 0.647, -0.28, -0.514, 0.244, 0.151, 0.027);
    if (!fine) continue;
    tube(chrome, [s * 0.42, -0.137, 0.459], [s * 0.42, -0.137, 0.54], 0.058, 6);
    // Service lids on the top of the waist bearing, visible from the lower glass.
    const x = s * 0.397;
    panel(dark, x, 0.089, -0.133, 0.347, 0.021, 0.384, 0.009);
    panel(iron, x, 0.101, -0.133, 0.319, 0.018, 0.359, 0.008);
    for (const z of [-0.245, -0.18, -0.115]) panel(black, x, 0.112, z, 0.195, 0.008, 0.03);
    panel(signal, x, 0.112, -0.026, 0.083, 0.008, 0.024);
    for (const d of [-1, 1]) tube(alloy, [x + 0.129 * d, 0.109, -0.274], [x + 0.129 * d, 0.12, -0.274], 0.016, 6);
  }
}

// The long bones run along local -Y from one pin to the next, one unit apart.
export function thigh({ panel, tube, hub, fine }: Metal) {
  panel(dark, 0, -0.466, 0, 0.41, 0.91, 0.454, 0.098);
  panel(paint, 0, -0.466, -0.151, 0.557, 0.649, 0.415, 0.131, tilt(-0.08));
  panel(iron, 0, -0.508, -0.359, 0.404, 0.305, 0.038, 0.067);
  panel(alloy, 0, -0.484, -0.385, 0.235, 0.048, 0.025);
  hub(0, -0.981, 0, 0.311, 0.246);
  if (fine) {
    // The central damper sits behind the knee, between the two outboard rams.
    tube(dark, [0, -0.277, 0.18], [0, -0.693, 0.251], 0.131);
    tube(chrome, [0, -0.681, 0.25], [0, -0.967, 0.145], 0.075);
    tube(signal, [0, -0.614, 0.239], [0, -0.67, 0.248], 0.136);
  }
  for (const s of [-1, 1]) {
    tube(iron, [s * 0.182, -0.12, 0.183], [s * 0.209, -0.616, 0.251], 0.099);
    tube(chrome, [s * 0.209, -0.616, 0.251], [s * 0.192, -0.933, 0.094], 0.062);
    if (fine) panel(edge, 0.262 * s, -0.48, -0.07, 0.073, 0.572, 0.269, 0.035, turn(0.13 * s));
  }
}

export function shin({ panel, tube, fine }: Metal) {
  panel(iron, 0, -0.513, 0, 0.45, 1, 0.413, 0.092);
  panel(paint, 0, -0.427, -0.113, 0.609, 0.798, 0.548, 0.13, tilt(0.087));
  panel(dark, 0, -0.09, -0.339, 0.586, 0.52, 0.313, 0.136);
  panel(edge, 0, -0.067, -0.437, 0.535, 0.412, 0.217, 0.12);
  panel(signal, 0, -0.126, -0.549, 0.315, 0.093, 0.02);
  panel(iron, 0, -0.652, -0.33, 0.411, 0.285, 0.165, 0.068);
  for (const s of [-1, 1]) {
    tube(chrome, [s * 0.188, -0.18, 0.155], [s * 0.236, -0.872, 0.234], 0.068);
    tube(iron, [s * 0.219, -0.496, 0.19], [s * 0.236, -0.909, 0.24], 0.106);
    panel(dark, s * 0.269, -0.48, -0.087, 0.1, 0.572, 0.332, 0.035);
    panel(alloy, s * 0.308, -0.499, -0.081, 0.055, 0.44, 0.182, 0.025);
    if (!fine) continue;
    for (let j = 0; j < 3; j++) panel(black, s * 0.337, -0.428 - j * 0.069, -0.086, 0.019, 0.031, 0.126);
  }
  if (fine) {
    for (let i = 0; i < 3; i++) panel(black, 0, -0.583 - 0.068 * i, -0.418, 0.298, 0.033, 0.036);
    panel(paint, 0, -0.671, 0.226, 0.321, 0.411, 0.159, 0.076, tilt(-0.093));
    panel(dark, 0, -0.661, 0.31, 0.229, 0.21, 0.025, 0, tilt(-0.093));
    for (let i = 0; i < 3; i++) panel(alloy, 0, -0.599 - i * 0.06, 0.32 + i * 0.006, 0.197, 0.026, 0.029);
  }
}

export function foot({ hub, panel, fine }: Metal) {
  hub(0, 0, 0, 0.323, 0.193);
  panel(dark, 0, -0.21, -0.066, 0.704, fine ? 0.19 : 0.22, 1.172, 0.08);
  panel(iron, 0, -0.108, -0.172, 0.688, 0.25, 0.887, 0.089, tilt(-0.141));
  if (fine) {
    // Recessed heel strip and the dark pads seen under a lifted shoe. Keep the sole at -0.32 m.
    panel(black, 0, -0.202, 0.526, 0.481, 0.109, 0.03);
    panel(amber, 0, -0.19, 0.544, 0.323, 0.038, 0.015);
    for (let i = 0; i < 4; i++) panel(black, 0, -0.309, 0.393 - i * 0.228, 0.501, 0.022, 0.144);
  }
  for (const s of [-1, 1]) {
    // The toe rolls forward a little before it leaves the ground at a sprint.
    panel(paint, 0.18 * s, -0.163, -0.509, 0.322, 0.19, 0.566, 0.06, tilt(-0.209));
    panel(dark, 0.181 * s, -0.273, -0.602, 0.326, 0.086, 0.403, 0.03);
    panel(alloy, s * 0.193, -0.159, 0.324, 0.238, 0.224, 0.338, 0.067);
    if (!fine) continue;
    panel(amber, 0.182 * s, -0.201, -0.772, 0.169, 0.049, 0.026);
    for (let i = 0; i < 5; i++) panel(black, 0.32 * s, -0.284, 0.403 - i * 0.191, 0.122, 0.072, 0.107);
  }
}
