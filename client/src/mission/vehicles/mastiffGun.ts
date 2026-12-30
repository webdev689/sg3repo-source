// The right elbow houses the breech. There is no wrist or weapon stock behind it. The left wrist and
// four fingers close on a post bolted into the jacket, ahead of the bolt and clear of the hot barrel.
import { bank, tilt } from '../field/pantherRig.ts';
import type { Point } from '../render/g.ts';
import { alloy, amber, black, chalk, chrome, dark, edge, iron, paint, signal, type Metal } from './mastiffMetal.ts';

export const ELBOW: Point = [0.61, 0.025, 0.067];
export const WRIST: Point = [-0.705, -0.116, -1.023];
export const BORE = 2.36;

/** The upper link between shoulder and elbow on both sides. */
export function upper({ panel, tube, hub, pipe, fine }: Metal) {
  panel(dark, 0, -0.465, 0, 0.42, 0.895, 0.48, 0.113);
  panel(iron, 0, -0.444, -0.166, 0.49, 0.596, 0.347, 0.081);
  hub(0, -1, 0, 0.229, 0.225);
  for (const s of [-1, 1]) {
    tube(chrome, [s * 0.143, -0.205, 0.205], [s * 0.152, -0.942, 0.173], 0.064);
    tube(iron, [s * 0.143, -0.175, 0.205], [s * 0.151, -0.574, 0.188], 0.094);
    if (!fine) continue;
    tube(alloy, [s * 0.15, -0.522, 0.191], [s * 0.151, -0.573, 0.188], 0.104);
    pipe(
      black,
      0.036,
      [s * 0.227, -0.225, 0],
      [s * 0.297, -0.407, -0.107],
      [s * 0.278, -0.748, -0.049],
      [s * 0.186, -0.909, 0.057],
    );
  }
}

/** The outer shield on the left forearm covers the paired extending rams. */
export function brace({ panel, tube, pipe, fine }: Metal) {
  panel(dark, 0, -0.384, 0, 0.442, 0.711, 0.442, 0.09);
  panel(paint, 0, -0.425, -0.087, 0.531, 0.775, 0.472, 0.114);
  panel(edge, 0, -0.4, -0.29, 0.415, 0.55, 0.129, 0.064);
  panel(signal, 0, -0.451, -0.361, 0.4, 0.112, 0.022);
  panel(chalk, 0, -0.566, -0.361, 0.4, 0.04, 0.022);
  for (const s of [-1, 1]) {
    tube(iron, [s * 0.147, -0.147, 0.16], [s * 0.148, -0.712, 0.15], 0.104);
    tube(chrome, [s * 0.148, -0.708, 0.15], [s * 0.125, -0.934, 0.081], 0.065);
    if (fine) {
      tube(alloy, [s * 0.215, -0.642, -0.159], [s * 0.286, -0.642, -0.159], 0.069);
      tube(black, [s * 0.286, -0.642, -0.159], [s * 0.297, -0.642, -0.159], 0.04, 6);
      pipe(black, 0.031, [s * 0.254, -0.174, -0.027], [s * 0.286, -0.623, -0.011], [s * 0.167, -0.835, 0.061]);
      for (let i = 0; i < 3; i++) panel(black, s * 0.104, -0.224 - 0.065 * i, -0.361, 0.131, 0.035, 0.024);
    }
  }
  if (fine) {
    // Paired inspection straps wrap the exposed back of the support arm behind the rams.
    for (const y of [-0.29, -0.565]) {
      panel(iron, 0, y, 0.224, 0.464, 0.064, 0.105, 0.023);
      for (const x of [-0.169, 0.169]) tube(alloy, [x, y, 0.276], [x, y, 0.292], 0.027, 6);
      panel(signal, 0, y, 0.28, 0.088, 0.034, 0.011);
    }
    tube(chrome, [0, -0.234, 0.235], [0, -0.675, 0.235], 0.029, 8);
  }
  tube(dark, [0, -0.72, 0], [0, -0.977, 0], 0.188, 10);
  tube(alloy, [0, -0.875, 0], [0, -0.927, 0], 0.211, 10);
}

