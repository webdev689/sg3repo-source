// Interchangeable right forearms on the same elbow pin. The support post bolts through
// the lower saddle and the left side of each jacket. All distances are from the trunnion.
import type { MastiffArms } from '../../rules/vehicles.ts';
import { cos, PI, sin } from '../field/kit.ts';
import { bank, tilt } from '../field/pantherRig.ts';
import type { Model, Point } from '../render/g.ts';
import { barrel, bolt, BORE, ELBOW, receiver } from './mastiffGun.ts';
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

const LONG = 2.64,
  HEAVY = 2.88,
  SHORT = 2.12;
type Build = (m: Metal) => void;
type Load = Exclude<MastiffArms, 'machine'>;

// A short translating pointer reads heat, or the time left on the siege loading stroke.
// The channel sits high enough to be read through the glass, even on the stubby launcher.
const gauges: Record<Load, Point> = {
  repeater: [-0.104, 0.355, 0.106],
  siege: [0, 0.425, 0.093],
  salvo: [-0.153, 0.352, 0.068],
};
export const DRUM: Point = [0.302, 0.158, 0];

function saddle({ panel, hub, tube, pipe, fine }: Metal, arms: Load) {
  hub(...ELBOW, 0.254, 0.264);
  panel(iron, 0.34, -0.027, -0.165, 0.76, 0.433, 0.598, 0.092);
  panel(dark, 0, -0.132, -0.533, 0.54, 0.45, 1.206, 0.082);
  panel(iron, -0.099, -0.302, -0.95, 0.365, 0.211, 0.37, 0.05);
  panel(iron, -0.183, 0.146, -1.01, 0.181, 0.16, 0.234, 0.034);
  if (!fine) return;
  // The socket feeds flexible lines from the elbow to the weapon, behind the armoured box.
  pipe(black, 0.035, [0.66, -0.083, 0.091], [0.852, -0.192, 0.06], [0.841, -0.227, -0.32], [0.459, -0.228, -0.35]);
  tube(alloy, [0.82, -0.226, -0.32], [0.712, -0.226, -0.328], 0.054);
  for (const z of [-0.95, -1.082]) {
    tube(alloy, [-0.283, -0.32, z], [-0.302, -0.32, z], 0.035, 6);
    tube(black, [-0.302, -0.32, z], [-0.305, -0.32, z], 0.018, 6);
  }
  const [x, y, z] = gauges[arms];
  panel(dark, x, y, z - 0.127, 0.324, 0.114, 0.247, 0.022);
  panel(alloy, x, y, z, 0.3, 0.087, 0.016, 0.014);
  panel(black, x, y, z + 0.011, 0.279, 0.07, 0.011);
  for (let i = -3; i <= 3; i++)
    panel(
      i === 3 ? hot : i === 2 ? amber : chrome,
      x + i * 0.038,
      y + 0.012,
      z + 0.02,
      0.015,
      i % 3 ? 0.016 : 0.03,
      0.008,
    );
}

function pointer({ panel }: Metal) {
  panel(chrome, 0, 0, 0.03, 0.032, 0.035, 0.012);
  panel(chrome, 0, -0.02, 0.03, 0.051, 0.017, 0.012);
}

function sleeves({ tube }: Metal) {
  return (hue: number, rear: number, front: number, radius: number, end = radius) =>
    tube(hue, [0, 0, -rear], [0, 0, -front], radius, 12, end);
}

