// What the last crew left behind. These details attach to the compartment plan: they never decide where a
// chair, a shelf or a machine can go. A room's last unbroken wall carries the signs of the work once done there.
import type { G, Point } from '../render/g.ts';
import { black, dark, iron, edge, copper, wire, steel } from '../wreck/kit.ts';
import { bone, brass, plate } from '../wreck/insignia.ts';
import { spike } from '../wreck/crystal.ts';
import { skin } from '../wreck/skins.ts';
import { stamp } from '../wreck/stamps.ts';
import { records } from '../../platform/lastShiftRecords.ts';
import { drawLettering } from '../keel/pixels.ts';
import { gouge, hand, names, puddle, tagBoard, tape, tally, toolShadows, wardCross } from '../wreck/walkStamps.ts';
import { bypasses, outerWorks, siteNames, workplaces, type Room, type Site } from './expeditionPlan.ts';
import { random } from './land.ts';
import { alarm, amber, canvas, deck, enamel, hues, ice, type Kit, pair, wallKit } from './shiftKit.ts';
import { bulkhead } from './shiftHull.ts';
import { coldStore, evidenceWall, flightDeck, register, winders } from './shiftEvidence.ts';

function frayed(k: Kit, u: number, y: number, id: number) {
  const { g, p, block } = k,
    r = random(id);
  block(u, y, 0.61, 1.11, 0.58, 1.22, iron, 0, -0.15);
  for (let j = 0; j < 8; j++) {
    const x = u + r() * 0.78 - 0.39,
      t = y - 2.72 - 1.49 * r(),
      d = 0.65 + r() * 0.76;
    wire(
      g,
      [
        p(x, y - 0.14, 0.61),
        p(x + 0.21, y - 0.54, 0.91),
        p(x - 0.19, y - 1.28, d + 0.3),
        p(x + 0.36, t + 0.78, d),
        p(x + 0.47, t, d + 0.19),
      ],
      0.036 + r() * 0.047,
      j === 1 ? copper : black,
    );
    if (j % 3 === 0) block(x + 0.46, t + 0.038, d + 0.19, 0.093, 0.23, 0.11, brass);
  }
}

// The same shift number appears on the time clock, dining trays and return lift.
function shiftBoard(k: Kit, site: Site) {
  const { block, panel, bar } = k;
  block(0, 3.18, 0.13, 8.87, 5.78, 0.22, black);
  block(0, 3.18, 0.22, 8.67, 5.38, 0.12, iron);
  // The stencil alphabet has no lowercase. Keep the full name on two plates.
  const name = siteNames[site].toUpperCase();
  const cut = site === 'derelict' ? name.indexOf(' ') : name.lastIndexOf(' ');
  panel(enamel(name.slice(0, cut), ice), 0, 5.37, 0.32, 4.15, 0.67);
  panel(enamel(name.slice(cut + 1), ice), 0, 4.63, 0.32, 4.65, 0.67);
  panel(tally(), -2.46, 2.39, 0.31, 2.76, 2.53);
  panel(names(), 1.45, 2.39, 0.31, 4.39, 2.53);
  panel(enamel('SHIFT 03', amber), -2.46, 3.99, 0.32, 2.61, 0.47);
  panel(enamel('CREW ROLL', bone), 1.45, 3.99, 0.32, 3.01, 0.47);
  bar([-3.8, 5.87, 0.41], [3.8, 5.87, 0.41], 0.074, bone);
}

