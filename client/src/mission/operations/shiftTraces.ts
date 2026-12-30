// Personal effects on the back wall. Nothing on the floor competes with a pickup or blocks a carry.
import { records } from '../../platform/lastShiftRecords.ts';
import { drawLettering } from '../keel/pixels.ts';
import type { G } from '../render/g.ts';
import { black, copper, dark, iron, steel } from '../wreck/kit.ts';
import { bone, brass, plate } from '../wreck/insignia.ts';
import { tape, wardCross } from '../wreck/walkStamps.ts';
import type { ExpeditionPlan, Room, Site } from './expeditionPlan.ts';
import { random } from './land.ts';
import { amber, canvas, enamel, ice, type Kit, pair, wallKit } from './shiftKit.ts';
import { remnant } from './shiftRelics.ts';
import { traceSites } from './traceSites.ts';

/** What the one who stayed left in their own hand: a job not ticked off, a shift's initials, a parcel's label. */
function writing(site: Site) {
  return canvas('writing/' + site, 240, 152, (b) => {
    const r = random(9251);
    const cut = site === 'cave';
    b.fillStyle = cut ? '#594037' : site === 'wreck' ? '#e4d9b9' : '#a6b7b2';
    b.fillRect(0, 0, 240, 152);
    for (let j = 0; j < 900; j++) {
      b.fillStyle = j % 2 ? '#402f2423' : '#f2d38525';
      b.fillRect(Math.floor(240 * r()), Math.floor(152 * r()), 1 + Math.floor(r() * (cut ? 24 : 7)), 1);
    }
    const line = (words: string, x: number, y: number, dot: number, tall: number, ink = '#18334f') =>
      drawLettering(b, words, ink, x, y, (words.length * 6 - 1) * dot, tall, false);
    if (cut) {
      // Each stroke shows bare metal over the shadow of its own cut.
      for (const [i, name] of records.cave.names.entries()) {
        const initials = name[0]! + name.split(' ')[1]![0]!;
        const x = 22 + (i % 3) * 74 + Math.floor(r() * 7),
          y = 10 + Math.floor(i / 3) * 47 + Math.floor(r() * 6);
        line(initials, x - 2, y - 2, 4, 32, '#291913');
        line(initials, x, y, 4, 32, '#f1be83');
      }
      return;
    }
    b.fillStyle = '#31465a50';
    for (let j = 40; j < 152; j += 37) b.fillRect(0, j, 240, 2);
    if (site === 'wreck') {
      line('WARD LIGHTS', 12, 12, 3, 21);
      line('OUT', 12, 49, 3, 21, '#862e21');
      line('S. ORR', 12, 86, 3, 21);
      line('DONE', 12, 123, 3, 21);
      b.fillStyle = '#18334f';
      b.fillRect(100, 119, 28, 28);
      b.fillStyle = '#e4d9b9';
      b.fillRect(103, 122, 22, 22);
    } else {
      line('SCHOOL SHOES', 12, 12, 3, 21);
      line('SIZE 04', 12, 49, 3, 21, '#29205f');
      line('FROM B. REN', 12, 86, 3, 21);
      b.fillStyle = '#29205f';
      for (let j = 0; j < 26; j++) b.fillRect(12 + j * 8, 122, 2 + (j % 3) * 2, 22);
    }
  });
}