/** Linked rounds arc from the feed box over the right side of the elbow. */
function belt({ tube, panel }: Metal) {
  panel(dark, 0.612, 0.007, -0.517, 0.186, 0.099, 0.336, 0.03);
  panel(iron, 0.309, 0.235, -0.52, 0.131, 0.17, 0.329, 0.033);
  for (let k = 0; k < 9; k++) {
    const a = -0.53 + 0.246 * k;
    const x = 0.42 + 0.229 * Math.sin(a);
    const y = 0.018 + 0.268 * Math.cos(a);
    tube(amber, [x, y, -0.395], [x, y, -0.572], 0.027, 7);
    tube(chrome, [x, y, -0.572], [x, y, -0.638], 0.023, 6, 0.002);
    panel(dark, x, y, -0.471, 0.072, 0.064, 0.048, 0, bank(-a));
  }
  // Two catches on the feed cover. A white pointer marks the latch that frees the box.
  for (const z of [-0.68, -0.29]) {
    panel(alloy, 0.753, -0.128, z, 0.066, 0.083, 0.119);
    panel(black, 0.791, -0.12, z, 0.019, 0.033, 0.065);
  }
  for (const s of [-1, 1]) panel(chalk, 0.788, -0.311, -0.484 + s * 0.047, 0.012, 0.031, 0.121, 0, tilt(0.684 * s));
}

export function receiver(m: Metal) {
  const { panel, tube, hub, pipe, fine } = m;
  hub(...ELBOW, 0.254, 0.264);
  panel(iron, 0.288, 0.014, -0.165, 0.822, 0.515, 0.655, 0.102);
  panel(dark, 0, 0, -0.432, 0.551, 0.619, 1.12, 0.093);
  panel(paint, 0, 0.199, -0.5, 0.626, 0.268, 1.017, 0.063);
  panel(iron, 0, 0.32, -0.489, 0.386, 0.14, 0.974, 0.057);
  panel(black, 0, 0.395, -0.465, 0.267, 0.036, 0.826);
  panel(alloy, 0, 0.431, -0.186, 0.295, 0.066, 0.117, 0.029);
  panel(iron, 0, -0.253, -0.708, 0.464, 0.224, 0.681, 0.048);
  tube(iron, [0, 0, -0.804], [0, 0, -1.499], 0.265, 12, 0.23);
  tube(dark, [0, 0, -0.915], [0, 0, -1.002], 0.302, 12);
  tube(signal, [0, 0, -1.209], [0, 0, -1.29], 0.273, 12);
  tube(black, [0, 0, -1.393], [0, 0, -1.502], 0.258, 12);
  // Staggered armoured feed box beneath the right sleeve and a loop of exposed links.
  panel(iron, 0.444, -0.293, -0.464, 0.478, 0.638, 0.745, 0.089);
  panel(paint, 0.616, -0.298, -0.455, 0.252, 0.532, 0.729, 0.058);
  panel(dark, 0.746, -0.294, -0.475, 0.034, 0.382, 0.478);
  for (const z of [-0.69, -0.29]) panel(alloy, 0.771, -0.294, z, 0.035, 0.421, 0.05);
  panel(signal, 0.776, -0.333, -0.486, 0.018, 0.213, 0.26);
  panel(black, -0.284, 0.009, -0.456, 0.068, 0.215, 0.566, 0.028);
  panel(iron, -0.32, 0.096, -0.471, 0.078, 0.083, 0.511, 0.027);
  if (fine) {
    belt(m);
    for (let k = 0; k < 10; k++) panel(alloy, 0, 0.417, -0.312 - 0.061 * k, 0.257, 0.041, 0.023);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      panel(iron, 0.259 * Math.sin(a), 0.259 * Math.cos(a), -1.105, 0.084, 0.045, 0.161, 0, bank(-a));
    }
    for (const s of [-1, 1]) {
      pipe(
        black,
        0.036,
        [0.548, 0.083 * s, 0.021],
        [0.761, 0.181 * s, 0.038],
        [0.817, 0.212 * s, -0.264],
        [0.659, 0.17 * s, -0.425],
      );
    }
    panel(chalk, -0.32, 0.233, -0.396, 0.016, 0.099, 0.224);
    panel(chalk, -0.32, 0.233, -0.587, 0.016, 0.099, 0.05);
    tube(iron, [-0.319, -0.135, -0.21], [-0.319, -0.135, -0.754], 0.046);
    tube(alloy, [-0.319, -0.135, -0.346], [-0.319, -0.135, -0.627], 0.053);
  }
  if (fine) {
    // Recessed rear service plate and a latch on the rail. The pilot looks at these up close.
    panel(black, 0, 0.047, 0.137, 0.384, 0.308, 0.028, 0.024);
    panel(iron, 0, 0.047, 0.157, 0.332, 0.262, 0.028, 0.017);
    for (const side of [-1, 1]) {
      for (const y of [-0.047, 0.14]) {
        const x = side * 0.127;
        tube(alloy, [x, y, 0.17], [x, y, 0.181], 0.018, 6);
        panel(black, x, y, 0.182, 0.021, 0.005, 0.004);
      }
      panel(chalk, side * 0.089, 0.431, -0.125, 0.025, 0.037, 0.009, 0, bank(-side * 0.36));
    }
    panel(black, 0, 0.063, 0.174, 0.181, 0.095, 0.016);
    for (let i = -1; i <= 1; i++) panel(alloy, 0, 0.064 + i * 0.026, 0.185, 0.149, 0.011, 0.012);
    panel(dark, 0, 0.426, -0.122, 0.094, 0.047, 0.016);
    panel(signal, 0, 0.427, -0.111, 0.054, 0.018, 0.011);
  }
}