// A shaft has a pair of large curved blower housings with opposing blade pitch.
function impeller(k: Kit, u: number, y: number, r: number, col: string) {
  const { bar, p, block, g } = k;
  bar([u, y, 0.17], [u, y, 0.45], r, black, 10);
  bar([u, y, 0.44], [u, y, 0.47], r * 0.91, dark, 10);
  const q = (a: number, s: number, d: number): Point => p(u + r * s * Math.sin(a), y + r * s * Math.cos(a), d);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      j = q(a, 0.99, 0.49),
      f = q(a + 0.38, 0.99, 0.49);
    g.rod(j, f, 0.081, i % 4 ? iron : col, 4);
    if (i % 4 === 0) {
      const tip = q(a + 0.47, 0.91, 0.64);
      g.rod(q(a, 0.18, 0.64), tip, 0.069, iron, 5);
      g.rod(tip, q(a + 0.47, 1, 0.49), 0.069, steel, 5);
    }
  }
  bar([u, y, 0.51], [u, y, 0.69], r * 0.21, iron, 8);
  bar([u, y, 0.68], [u, y, 0.74], r * 0.14, col, 8);
  for (const s of pair) block(u + s * r * 0.76, y - r, 0.47, 0.19, r * 0.55, 0.31, iron);
}

// Both lobes are mounted on the same shaft axis as their static hubs. A worn
// tip makes the rate legible even in silhouette. The pair have mirrored pitch.
function rotor(k: Kit, u: number, y: number, r: number, t: number) {
  const sign = Math.sign(u);
  const angle = sign * t * (sign > 0 ? 0.93 : 1.09);
  const q = (a: number, s: number, d: number): Point => k.p(u + r * s * Math.sin(a), y + r * s * Math.cos(a), d);
  for (let i = 0; i < 12; i++) {
    const a = angle + (i * Math.PI) / 6,
      b = a + sign * 0.26;
    const c = q(b, 0.852, 0.53),
      d = q(b + sign * 0.24, 0.839, 0.56);
    const root = q(a, 0.16, 0.55),
      rear = q(a + sign * 0.32, 0.18, 0.61);
    k.g.quad(root, q(b, 0.56, 0.575), d, rear, i % 2 ? plate : edge);
    k.g.tri(root, c, q(b, 0.56, 0.575), iron);
    k.g.tri(q(b, 0.56, 0.575), c, d, i === 0 ? brass : steel);
  }
}

function circuit(k: Kit, y: number, site: Site) {
  const { bar, panel, block, g, p } = k;
  const col = site === 'wreck' ? amber : ice;
  for (let i = -3; i < 4; i++) {
    const u = i * 1.36;
    bar([u, y - 1.82, 0.32], [u, y + 1.83, 0.32], 0.55, dark, 6);
    bar([u, y - 1.43, 0.45], [u, y + 1.48, 0.45], 0.343, col, 6);
    for (let j = 0; j < 6; j++) bar([u, y - 1.34 + j * 0.47, 0.45], [u, y - 1.07 + j * 0.47, 0.45], 0.441, iron, 6);
    block(u, y - 1.91, 0.24, 1.3, 0.36, 0.46, copper);
    block(u, y - 2.28, 0.24, 1.33, 0.36, 0.47, black);
    panel(skin('screen', Math.abs(i) % 3), u, y - 2.29, 0.49, 1.16, 0.31);
    wire(
      g,
      [p(u, y + 1.66, 0.45), p(u + 0.62, y + 2.16, 0.52), p(u + 1.2, y + 2.39, 0.67), p(u * 0.86 + 1, y + 2.64, 0.11)],
      0.089,
      black,
    );
  }
  if (site === 'cave') winders(k);
  else {
    block(0, y + 2.25, 0.45, 4.31, 0.87, 0.9, black);
    panel(enamel('FEED 03', bone), 0, y + 2.25, 0.92, 4.11, 0.72);
  }
}

/** The ward's roll: nine patients, and the fitter who stayed, written in underneath by another hand. */
function wardRoll(half: -1 | 1) {
  return canvas('ward-roll/' + half, 288, 160, (b) => {
    b.fillStyle = '#dccdae';
    b.fillRect(0, 0, 288, 160);
    b.fillStyle = '#b8a989';
    for (let y = 31; y < 160; y += 29) b.fillRect(0, y, 288, 1);
    const rows = records.wreck.names.slice(...(half < 0 ? [0, 5] : [5, 10]));
    for (const [i, name] of rows.entries()) {
      const stayed = half > 0 && i === rows.length - 1;
      drawLettering(b, name.toUpperCase(), stayed ? '#862e21' : '#18334f', 18, 8 + i * 29, name.length * 18, 20, false);
    }
  });
}