// A long fluted sleeve, a split receiver and an exposed silver carrier on the inboard rail.
// The feed sits outside the arm. Oversize brass heads are visible over the magazine lip.
function repeater(m: Metal) {
  const { panel, tube, fine } = m;
  saddle(m, 'repeater');
  panel(paint, 0, 0.095, -0.515, 0.512, 0.413, 1.12, 0.085);
  panel(dark, 0.011, 0.286, -0.55, 0.365, 0.1, 1.016, 0.026);
  panel(black, -0.28, 0.035, -0.42, 0.078, 0.191, 0.66);
  panel(iron, 0.445, -0.112, -0.597, 0.398, 0.666, 0.787, 0.065);
  panel(paint, 0.587, -0.032, -0.573, 0.19, 0.619, 0.786, 0.048);
  panel(dark, 0.409, 0.209, -0.515, 0.312, 0.187, 0.614, 0.04);
  for (const s of [-1, 1]) {
    panel(iron, s * 0.141, 0.348, -0.707, 0.118, 0.152, 0.976, 0.038);
    panel(edge, s * 0.141, 0.421, -0.639, 0.096, 0.04, 0.841, 0.015);
    panel(chalk, s * 0.141, 0.448, -0.31, 0.079, 0.016, 0.122);
    panel(paint, s * 0.225, 0.148, -0.779, 0.148, 0.159, 0.662, 0.032);
    panel(dark, s * 0.142, 0.436, -1.019, 0.111, 0.114, 0.11, 0.026);
    panel(lens, s * 0.142, 0.463, -0.956, 0.071, 0.019, 0.025);
  }
  const ring = sleeves(m);
  ring(iron, 0.94, 1.435, 0.235, 0.193);
  ring(alloy, 1.12, 1.204, 0.247);
  if (!fine) return;
  for (let i = 0; i < 5; i++) {
    const x = 0.248 + i * 0.083;
    const y = 0.31 + 0.052 * sin((i * PI) / 4);
    tube(amber, [x, y, -0.274], [x, y, -0.592], 0.039);
    tube(chrome, [x, y, -0.592], [x, y, -0.689], 0.038, 8, 0.007);
    tube(dark, [x, y, -0.372], [x, y, -0.429], 0.048);
    tube(black, [x, y, -0.282], [x, y, -0.271], 0.019, 6);
    panel(iron, -0.261, 0.163, -0.27 - i * 0.119, 0.066, 0.04, 0.071);
  }
  for (const z of [-0.277, -0.876]) {
    panel(black, 0.68, -0.057, z, 0.033, 0.528, 0.059);
    panel(alloy, 0.697, 0.145, z, 0.035, 0.127, 0.078);
    panel(signal, 0.717, 0.168, z, 0.011, 0.047, 0.044);
  }
  for (const s of [-1, 1]) {
    panel(dark, s * 0.14, 0.44, -0.529, 0.049, 0.024, 0.276);
    for (let i = 0; i < 3; i++) panel(black, s * 0.241, 0.174, -0.84 - i * 0.091, 0.134, 0.13, 0.042, 0, tilt(-0.33));
  }
  panel(dark, 0.117, 0.329, -0.04, 0.121, 0.184, 0.214, 0.026);
  tube(alloy, [0.117, 0.331, 0.066], [0.117, 0.331, 0.102], 0.053, 8);
  tube(black, [0.117, 0.331, 0.102], [0.117, 0.331, 0.112], 0.036, 6);
  panel(lens, 0.117, 0.331, 0.119, 0.051, 0.012, 0.014);
}

function repeaterBolt({ panel, tube }: Metal) {
  panel(chrome, 0, 0.359, -0.672, 0.129, 0.095, 0.578, 0.022);
  panel(dark, 0, 0.411, -0.554, 0.061, 0.012, 0.171);
  for (let i = 0; i < 4; i++) panel(alloy, 0, 0.42, -0.68 - i * 0.061, 0.125, 0.031, 0.027);
  panel(signal, 0, 0.419, -0.412, 0.111, 0.023, 0.052);
  panel(alloy, -0.309, 0.029, -0.56, 0.049, 0.151, 0.327, 0.021);
  tube(black, [-0.302, 0.04, -0.461], [-0.354, 0.04, -0.461], 0.04, 6);
}

function repeaterTube(m: Metal) {
  const { panel, fine } = m;
  const ring = sleeves(m);
  ring(dark, 1.214, 2.493, 0.134, 0.087);
  ring(chrome, 1.389, 1.736, 0.143);
  ring(iron, 1.55, 2.102, 0.17, 0.135);
  ring(signal, 2.085, 2.136, 0.14);
  ring(alloy, 2.432, 2.59, 0.147);
  ring(dark, 2.586, LONG - 0.009, 0.158);
  ring(black, LONG - 0.009, LONG, 0.073);
  if (!fine) return;
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4;
    panel(dark, 0.149 * sin(a), 0.149 * cos(a), -1.744, 0.053, 0.053, 0.371, 0, bank(-a));
    panel(black, 0.14 * sin(a), 0.14 * cos(a), -2.509, 0.049, 0.019, 0.089, 0, bank(-a));
  }
  ring(iron, 2.222, 2.276, 0.117);
  ring(chrome, 2.262, 2.29, 0.121);
}