export function fist({ panel, tube, fine }: Metal) {
  // The support hand and its post move together. Neither protrudes into the pilot's sight.
  for (const y of [-0.369, 0.184]) panel(iron, -0.328, y, -1.026, 0.432, 0.103, 0.165, 0.039);
  tube(black, [-0.46, -0.368, -1.026], [-0.46, 0.19, -1.026], 0.073);
  tube(amber, [-0.46, 0.146, -1.026], [-0.46, 0.225, -1.026], 0.085);
  // Palm and knuckles. The thumb comes over the rear of the post, opposite the four curled tips.
  const [x, y, z] = WRIST;
  tube(dark, [x - 0.083, y, z], [x + 0.16, y, z], 0.184, 10);
  panel(iron, -0.609, -0.097, -1.018, 0.198, 0.399, 0.261, 0.047);
  panel(paint, -0.671, -0.109, -1.053, 0.123, 0.332, 0.213, 0.036);
  for (let finger = 0; finger < 4; finger++) {
    const at = 0.032 - 0.092 * finger;
    panel(alloy, -0.543, at, -1.139, 0.238, 0.082, 0.112, 0.022);
    panel(edge, -0.416, at, -1.121, 0.105, 0.08, 0.109, fine ? 0.025 : 0);
    panel(iron, -0.367, at, -1.023, 0.094, 0.076, 0.172, 0.021);
    panel(dark, -0.412, at, -0.937, 0.125, 0.073, 0.069, fine ? 0.017 : 0);
    if (fine) tube(black, [-0.481, at, -1.19], [-0.481, at, -1.204], 0.021, 6);
  }
  panel(alloy, -0.538, 0.078, -0.914, 0.184, 0.107, 0.111, 0.029, bank(0.216));
  panel(iron, -0.444, 0.094, -0.963, 0.121, 0.104, 0.129, 0.029, tilt(0.23));
}

export function barrel({ tube, panel, fine }: Metal) {
  const sleeve = (color: number, from: number, to: number, r: number, n = 12) =>
    tube(color, [0, 0, -from], [0, 0, -to], r, n);
  sleeve(black, 1.27, 2.16, 0.122);
  for (let i = 0; i < 5; i++) sleeve(i === 0 ? alloy : dark, 1.49 + i * 0.073, 1.536 + i * 0.073, 0.19 - 0.01 * i);
  sleeve(alloy, 1.885, 1.977, 0.145);
  sleeve(iron, 1.966, 2.285, 0.185);
  sleeve(dark, 2.285, BORE - 0.014, 0.201);
  sleeve(alloy, BORE - 0.014, BORE - 0.008, 0.154);
  sleeve(black, BORE - 0.008, BORE, 0.104);
  if (!fine) return;
  // The slotted guards run over the cooling rings. They slide back with the barrel.
  for (const side of [-1, 1]) {
    panel(iron, side * 0.171, 0, -1.661, 0.044, 0.143, 0.357, 0.019);
    for (let i = 0; i < 3; i++) panel(black, side * 0.194, 0, -1.57 - i * 0.092, 0.014, 0.067, 0.047, 0, tilt(-0.28));
  }
  sleeve(signal, 1.871, 1.906, 0.149);
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      panel(black, 0.179 * Math.sin(a), 0.179 * Math.cos(a), -2.04 - 0.09 * j, 0.076, 0.018, 0.054, 0, bank(-a));
    }
}

/** The bright bolt seen through the port travels farther than the whole gun. */
export function bolt({ panel }: Metal) {
  panel(chrome, -0.325, -0.018, -0.556, 0.036, 0.121, 0.27, 0.026);
  panel(dark, -0.343, -0.018, -0.519, 0.026, 0.076, 0.067);
}