function ward(k: Kit, role: Room['role']) {
  const { panel, block, bar, mat } = k;
  for (const s of pair) {
    const x = s * 2.94;
    block(x, 3.04, 0.19, 4.98, 5.37, 0.19, dark);
    panel(wardCross(), x, 4.36, 0.33, 1.94, 1.77);
    panel(role === 'roll' ? wardRoll(s) : tagBoard(), x, 1.88, 0.32, 4.32, 2.39);
    block(x, 5.91, 0.12, 5.21, 0.29, 0.72, iron);
    bar([x - 1.97, 5.83, 0.54], [x + 1.97, 5.83, 0.54], 0.091, ice);
  }
  panel(hand(1), -1.14, 1.41, 0.35, 0.41, 0.59);
  panel(hand(2), -1.58, 1.27, 0.36, 0.38, 0.56);
  mat(stamp(1), -1.1, 0.019, 2.44, 1.25, 4.15);
}

function memorial(k: Kit) {
  const { block, panel, bar } = k;
  block(0, 3.12, 0.13, 8.91, 5.89, 0.29, black);
  panel(names(), 0, 3.26, 0.29, 7.84, 4.31);
  for (let i = 0; i < 21; i++) {
    const x = (i - 10) * 0.38;
    const y = 0.86 + 0.21 * Math.sin(i * 1.13);
    bar([x, 0.41, 0.19], [x, y, 0.19], 0.071, brass);
    bar([x, y, 0.19], [x, y + 0.11, 0.19], 0.062, amber);
  }
  panel(enamel('ABSENT', bone), 0, 5.83, 0.43, 3.27, 0.63);
}

function supply(k: Kit, role: Room['role'], site: Site) {
  const { bar, block, panel } = k;
  if (role === 'mess') {
    for (let i = -2; i <= 2; i++) {
      const x = i * 1.79;
      block(x, 1.62, 0.19, 1.7, 2.41, 0.32, iron);
      panel(skin('screen', 2), x, 2.07, 0.37, 1.48, 0.85);
      panel(enamel(['SOUP', 'BREAD', 'WATER', 'COFFEE', 'SALT'][i + 2]!, bone), x, 1.26, 0.39, 1.41, 0.37);
      block(x, 0.83, 0.29, 1.34, 0.18, 0.45, black);
    }
    panel(enamel('LAST MEAL 04.00', amber), 0, 4.6, 0.5, 6.69, 1.25);
  } else if (role === 'berths') {
    for (let i = -3; i < 4; i++) {
      const x = i * 1.28;
      block(x, 1.66, 0.135, 1.19, 2.98, 0.26, i % 2 ? iron : plate);
      panel(enamel(String(12 + i), bone), x, 2.34, 0.297, 0.85, 0.34);
      block(x + 0.31, 1.3, 0.31, 0.08, 0.45, 0.11, black);
      for (let j = 0; j < 6; j++) block(x, 0.41 + j * 0.081, 0.28, 0.72, 0.043, 0.039, dark);
    }
  } else {
    for (const s of pair) {
      block(s * 3.71, 2.05, 0.12, 4.62, 3.23, 0.22, black);
      panel(s === 1 ? toolShadows() : gouge(2), s * 3.71, 1.91, 0.27, 4.1, 2.64);
      bar([s * 4.59, 4.21, 0.52], [s * 1.76, 4.21, 0.52], 0.086, hues[site], 5);
    }
  }
}