// The siege gun's yoke is wider than its barrel. Two hydraulic slides run through the fixed
// rail caps. A transverse block opens over the loading well once the barrel has recoiled.
function siege(m: Metal) {
  const { panel, tube, fine } = m;
  saddle(m, 'siege');
  panel(iron, 0, 0.016, -0.484, 0.694, 0.665, 1.121, 0.119);
  panel(paint, 0, 0.154, -0.559, 0.708, 0.416, 1.13, 0.084);
  panel(black, 0, 0.358, -0.521, 0.348, 0.08, 0.664, 0.021);
  panel(dark, 0.554, -0.174, -0.668, 0.411, 0.637, 0.718, 0.069);
  panel(paint, 0.697, -0.114, -0.664, 0.218, 0.535, 0.742, 0.076);
  panel(signal, 0.771, -0.124, -0.635, 0.086, 0.266, 0.493);
  const ring = sleeves(m);
  ring(iron, 0.914, 1.455, 0.291);
  ring(dark, 1.267, 1.413, 0.328);
  for (const s of [-1, 1]) {
    const x = s * 0.258;
    panel(dark, x, 0.339, -0.566, 0.205, 0.239, 1.252, 0.049);
    panel(paint, x, 0.371, -0.259, 0.191, 0.244, 0.631, 0.045);
    tube(iron, [x, 0.384, -0.417], [x, 0.384, -1.276], 0.101, 10);
    tube(alloy, [x, 0.384, -1.211], [x, 0.384, -1.307], 0.113, 10);
    panel(signal, x, 0.494, -0.185, 0.133, 0.02, 0.369);
    if (!fine) continue;
    for (let i = 0; i < 3; i++) panel(black, x, 0.506, -0.074 - 0.105 * i, 0.123, 0.013, 0.049);
    tube(dark, [x, 0.383, 0.05], [x, 0.383, 0.079], 0.086, 10);
    tube(alloy, [x, 0.383, 0.079], [x, 0.383, 0.09], 0.068, 10);
    tube(iron, [x, 0.383, 0.09], [x, 0.383, 0.102], 0.047, 6);
    panel(chalk, x, 0.383, 0.105, 0.014, 0.068, 0.011, 0, bank(s * 0.72));
    for (let i = 0; i < 4; i++) {
      panel(black, s * 0.349, 0.098, -0.224 - i * 0.145, 0.031, 0.184, 0.072, 0, tilt(0.35));
      panel(alloy, x, 0.471, -0.742 - i * 0.103, 0.128, 0.028, 0.039);
    }
  }
  if (!fine) return;
  for (let i = 0; i < 3; i++) {
    panel(black, 0.818, -0.124, -0.462 - i * 0.146, 0.023, 0.261, 0.073, 0, tilt(0.43));
    panel(iron, 0, 0.399, -0.358 - i * 0.136, 0.272, 0.016, 0.065);
  }
  tube(amber, [0, 0.394, -0.259], [0, 0.394, -0.748], 0.084, 10);
  tube(iron, [0, 0.394, -0.748], [0, 0.394, -0.844], 0.075, 10, 0.012);
  tube(chrome, [0, 0.394, -0.314], [0, 0.394, -0.361], 0.086, 10);
}

function block({ panel }: Metal) {
  panel(iron, 0, 0.45, -0.497, 0.324, 0.093, 0.671, 0.028);
  panel(edge, 0, 0.498, -0.477, 0.289, 0.023, 0.566);
  panel(dark, 0, 0.514, -0.462, 0.193, 0.016, 0.354);
  for (const s of [-1, 1]) panel(chalk, s * 0.075, 0.527, -0.476, 0.042, 0.013, 0.221);
  panel(signal, 0, 0.506, -0.233, 0.232, 0.021, 0.051);
}