export function drawing({ block, bar, panel }: Kit, site: Site) {
  if (site === 'cave') {
    // The night shift cut its initials in the plate. The tool is still in its spring clips.
    block(0, 1.75, 0, 1.04, 3.5, 0.51, iron);
    for (const s of pair) {
      block(s * 0.46, 1.75, 0.21, 0.1, 3.5, 0.22, copper);
      block(s * 0.655, 1.62, 0.22, 0.075, 1.6, 0.22, black);
    }
    block(0, 1.62, 0.27, 1.52, 1.29, 0.1, black);
    block(0, 1.62, 0.32, 1.43, 1.2, 0.045, copper);
    panel(writing(site), 0, 1.62, 0.346, 1.31, 0.83);
    for (const s of pair)
      for (const t of pair)
        bar([s * 0.61, 1.62 + t * 0.506, 0.34], [s * 0.61, 1.62 + t * 0.506, 0.377], 0.043, steel, 6);
    panel(tape(), 0, 2.46, 0.262, 0.76, 0.155);
    bar([-0.355, 0.745, 0.346], [0.12, 0.758, 0.346], 0.043, steel, 5);
    bar([0.12, 0.758, 0.346], [0.41, 0.77, 0.346], 0.067, brass, 6);
    for (const s of pair) block(s * 0.218, 0.76, 0.366, 0.042, 0.19, 0.137, iron);
    return;
  }
  if (site === 'wreck') {
    // The fitter's job card hangs from the inside of a locker door. Empty hooks face the bunk.
    block(0, 1.46, 0.155, 2.22, 2.58, 0.255, dark);
    block(-0.36, 1.46, 0.273, 1.44, 2.5, 0.094, plate);
    for (const s of pair) {
      block(-0.36 + s * 0.675, 1.46, 0.325, 0.044, 2.5, 0.065, steel);
      block(-0.36, 1.46 + s * 1.215, 0.325, 1.38, 0.055, 0.06, steel);
      block(0.69, 1.46 + s * 0.61, 0.29, 0.635, 1.15, 0.045, black);
    }
    for (let j = 0; j < 5; j++) block(-0.36, 0.48 + j * 0.07, 0.328, 0.71, 0.034, 0.033, black);
    panel(wardCross(), 0.697, 0.896, 0.319, 0.36, 0.36);
    bar([0.7, 2.43, 0.314], [0.7, 2.01, 0.355], 0.024, copper, 6);
    bar([0.7, 2.01, 0.355], [0.7, 2.11, 0.463], 0.025, brass, 6);
    panel(writing(site), -0.36, 1.56, 0.33, 1.08, 0.684);
    for (const s of pair) block(-0.36 + s * 0.453, 1.858, 0.341, 0.199, 0.065, 0.011, '#ae9160', 0, 0.36 * s);
    block(-0.36, 2.23, 0.335, 0.81, 0.27, 0.03, black);
    panel(enamel('FITTER', bone), -0.36, 2.23, 0.358, 0.74, 0.21);
  } else {
    // A parcel's label behind a pair of cargo straps.
    block(0, 1.5, 0.174, 2.32, 1.94, 0.215, iron);
    for (let j = 0; j < 9; j++) block(-1 + j * 0.25, 1.5, 0.284, 0.197, 1.86, 0.041, j % 2 ? plate : steel);
    block(0, 1.43, 0.316, 1.52, 1.12, 0.038, dark);
    panel(writing(site), 0, 1.49, 0.343, 1.37, 0.868);
    for (const s of pair) {
      block(0.88 * s, 1.5, 0.352, 0.157, 1.94, 0.06, copper);
      block(0.88 * s, 1.87, 0.38, 0.242, 0.24, 0.055, black);
      block(0.88 * s, 1.87, 0.417, 0.19, 0.05, 0.046, brass);
      block(0.55 * s, 1.009, 0.365, 0.21, 0.124, 0.035, steel);
    }
    panel(enamel('04:10', ice), 0, 2.203, 0.319, 0.85, 0.25);
    bar([-0.67, 0.75, 0.333], [0.67, 0.75, 0.333], 0.044, copper);
  }
}

function medicine({ block, bar, panel }: Kit) {
  // The ward's medicine for the night: nine doses, none of them given.
  block(0, 1.55, 0.12, 2.94, 2.88, 0.27, dark);
  block(0, 2.53, 0.238, 2.7, 0.63, 0.087, plate);
  panel(enamel('WARD', bone), 0, 2.53, 0.29, 1.35, 0.33);
  for (const s of pair) {
    panel(wardCross(), s * 1.099, 2.53, 0.29, 0.34, 0.34);
    block(s * 1.41, 1.6, 0.26, 0.079, 2.7, 0.153, steel);
    block(s * 0.631, 0.73, 0.27, 1.218, 0.89, 0.099, iron);
    block(s * 0.64, 0.972, 0.336, 0.71, 0.082, 0.072, black);
  }
  block(0, 1.718, 0.244, 2.54, 0.878, 0.072, black);
  for (let i = 0; i < 9; i++) {
    const u = (i - 4) * 0.267;
    block(u, 1.469, 0.315, 0.244, 0.135, 0.18, plate);
    bar([u, 1.515, 0.332], [u, 1.905, 0.332], 0.065, '#428384', 6);
    bar([u, 1.904, 0.332], [u, 1.997, 0.332], 0.074, bone, 6);
    block(u, 1.72, 0.399, 0.096, 0.104, 0.01, bone);
  }
  block(0, 2.116, 0.296, 1.94, 0.042, 0.086, ice);
  panel(tape(), 0, 1.275, 0.38, 2.57, 0.112);
  block(0.72, 0.741, 0.342, 0.85, 0.32, 0.034, black);
  panel(enamel('04:10', amber), 0.72, 0.741, 0.369, 0.76, 0.25);
}

// Two brothers' lamps. One came home.
export function lampRack({ block, bar, panel }: Kit) {
  block(0, 1.56, 0.05, 2.427, 2.04, 0.45, iron);
  panel(enamel('SAYE', bone), 0, 2.322, 0.292, 1.283, 0.276);
  for (const s of pair) {
    const x = 0.56 * s;
    block(x, 1.47, 0.27, 0.97, 1.135, 0.056, black);
    block(x, 2.027, 0.289, 0.112, 0.22, 0.09, brass);
    block(x, 0.82, 0.31, 0.98, 0.098, 0.1, steel);
    if (s === 1) continue;
    bar([x, 1.985, 0.36], [x - 0.215, 1.615, 0.36], 0.026, copper);
    bar([x, 1.985, 0.36], [x + 0.215, 1.615, 0.36], 0.026, copper);
    block(x, 1.403, 0.365, 0.514, 0.538, 0.129, copper);
    bar([x, 1.422, 0.422], [x, 1.422, 0.458], 0.175, brass, 10);
    bar([x, 1.422, 0.459], [x, 1.422, 0.474], 0.133, '#92a89b', 8);
    block(x + 0.143, 1.62, 0.421, 0.125, 0.067, 0.063, black, 0, 0.398);
  }
  panel(enamel('04:10', amber), 0, 0.656, 0.296, 0.746, 0.19);
  for (let i = 0; i < 3; i++) {
    const u = 0.27 + 0.16 * i + (i === 2 ? 0.234 : 0);
    bar([u - 0.032, 1.33, 0.31], [u + 0.044, 1.56, 0.31], 0.025, brass);
  }
}