// The recorder site is suffocating. Cluster growth into a single scar rather than peppering the level
// with it. The silhouette descends to the panel, then follows the operator's last line back to the socket.
function bloom(k: Kit, x: number, h: number, id: number, big: boolean) {
  const { g, p, mat, panel } = k;
  const r = random(id),
    count = big ? 36 : 13;
  for (let i = 0; i < count; i++) {
    const s = i % 2 === 0 ? -1 : 1,
      a = r(),
      u = x + s * (1.1 + 3.11 * a) * r(),
      y = 1.44 + a * (h - 2.1);
    const w = (0.17 + r() * 0.44) * (big ? 1 : 0.68);
    // Spike offsets are world vectors. Transform them together with the attachment
    // point, or a mirrored archive grows through its own wall.
    const [ax, ay, az] = p(u, y, 0.045);
    const fall = -Math.min(y - 0.17, 0.68 + r() * 3.09);
    const [bx, , bz] = p(u + s * r() * 1.39, y, 0.24 + (y < 4 ? 0.23 : 1.67) * r());
    spike(g, ax, ay, az, fall, w, bx - ax, bz - az, r);
  }
  for (let i = 0; i < 9; i++) {
    const u = x + Math.sin(i * 1.35) * 1.78;
    const v = Math.cos(i * 6.7);
    wire(
      g,
      [
        p(u, h - 0.14, 0.91),
        p(u + v, h * 0.6, 0.67),
        p(u + 0.31, h * 0.4, 0.62),
        p(u - v, 0.32, 0.13),
        p(u - 0.92, 0.08, 1.53),
      ],
      0.053 + r() * 0.11,
      i % 2 ? '#561a30' : '#8c2936',
    );
  }
  panel(stamp(8), x, 2.42, 0.21, 5.62, 4.02);
  mat(stamp(1), x, 0.028, 2.53, 3.83, 5.01);
}

function rails(k: Kit, d: number, slag: boolean) {
  const { block, mat } = k;
  for (const s of pair) {
    const u = s * 2.34;
    block(u, 0.022, 0, 0.21, 0.043, d, black);
    block(u, 0.046, 0, 0.113, 0.031, d, slag ? steel : edge);
    for (let i = -Math.floor(d / 2) + 1; i < d / 2; i += 2) {
      block(u, 0.058, i, 0.33, 0.047, 0.25, iron);
      block(u - 0.28 * s, 0.018, i, 0.13, 0.023, 0.64, slag ? brass : amber);
    }
  }
  mat(tape(), 0, 0.027, d / 2 - 0.72, 4.17, 0.38);
}

// Carry the impact up the left wall, so the player's first silhouette differs from the return sightline.
function casualty(k: Kit) {
  const { g, p, block, bar, mat, panel } = k;
  frayed(k, -5.78, 7.36, 12);
  // A buckled I-beam is still held by the port jamb. A pair of torn flange ends
  // and a sling on the overhead rail leave the display behind it legible.
  const foot: Point = [-11.48, 2.04, 0.34],
    head: Point = [-4.97, 8.39, 1.23];
  block(-11.48, 1.46, 0.24, 0.88, 2.92, 0.58, iron);
  block(-11.48, 2.05, 0.44, 0.94, 0.76, 0.36, copper);
  bar(foot, head, 0.25, iron);
  for (const s of pair) {
    bar(
      [foot[0] - s * 0.18, foot[1] + s * 0.18, foot[2] + 0.09],
      [head[0] - s * 0.18, head[1] + s * 0.18, head[2] + 0.09],
      0.099,
      steel,
    );
    bar(head, [-4.38 + s * 0.34, 8.98 - s * 0.18, 1.64 + s * 0.38], 0.084, copper);
  }
  bar([-5.07, 8.33, 1.25], [-5.07, 8.57, 0.63], 0.15, black);
  for (const u of [0.12, 0.39, 0.77]) {
    const x = foot[0] + (head[0] - foot[0]) * u,
      y = foot[1] + (head[1] - foot[1]) * u,
      v = foot[2] + (head[2] - foot[2]) * u;
    bar([x - 0.25, y + 0.25, v + 0.21], [x + 0.25, y - 0.25, v + 0.21], 0.091, brass);
  }
  for (const s of pair)
    wire(
      g,
      [p(s * 2, 7.92, 0.36), p(s * 3.79, 5.89, 1.51), p(s * 4.86, 5.68, 3.79), p(s * 7.48, 11.79, 7.91)],
      0.081,
      black,
    );
  mat(stamp(1), -0.98, 0.02, 5.21, 1.11, 7.61);
  panel(gouge(1), 6.74, 1.44, 0.37, 1.34, 1.91);
  mat(stamp(2), 5.02, 0.019, 4.21, 3.51, 2.77);
}

