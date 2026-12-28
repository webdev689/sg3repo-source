// Nine numbered clamps, nine lamps and a single punched card. Seen beside the hatch, the quiet discrepancies
// prefigure the reason to risk the sealed recording.
import { black, copper, edge, iron, steel, wire } from '../wreck/kit.ts';
import { bone, brass } from '../wreck/insignia.ts';
import type { Site } from './expeditionPlan.ts';
import { amber, enamel, ice, type Kit, pair } from './shiftKit.ts';

function lamps({ block, bar, panel }: Kit, x: number) {
  panel(enamel('LAMP RETURN', bone), x, 2.73, 0.33, 3.42, 0.56);
  for (let i = 0; i < 9; i++) {
    const u = x + (i - 4) * 0.453;
    const col = i === 6 ? copper : iron;
    block(u, 2.21, 0.34, 0.36, 0.36, 0.11, col);
    panel(enamel(String(i + 1), bone), u, 2.22, 0.41, 0.29, 0.21);
    for (const s of pair) bar([u + 0.081 * s, 2.03, 0.4], [u + 0.131 * s, 1.77, 0.42], 0.022, steel);
    bar([u, 1.27, 0.43], [u, 1.78, 0.43], 0.176, col, 6);
    bar([u, 1.32, 0.43], [u, 1.71, 0.43], 0.182, amber, 6);
    for (const s of pair) block(u + 0.107 * s, 1.5, 0.53, 0.017, 0.42, 0.027, black);
    block(u, 1.12, 0.38, 0.28, 0.17, 0.079, i === 6 ? '#db8652' : edge, 0, i === 6 ? 0.42 : 0);
  }
}

function belts({ block, panel, bar, g, p }: Kit, x: number) {
  panel(enamel('RESTRAINTS', bone), x, 2.73, 0.33, 3.66, 0.56);
  for (let i = 0; i < 9; i++) {
    const u = x + (i - 4) * 0.457;
    block(u, 2.08, 0.34, 0.31, 0.37, 0.082, iron);
    panel(enamel(String(i + 1), bone), u, 2.08, 0.39, 0.23, 0.19);
    bar([u, 1.88, 0.35], [u, 1.88, 0.48], 0.047, brass);
    if (i === 8) continue;
    const h = 0.93 + Math.sin(i) * 0.14;
    for (const s of pair) block(u + s * 0.084, 1.83 - h / 2, 0.41, 0.104, h, 0.047, '#976c46', 0, s * 0.047);
    block(u, 1.82 - h, 0.46, 0.28, 0.19, 0.074, steel);
    block(u, 1.82 - h, 0.51, 0.18, 0.092, 0.041, black);
    wire(g, [p(u - 0.062, 1.78, 0.41), p(u, 1.91, 0.44), p(u + 0.062, 1.78, 0.41)], 0.046, '#9e7b57');
  }
}

function punch({ block, panel, bar, g, p }: Kit, x: number) {
  panel(enamel('CLOCK IN', ice), x, 2.73, 0.33, 3.68, 0.58);
  block(x - 0.96, 1.43, 0.36, 1.21, 1.71, 0.27, iron);
  block(x - 0.96, 1.48, 0.53, 0.94, 1.39, 0.12, black);
  block(x - 0.96, 1.45, 0.62, 0.53, 0.99, 0.066, bone, 0, -0.08);
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 4; j++)
      block(x - 1.14 + j * 0.104 + i * 0.006, 1.69 - i * 0.086, 0.66, 0.044, 0.032, 0.018, j === 2 ? black : brass);
  block(x - 0.96, 0.94, 0.63, 0.81, 0.16, 0.15, copper);
  panel(enamel('04.10', amber), x - 0.96, 2.03, 0.63, 0.76, 0.21);
  block(x + 0.94, 1.44, 0.35, 1.29, 1.74, 0.23, edge);
  bar([x + 0.94, 1.59, 0.44], [x + 0.94, 1.59, 0.54], 0.49, black, 10);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    block(x + 0.94 + 0.39 * Math.sin(a), 1.59 + 0.39 * Math.cos(a), 0.56, 0.022, 0.073, 0.021, bone, 0, -a);
  }
  bar([x + 0.94, 1.59, 0.56], [x + 1.21, 1.74, 0.56], 0.023, ice);
  bar([x + 0.94, 1.59, 0.56], [x + 1.12, 1.49, 0.56], 0.031, bone);
  panel(enamel('DEFROST', bone), x + 0.94, 0.91, 0.49, 1.06, 0.23);
  wire(
    g,
    [
      p(x + 0.87, 0.62, 0.44),
      p(x + 0.66, 0.44, 0.46),
      p(x - 0.18, 0.41, 0.51),
      p(x - 0.46, 0.48, 0.62),
      p(x - 0.72, 0.87, 0.71),
    ],
    0.035,
    amber,
  );
}

export function timeClock(k: Kit, site: Site, x: number) {
  if (site === 'wreck') belts(k, x);
  else if (site === 'cave') lamps(k, x);
  else punch(k, x);
}