// The old size is struck through in ink.
function bunkSlip() {
  return canvas('bunk-shoes', 156, 104, (b) => {
    b.fillStyle = '#dccdae';
    b.fillRect(0, 0, 156, 104);
    b.fillStyle = '#b8a989';
    for (let i = 0; i < 5; i++) b.fillRect(6, 21 + i * 19, 145, 1);
    b.fillRect(11, 4, 1, 96);
    b.fillStyle = '#776443';
    for (let i = 0; i < 8; i++) b.fillRect(3, 4 + i * 13, 4, 5);
    const blue = '#18334f';
    drawLettering(b, 'B. REN', blue, 21, 6, 70, 14, false);
    drawLettering(b, 'SIZE', blue, 21, 25, 46, 14, false);
    drawLettering(b, '03 04', blue, 22, 48, 116, 35, false);
    b.fillStyle = '#862e21';
    for (let i = 0; i < 56; i++) {
      b.fillRect(19 + i, 78 - Math.round(i * 0.57), 3, 5);
      b.fillRect(19 + i, 45 + Math.round(i * 0.59), 2, 3);
    }
    b.fillStyle = blue;
    for (let i = 0; i < 30; i++) b.fillRect(19 + 4 * i, 91, 1 + (i % 2), 6);
  });
}

function bunk({ block, bar, panel }: Kit) {
  block(0, 1.45, 0.165, 2.938, 2.28, 0.253, dark);
  block(0, 1.5, 0.277, 2.754, 1.336, 0.039, black);
  for (const s of pair) {
    block(1.431 * s, 1.45, 0.292, 0.09, 2.27, 0.113, steel);
    block(0, 1.5 + 0.709 * s, 0.29, 2.754, 0.132, 0.148, iron);
  }
  block(0, 0.99, 0.32, 2.634, 0.219, 0.1, '#898578');
  block(-0.93, 1.19, 0.346, 0.678, 0.24, 0.11, bone, 0, -0.064);
  for (let j = 0; j < 8; j++)
    block(0.289 + 0.145 * j, 1.5, 0.361, 0.133, 1.307, 0.121, j % 2 ? plate : steel, -0.023, j * 0.003);
  bar([0.19, 1.29, 0.423], [0.19, 1.655, 0.423], 0.031, brass, 5);
  block(-0.69, 1.65, 0.311, 0.81, 0.54, 0.022, bone);
  panel(bunkSlip(), -0.69, 1.65, 0.325, 0.79, 0.526);
  block(-0.696, 1.924, 0.338, 0.16, 0.047, 0.018, brass, 0, 0.09);
  bar([-0.859, 1.932, 0.338], [-0.788, 1.801, 0.337], 0.009, steel, 4);
  block(-0.082, 2.383, 0.305, 1.206, 0.289, 0.14, iron);
  panel(enamel('04:10', ice), -0.082, 2.383, 0.382, 1.14, 0.23);
  // A child's shoes, side by side at the foot of the pillow.
  for (const s of pair) {
    block(-0.2 + s * 0.13, 1.117, 0.4, 0.21, 0.035, 0.12, black);
    block(-0.2 + s * 0.13, 1.166, 0.4, 0.2, 0.07, 0.11, '#9c3a32');
    block(-0.25 + s * 0.13, 1.219, 0.4, 0.1, 0.06, 0.11, '#9c3a32');
    block(-0.2 + s * 0.13, 1.195, 0.46, 0.055, 0.016, 0.012, bone, 0, 0.4);
  }
  for (let j = 0; j < 3; j++) block(-0.73 + 0.116 * j, 0.591, 0.304, 0.054, 0.171, 0.064, amber);
}

export function traces(g: G, r: Room, plan: ExpeditionPlan) {
  const s = traceSites(plan).find((s) => s.room === r);
  if (!s) return;
  const kit = wallKit(g, s.x, s.z, s.side);
  if (s.type === 'trace') {
    drawing(kit, plan.site);
    // Mount toward the centre of the wall to keep the outboard frame clear.
    const offset = s.u > 0 ? -1.621 : 1.621;
    remnant(wallKit(g, s.x + offset * s.nz, s.z - offset * s.nx, s.side), plan.site);
  } else if (plan.site === 'wreck') medicine(kit);
  else if (plan.site === 'cave') lampRack(kit);
  else bunk(kit);
}