function cage(k: Kit) {
  const { bar, block, panel } = k;
  for (const s of pair) {
    const x = s * 4.41;
    bar([x, 0.02, 0.42], [x, 13, 0.59], 0.21, copper, 6);
    block(x, 3.19, 0.41, 2.45, 0.52, 0.37, iron);
    for (let j = 0; j < 3; j++) block(x + 0.71 * s, 1.6 + j * 0.38, 0.75, 1.61, 0.078, 0.13, brass);
    panel(tape(), x, 2.98, 0.75, 2.14, 0.25);
    bar([s * 4.81, 5.69, 0.66], [s * 10.91, 9.36, 1.32], 0.33, dark, 5);
    bar([s * 4.81, 5.42, 0.66], [s * 10.91, 8.96, 1.32], 0.13, brass);
    for (let i = 0; i < 3; i++) block(s * (5.71 + i * 0.68), 4.86 + i * 0.33, 1.12, 0.22, 0.43, 0.22, amber);
  }
}

function boats(k: Kit, h: number) {
  const { block, panel, bar } = k;
  // The two folded arms of an empty docking cradle tilt in from above the roll of hooks.
  for (const s of pair) {
    const x = s * 9.57;
    bar([x, h, 2.71], [x, 5.22, 2.71], 0.46, dark, 6);
    bar([x, 5.32, 2.71], [x * 0.63, 4.42, 2.52], 0.32, steel, 6);
    block(x, 5.32, 2.71, 1.42, 1.42, 0.62, iron, 0, 0.65);
    block(x, 5.32, 3.09, 0.62, 0.62, 0.17, brass, 0, 0.65);
    block(x * 0.63, 4.42, 2.52, 0.97, 1.58, 1.31, black);
    block(x * 0.63, 4.36, 3.17, 0.79, 0.41, 0.11, ice);
    block(x, 8.01, 2.71, 1.87, 1.09, 0.87, iron);
    panel(enamel(s === 1 ? 'B' : 'A', bone), x, 8.01, 3.18, 1.18, 0.72);
  }
}

// All three details lie on the deck between the lanes of travel. They are built
// once in the existing room cache and do not change the collision plan.
function shiftClue(k: Kit, site: Site) {
  const { block, bar, mat } = k;
  if (site === 'wreck') {
    // The cut end of the fitter's harness, still threaded through the buckle.
    for (const z of [1.38, 1.65]) block(-1.73, 0.051, z, 1.71, 0.032, 0.19, copper);
    for (const x of [-1.14, -0.82]) block(x, 0.085, 1.51, 0.055, 0.065, 0.62, steel);
    for (const z of [1.22, 1.8]) block(-0.98, 0.085, z, 0.36, 0.065, 0.05, steel);
    for (let i = 0; i < 7; i++) {
      const z = 1.29 + i * 0.029;
      bar([-2.54, 0.05, z], [-2.61 - (i % 3) * 0.07, 0.04, z - 0.04], 0.011, bone);
    }
  } else if (site === 'cave') {
    block(-1.85, 0.055, 1.34, 1.47, 0.05, 0.71, brass);
    for (const s of pair) {
      mat(enamel(s === 1 ? 'M SAYE' : 'J SAYE', amber), -1.76, 0.085, 1.34 + s * 0.153, 1.02, 0.22);
      block(-2.42, 0.088, 1.34 + s * 0.15, 0.08, 0.02, 0.08, dark);
    }
  } else {
    block(-1.88, 0.045, 1.54, 1.23, 0.035, 0.72, bone);
    block(-1.48, 0.068, 1.34, 0.17, 0.013, 0.15, copper);
    for (let i = 0; i < 3; i++) {
      const z = 1.48 + i * 0.095;
      bar([-2.16, 0.074, z], [-1.63 - 0.04 * i, 0.074, z + 0.04 * (i - 1)], 0.014, iron);
    }
    bar([-2.41, 0.086, 2.1], [-1.82, 0.086, 2.24], 0.045, ice, 6);
  }
}