function siegeTube(m: Metal) {
  const { panel, tube, fine } = m;
  const ring = sleeves(m);
  ring(black, 1.014, 2.672, 0.241, 0.213);
  ring(alloy, 1.351, 1.974, 0.263);
  ring(iron, 1.782, 2.188, 0.292, 0.239);
  ring(dark, 2.073, 2.223, 0.264);
  ring(signal, 2.167, 2.209, 0.271);
  for (const s of [-1, 1]) {
    const x = s * 0.258;
    tube(chrome, [x, 0.384, -1.195], [x, 0.384, -1.768], 0.063);
    tube(dark, [x, 0.384, -1.683], [x, 0.384, -1.823], 0.102);
    panel(iron, s * 0.208, 0.236, -1.752, 0.224, 0.393, 0.167, 0.035, bank(-s * 0.34));
  }
  for (let i = 0; i < 3; i++) {
    const z = -2.41 - i * 0.177;
    panel(iron, 0, 0, z, 0.723, 0.571, 0.161, 0.132);
    if (fine)
      for (const s of [-1, 1]) {
        panel(black, s * 0.357, 0, z, 0.024, 0.267, 0.101);
        panel(black, 0, s * 0.28, z, 0.312, 0.029, 0.085);
      }
  }
  ring(dark, 2.796, HEAVY - 0.022, 0.254);
  ring(chrome, HEAVY - 0.022, HEAVY - 0.014, 0.197);
  ring(black, HEAVY - 0.014, HEAVY, 0.164);
}

// The grenade launcher has a graduated quadrant on the left and six exposed chamber caps
// turning behind a fixed index mark. Their repeated geometry meets at each detent.
function salvo(m: Metal) {
  const { panel, tube, fine } = m;
  saddle(m, 'salvo');
  panel(iron, 0.086, -0.036, -0.509, 0.74, 0.518, 0.947, 0.093);
  panel(paint, -0.169, 0.088, -0.574, 0.298, 0.478, 1.128, 0.083);
  panel(iron, 0.302, 0.154, -0.779, 0.663, 0.619, 0.226, 0.107);
  panel(paint, 0.491, -0.145, -0.647, 0.409, 0.606, 0.516, 0.101);
  panel(dark, 0.319, 0.452, -0.279, 0.124, 0.082, 0.737, 0.029);
  panel(signal, 0.319, 0.47, 0.101, 0.101, 0.074, 0.08, 0.016);
  const ring = sleeves(m);
  ring(dark, 0.889, 1.377, 0.276);
  ring(paint, 1.178, 1.415, 0.283);
  // End stops and scale are on the fixed side of the turntable.
  for (const x of [-0.272, -0.083]) {
    panel(dark, x, 0.337, -0.579, 0.044, 0.352, 0.138, 0.018);
    panel(alloy, x, 0.493, -0.582, 0.066, 0.08, 0.151, 0.022);
  }
  for (let i = 0; i < 4; i++) panel(i === 3 ? amber : edge, -0.175, 0.347 + i * 0.051, -0.577, 0.163, 0.019, 0.043);
  if (!fine) return;
  for (let i = 0; i < 5; i++) {
    panel(black, -0.321, 0.107, -0.308 - 0.111 * i, 0.024, 0.138, 0.065, 0, tilt(-0.24));
    panel(alloy, 0.618, -0.083, -0.48 - i * 0.084, 0.162, 0.039, 0.047);
  }
  panel(chalk, 0.319, 0.471, 0.144, 0.044, 0.031, 0.011);
}

function drum({ panel, tube, fine }: Metal) {
  tube(dark, [0, 0, -0.699], [0, 0, 0.078], 0.287, 12);
  tube(iron, [0, 0, 0.068], [0, 0, 0.101], 0.276, 12);
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3,
      x = sin(a),
      y = cos(a);
    const cap = (color: number, back: number, front: number, radius: number) =>
      tube(color, [0.181 * x, 0.181 * y, back], [0.181 * x, 0.181 * y, front], radius, 12);
    cap(black, 0.088, 0.116, 0.092);
    cap(amber, 0.116, 0.127, 0.072);
    if (!fine) continue;
    cap(iron, 0.127, 0.133, 0.056);
    cap(chrome, 0.133, 0.14, 0.024);
    panel(paint, 0.282 * x, 0.282 * y, -0.289, 0.137, 0.054, 0.638, 0.016, bank(-a));
    panel(signal, 0.282 * x, 0.282 * y, -0.074, 0.136, 0.066, 0.051, 0, bank(-a));
  }
  tube(black, [0, 0, 0.094], [0, 0, 0.152], 0.084, 12);
  tube(alloy, [0, 0, 0.152], [0, 0, 0.173], 0.062, 6);
  tube(dark, [0, 0, 0.173], [0, 0, 0.18], 0.03, 6);
}