// The service rooms beyond isolation carry the rest of the incident. Keep their
// loose evidence below the ankle, between the rails and away from the trailing cable.
function bypassClue({ block, bar, mat }: Kit, site: Site) {
  if (site === 'wreck') {
    block(0, 0.045, -1.4, 2.01, 0.035, 0.43, bone);
    block(-0.93, 0.078, -1.4, 0.38, 0.055, 0.51, copper);
    mat(enamel('09', bone), -0.93, 0.11, -1.4, 0.33, 0.21);
    mat(enamel('HOLD BOAT', amber), -0.06, 0.066, -1.4, 1.26, 0.28);
    for (let i = 0; i < 3; i++) block(0.71 + i * 0.1, 0.068, -1.4, 0.048, 0.012, 0.052, dark);
  } else if (site === 'cave') {
    for (const s of pair) {
      const x = s * 0.58;
      block(x, 0.09, -1.4, 1.04, 0.15, 0.75, steel);
      block(x, 0.17, -1.4, 0.94, 0.03, 0.65, s < 0 ? copper : dark);
      block(x, 0.12, -1, 0.17, 0.13, 0.07, brass);
    }
    block(-0.58, 0.195, -1.4, 0.52, 0.04, 0.09, iron);
    block(0.58, 0.19, -1.4, 0.77, 0.02, 0.49, bone);
    mat(enamel('IOU', bone), 0.58, 0.205, -1.51, 0.32, 0.15);
    mat(enamel('ONE SHIFT', amber), 0.58, 0.205, -1.3, 0.69, 0.18);
  } else {
    block(0, 0.09, -1.4, 1.6, 0.16, 1.04, copper);
    for (const s of pair) block(s * 0.65, 0.175, -1.4, 0.074, 0.019, 1.07, brass);
    mat(enamel('SCHOOL SHOES', bone), 0, 0.18, -1.63, 1.13, 0.26);
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.38;
      mat(enamel(String(i + 2), i === 2 ? amber : bone), x, 0.18, -1.22, 0.3, 0.25);
      if (i < 2) bar([x - 0.14, 0.2, -1.11], [x + 0.14, 0.2, -1.33], 0.018, alarm);
    }
  }
}

function plantClue({ block, bar, mat }: Kit, site: Site) {
  if (site === 'wreck') {
    block(0, 0.07, -1.4, 1.83, 0.1, 1.31, steel);
    for (let j = 0; j < 9; j++) {
      const x = ((j % 3) - 1) * 0.56,
        z = Math.floor(j / 3) * 0.4 - 1.8;
      block(x, 0.125, z, 0.48, 0.03, 0.33, j === 8 ? copper : dark);
      for (const s of pair) block(x + s * 0.15, 0.157, z, 0.07, 0.06, 0.24, bone);
      block(x, 0.157, z - 0.08, 0.31, 0.055, 0.07, edge);
    }
  } else if (site === 'cave') {
    block(-0.23, 0.06, -1.63, 1.26, 0.052, 0.59, brass);
    block(-0.74, 0.09, -1.63, 0.11, 0.035, 0.11, dark);
    for (let j = 0; j < 10; j++) {
      const x = -0.55 + j * 0.084;
      bar([x, 0.089, -1.48], [x + 0.09, 0.089, -1.79 + (j % 3) * 0.04], 0.011, bone);
      block(x, 0.087, -1.04, 0.04, 0.046, 0.22, edge);
    }
    block(-0.13, 0.06, -1.04, 1.04, 0.065, 0.19, iron);
    block(0.66, 0.079, -1.04, 0.59, 0.12, 0.25, copper);
  } else {
    // The two switches of the cold store's door. Only the outer one still has its cable.
    for (const s of pair) {
      const x = s * 0.94;
      block(x, 0.086, -1.45, 0.81, 0.14, 0.58, iron);
      mat(enamel(s < 0 ? 'INSIDE' : 'OUTSIDE', s < 0 ? bone : amber), x, 0.16, -1.45, 0.76, 0.25);
      if (s < 0) continue;
      bar([x * 0.6, 0.11, -1.45], [s * 0.14, 0.1, -1.08], 0.061, black, 6);
      bar([s * 0.14, 0.1, -1.08], [0, 0.1, -1.06], 0.035, copper, 6);
    }
    block(0, 0.098, -1.06, 0.13, 0.105, 0.12, steel);
  }
}

export function dressing(g: G, r: Room, site: Site, id: number) {
  const { role, h, x, z, w, d } = r;
  const k = wallKit(g, x, z),
    rng = random(id);
  const side = evidenceWall(r);
  const wall = bulkhead(g, r, side ?? 'N');
  const wet = role === 'pump' || role === 'sump' || role === 'ward';
  if (r.name === workplaces[site]) shiftClue(k, site);
  else if (r.name === bypasses[site]) bypassClue(k, site);
  else if (r.name === outerWorks[site]) plantClue(k, site);
  if (role === 'arrival') {
    const main = bulkhead(g, r, 'N');
    if (site === 'wreck') casualty(main);
    else if (site === 'cave') cage(main);
    else boats(main, h);
    shiftBoard(bulkhead(g, r, 'S'), site);
    rails(k, d, site === 'cave');
    for (const s of pair) {
      k.mat(stamp(3), s * 1.71, 0.027, -6.03, 0.82, 2.16);
      k.mat(tape(), s * 1.71, 0.03, -7.29, 0.88, 0.19);
    }
    k.mat(puddle(1), 3.46, 0.022, -6.07, 3.21, 5.54);
  } else if (side) {
    switch (role) {
      case 'box':
        if (site === 'derelict') {
          coldStore(wall, id);
          for (const s of pair) impeller(wall, s * 7.62, 4.24, 2.02, ice);
        } else if (site === 'wreck') flightDeck(wall);
        else cage(wall);
        bloom(wall, 0, h, id, true);
        break;
      case 'ward':
      case 'roll':
        if (role === 'roll' && site !== 'wreck') register(wall, site);
        else ward(wall, role);
        break;
      case 'chapel':
        memorial(wall);
        break;
      case 'relay':
        circuit(wall, 4.31, site);
        break;
      case 'sump':
      case 'turbine':
      case 'pump':
      case 'drill':
        for (const s of pair) impeller(wall, 3.88 * s, 4.1, 3.37, role === 'sump' ? amber : ice);
        break;
      case 'release':
        for (const s of pair) wall.panel(tape(), s * 3.86, 1.66, 0.27, 6.04, 0.49);
        wall.panel(enamel('FREIGHT DOOR', ice), 0, 3.22, 0.43, 6.12, 1.21);
        break;
      case 'freight':
      case 'lock':
      case 'mess':
      case 'berths':
      case 'gallery':
      case 'store':
        supply(wall, role, site);
        break;
    }
    if (role === 'drill' || role === 'gallery' || role === 'freight') rails(k, d, site === 'cave');
    if (role === 'lock') frayed(wall, 0.25, h - 1.12, id);
    if (role === 'ward' || role === 'chapel') bloom(wall, -7.23, h, id, false);
    if (role === 'roll') {
      for (let i = -4; i <= 4; i++) {
        const u = i * 1.44;
        k.mat(names(), u + 1.74, 0.03, 4.24 + Math.cos(i * 4) * 0.91, 0.48, 0.31);
        k.block(u + 1.62, 0.064, 4.29 + Math.cos(i * 4) * 0.91, 0.19, 0.039, 0.028, brass);
      }
    }
  }
  // Chips, a loose socket or two and a length of cut line at the bases of the shelves.
  for (let i = 0; i < r.cover.length; i++) {
    const c = r.cover[i]!,
      u = c.x - x,
      v = c.z - z;
    const sign = Math.sign(u);
    if (i === 0 || wet) k.mat(wet ? puddle(i) : stamp(0), u - sign * c.w * 0.44, 0.017, v, c.w + 1.37, c.d + 1.08);
    for (let j = 0; j < (site === 'derelict' ? 4 : 13); j++) {
      const a = u - sign * (c.w / 2 + rng() * 1.65),
        b = v + (rng() - 0.5) * (c.d + 1.86);
      g.box(
        x + a,
        deck + 0.04,
        z + b,
        0.07 + rng() * 0.28,
        0.034 + rng() * 0.08,
        0.072 + rng() * 0.105,
        j % 3 ? edge : brass,
        rng() * 3.1,
      );
    }
  }
  if (role !== 'arrival' && role !== 'roll') {
    const s = id % 2 ? 1 : -1;
    wire(
      g,
      [
        k.p(s * w * 0.48, 0.045, -2),
        k.p(s * 5, 0.046, -1.82),
        k.p(s * 4.12, 0.057, -0.16),
        k.p(s * 2.31, 0.049, 1.43),
        k.p(s * 4.2, 0.068, 2.99),
        k.p(s * w * 0.46, 0.11, 4.88),
      ],
      0.052,
      black,
    );
  }
}