function salvoTube(m: Metal) {
  const { panel, fine } = m;
  const ring = sleeves(m);
  ring(iron, 1.14, 1.915, 0.204);
  for (let i = 0; i < 4; i++) ring(i === 0 ? signal : dark, 1.462 + 0.091 * i, 1.512 + 0.091 * i, 0.219);
  ring(paint, 1.823, 2.011, 0.244);
  ring(dark, 1.997, SHORT - 0.025, 0.249);
  ring(alloy, SHORT - 0.025, SHORT - 0.018, 0.204);
  ring(black, SHORT - 0.018, SHORT, 0.181);
  if (!fine) return;
  for (let i = 0; i < 10; i++) {
    const a = (i * PI) / 5;
    panel(black, sin(a) * 0.24, cos(a) * 0.24, -1.919, 0.075, 0.031, 0.113, 0, bank(-a));
  }
}

// Outboard of the existing orange shoulder shield. The booster and the lifting eye stay clear.
function shoulder({ panel, tube, fine }: Metal, arms: Load) {
  panel(dark, 1.58, 2.026, -0.034, 0.174, 0.544, 0.9, 0.061);
  if (arms === 'siege') {
    for (const z of [-0.24, 0.157]) {
      tube(iron, [1.728, 1.695, z], [1.728, 2.343, z], 0.182, 10);
      tube(chrome, [1.728, 2.316, z], [1.728, 2.421, z], 0.115);
      tube(black, [1.728, 2.411, z], [1.728, 2.476, z], 0.148, 10);
      if (fine) for (const y of [1.784, 2.218]) tube(signal, [1.728, y, z], [1.728, y + 0.052, z], 0.193, 10);
    }
    return;
  }
  if (arms === 'salvo') {
    for (const y of [1.91, 2.182])
      for (const z of [-0.298, -0.023, 0.252]) {
        tube(iron, [1.627, y, z], [1.839, y, z], 0.13, 10);
        tube(amber, [1.836, y, z], [1.863, y, z], 0.095);
        if (fine) tube(black, [1.86, y, z], [1.873, y, z], 0.064);
      }
    return;
  }
  panel(paint, 1.706, 2.101, -0.113, 0.277, 0.312, 1.034, 0.068);
  panel(dark, 1.712, 2.1, -0.628, 0.236, 0.225, 0.082, 0.043);
  tube(lens, [1.712, 2.1, -0.657], [1.712, 2.1, -0.68], 0.072, 10);
  if (fine)
    for (let j = 0; j < 4; j++) panel(black, 1.846, 2.101, 0.201 - 0.139 * j, 0.021, 0.19, 0.064, 0, tilt(0.302));
}

export const weapons = {
  machine: { receiver, barrel, action: bolt, bore: BORE, kick: 0.068, slide: 0.057 },
  repeater: { receiver: repeater, barrel: repeaterTube, action: repeaterBolt, bore: LONG, kick: 0.078, slide: 0.11 },
  siege: { receiver: siege, barrel: siegeTube, action: block, bore: HEAVY, kick: 0.127, slide: 0.249 },
  salvo: { receiver: salvo, barrel: salvoTube, action: drum, bore: SHORT, kick: 0.062, slide: 0.093 },
} as const;

export function fit(arms: MastiffArms, fine: boolean, build: (make: Build) => Model) {
  const { receiver, barrel, action } = weapons[arms];
  const extra = arms !== 'machine';
  return {
    receiver: build(receiver),
    barrel: build(barrel),
    action: fine || arms === 'salvo' ? build(action) : undefined,
    gear: extra ? build((m) => shoulder(m, arms)) : undefined,
    gauge: extra && fine ? { needle: build(pointer), at: gauges[arms] } : undefined,
  };
}