// Fixture bloom is not cached. The light quads face the current view, and a sparking feed respects steady mode.
export function life(g: G, r: Room, site: Site, t: number, steady: boolean, powered: boolean) {
  const { x, z, role } = r;
  const lit = site === 'wreck' ? amber : ice;
  const p = wallKit(g, x, z).p;
  if (role === 'arrival') {
    for (const s of pair) {
      for (let i = 0; i < 5; i++) {
        g.glow(...p(s * (4.39 + 1.37 * i), 7.08, -12.16), 3.89, lit, 0.22);
        if (site !== 'cave') g.glow(...p(s * (4.81 + 1.45 * i), 5.44, -12.38), 4.97, lit, 0.17);
      }
      g.glow(...p(s * 3.22, 2.83, -12.84), 2.59, ice, 0.45);
      for (const i of [2, 4, 6]) g.glow(...p(s * 2.17, 0.16, -2 * i), 1.44, lit, 0.22);
    }
    if (site === 'wreck' && !steady) {
      const phase = t % 4;
      if (phase < 1.48) {
        const r = random(918);
        for (let i = 0; i < 16; i++) {
          // Keep each particle's launch vector unchanged as earlier sparks expire.
          const a = phase - r() * 0.44,
            vx = r() * 5 - 2.5,
            vy = r() * 2;
          if (a < 0 || a > 1) continue;
          const u = -5.33 + a * vx,
            y = 3.81 + a * vy - 5 * a * a,
            v = -12.27 + a * 2.79;
          if (y < 0) continue;
          g.rod(p(u, y, v), p(u - 0.06, y + 0.14, v - 0.08), 0.019, amber, 3);
          g.glow(...p(u, y, v), 0.46, amber, 0.76);
        }
        g.glow(...p(-5.41, 3.82, -11.69), 3, amber, 0.21 * (1.48 - phase));
      }
    }
  }
  const side = evidenceWall(r);
  const store = role === 'box' && site === 'derelict';
  if (side && (store || role === 'sump' || role === 'turbine' || role === 'pump' || role === 'drill')) {
    const k = bulkhead(g, r, side);
    for (const s of pair) {
      const u = s * (store ? 7.62 : 3.88),
        y = store ? 4.24 : 4.1;
      rotor(k, u, y, store ? 2.02 : 3.37, powered && !steady ? t : 0);
      if (store || powered)
        g.glow(...k.p(u, y, 0.92), store ? 6.51 : 3.7, role === 'sump' ? amber : ice, powered ? 0.24 : 0.09);
    }
  }
  if (side && (role === 'box' || role === 'relay' || role === 'sump' || role === 'ward')) {
    const k = bulkhead(g, r, side),
      lamp = role === 'box' ? alarm : lit;
    for (const i of [-1, 0, 1]) {
      g.glow(...k.p(2.83 * i, 3.42, 1.88), 6.16, lamp, 0.24 + 0.079 * Math.sin(t * 2.3 + i));
      g.glow(...k.p(2.83 * i, 1.07, 1.38), 4.12, lamp, 0.24);
    }
  }
}
