import type { Placement, Sigil } from '../../../shared/union/types.ts';
import { sigilGrid, sigilColors } from '../platform/unionSigil.ts';
import type { Seat } from './courtAnnex.ts';
import type { DistrictMesh } from './districtMesh.ts';
import type { V } from './raumPath.ts';
import { fern, lantern, volumes } from './unionJoinery.ts';

const steel = '#354055',
  oak = '#88573f',
  cream = '#fbd197',
  gold = '#d9a75c',
  felt = '#994435',
  ink = '#212938';
const sides = [-1, 1];
type Local = (x: number, y: number, z: number) => V;
export interface UnionSeat extends Seat {
  key: string;
}

/** Render the actual approved device, grouping adjacent pixels on each scanline.
 * The first edge points along local +X when facing the hanging from its front. */
export function hanging(mesh: DistrictMesh, sigil: Sigil, locate: Local, size: number) {
  const rows = sigilGrid(sigil),
    colors = sigilColors(sigil);
  const corner = (x: number, y: number) => locate(((x - 9.5) * size) / 19, ((9.5 - y) * size) / 19, 0);
  for (const [y, row] of rows.entries()) {
    for (let x = 0; x < row.length;) {
      let end = x + 1;
      while (row[end] === row[x]) end++;
      if (row[x] !== '0')
        mesh.sheet(corner(x, y), corner(x, y + 1), corner(end, y + 1), corner(end, y), colors[Number(row[x])]!, 11);
      x = end;
    }
  }
}

/** Authored looking out to the window. One clockwise quarter turn moves
 * geometry, lamp, solid body and both native seat anchors together. */
export function furnish(mesh: DistrictMesh, prop: Placement, sigil: Sigil, seats: UnionSeat[]) {
  const yaw = (prop.turn * Math.PI) / 2;
  const cosine = Math.round(Math.cos(yaw)),
    sine = Math.round(Math.sin(yaw));
  const locate: Local = (x, y, z) => [prop.x * 2 + cosine * x - sine * z, y, -prop.z * 2 - sine * x - cosine * z];
  const box = (x: number, y: number, z: number, w: number, h: number, depth: number, color: string, mat = 2) => {
    mesh.box(...locate(x, y, z), w, h, depth, color, mat, yaw);
  };
  const block = (w: number, depth: number, z = 0) => {
    const [x, , along] = locate(0, 0, z);
    mesh.block(x, along, w, depth, yaw);
  };
  const legs = (w: number, depth: number, h: number) => {
    for (const side of sides) for (const end of sides) box(side * w, h / 2, end * depth, 0.08, h, 0.08, steel, 6);
  };
  switch (prop.kind) {
    case 'sofa':
    case 'bench': {
      const plush = prop.kind === 'sofa';
      block(1.83, plush ? 0.93 : 0.69);
      legs(0.72, 0.23, 0.39);
      box(0, 0.355, 0, 1.77, 0.14, 0.68, oak);
      if (plush) {
        box(0, 0.262, 0, 1.79, 0.24, 0.81, '#542835');
        box(0, 0.199, -0.418, 1.78, 0.032, 0.034, gold);
        box(0, 0.718, 0.365, 1.82, 0.698, 0.18, '#72303a');
        box(0, 0.994, 0.465, 1.81, 0.033, 0.024, '#ac5b3b');
      } else {
        for (let i = 0; i < 5; i++) box(0, 0.441, -0.264 + i * 0.131, 1.8, 0.049, 0.113, i % 2 ? '#864633' : '#b5673b');
        for (const y of [0.646, 0.789, 0.928]) box(0, y, 0.32, 1.75, 0.106, 0.079, oak);
      }
      for (const side of sides) {
        box(side * 0.846, 0.666, 0.29, 0.07, 0.582, 0.09, gold, 6);
        if (plush) {
          const leather = side < 0 ? '#aa4338' : '#a13934';
          box(side * 0.402, 0.441, -0.071, 0.789, 0.163, 0.732, leather);
          box(side * 0.402, 0.421, -0.443, 0.775, 0.019, 0.022, '#c36e47');
          box(side * 0.847, 0.472, -0.022, 0.143, 0.48, 0.796, '#773138');
          box(side * 0.847, 0.707, -0.022, 0.157, 0.093, 0.816, leather);
          box(side * 0.394, 0.841, 0.209, 0.779, 0.51, 0.184, leather);
          box(side * 0.394, 1.079, 0.112, 0.757, 0.014, 0.016, '#d17048');
          for (const i of [-1, 0, 1]) box(side * 0.394 + i * 0.184, 0.862, 0.111, 0.034, 0.042, 0.017, '#773138');
        } else {
          box(side * 0.847, 0.581, -0.27, 0.059, 0.314, 0.052, gold, 6);
          box(side * 0.847, 0.738, -0.018, 0.107, 0.082, 0.538, steel);
          for (const y of [0.646, 0.789, 0.928]) box(side * 0.73, y, 0.277, 0.031, 0.031, 0.022, gold, 6);
        }
        const [x, , z] = locate(side * 0.42, 0, -0.81);
        seats.push({ x, z: -z, yaw, key: prop.id + '/' + side });
      }
      if (plush) {
        // A folded blanket and a piped cushion leave both seat anchors free.
        box(-0.54, 1.105, 0.271, 0.367, 0.03, 0.41, '#e5a956');
        box(-0.54, 0.914, 0.09, 0.367, 0.379, 0.035, '#d79951');
        box(-0.54, 0.85, 0.482, 0.367, 0.52, 0.035, '#c48343');
        for (const y of [0.781, 0.823]) {
          box(-0.54, y, 0.066, 0.366, 0.019, 0.021, ink);
          box(-0.54, y - 0.14, 0.504, 0.366, 0.019, 0.02, ink);
        }
        box(0.659, 0.688, 0.04, 0.236, 0.324, 0.208, '#2d5e62');
        box(0.659, 0.694, -0.068, 0.176, 0.236, 0.016, '#488276');
        box(0.659, 0.694, -0.082, 0.053, 0.055, 0.016, cream);
      }
      break;
    }
    case 'table': {
      legs(0.71, 0.37, 0.77);
      block(1.66, 0.97);
      box(0, 0.762, 0, 1.67, 0.097, 0.97, oak);
      for (const i of [-2, -1, 0, 1, 2]) box(0, 0.816, i * 0.19, 1.685, 0.02, 0.185, i % 2 ? '#a96341' : '#ac6a47');
      box(0, 0.837, 0, 0.416, 0.021, 0.99, '#842e35');
      for (const side of sides) {
        box(0, 0.711, side * 0.497, 0.416, 0.263, 0.021, '#842e35');
        box(0, 0.627, side * 0.513, 0.41, 0.021, 0.02, gold);
        box(side * 0.162, 0.852, 0, 0.019, 0.01, 0.98, gold);
        mesh.tube(locate(0.492 * side, 0.827, 0), locate(0.492 * side, 0.852, 0), 0.192, cream, 2, 12);
        mesh.tube(locate(0.492 * side, 0.853, 0), locate(0.492 * side, 0.865, 0), 0.136, '#be8059', 2);
        const x = 0.577 * side,
          z = 0.312 * side;
        mesh.tube(locate(x, 0.827, z), locate(x, 0.991, z), 0.078, '#35666d');
        mesh.tube(locate(x, 0.99, z), locate(x, 1, z), 0.079, cream);
        mesh.tube(locate(x, 1, z), locate(x, 1.004, z), 0.063, '#492928');
        box(x + side * 0.11, 0.907, z, 0.074, 0.071, 0.028, '#35666d');
        box(side * 0.727, 0.838, 0, 0.024, 0.019, 0.287, steel, 6);
      }
      for (const i of [-1, 0, 1]) {
        const z = 0.196 * i,
          top = 0.991 + (i === 0 ? 0.11 : 0);
        mesh.tube(locate(0, 0.855, z), locate(0, top, z), 0.061, cream);
        mesh.tube(locate(0, top, z), locate(0, top + 0.059, z), 0.023, '#ffbd5c', 11, 5);
      }
      mesh.lamp(...locate(0, 1.176, 0), 1.48, '#ff8e3f', 0.63);
      break;
    }
    case 'rug': {
      const loom = (x: number, y: number, z: number, w: number, length: number, color: string, turn = 0) =>
        mesh.box(...locate(x, y, z), w, 0.007, length, color, 2, yaw + turn);
      loom(0, 0.038, 0, 1.911, 1.88, '#752d36');
      for (const side of sides) {
        for (const k of [0.691, 0.833, 0.891]) {
          loom(side * k, 0.046, 0, 0.024, k * 2, k === 0.833 ? gold : cream);
          loom(0, 0.047, side * k, k * 2, 0.024, k === 0.833 ? gold : cream);
        }
        for (let i = -7; i <= 7; i++) loom(i * 0.117, 0.034, side * 0.958, 0.074, 0.065, '#b77254');
        for (let i = -2; i <= 2; i++) {
          loom(i * 0.28, 0.049, side * 0.76, 0.073, 0.073, gold, Math.PI / 4);
          loom(side * 0.76, 0.049, i * 0.28, 0.073, 0.073, gold, Math.PI / 4);
        }
      }
      for (const [i, width] of [0.91, 0.84, 0.62, 0.52, 0.294].entries())
        loom(0, 0.055 + i * 0.009, 0, width, width, [gold, ink, '#29706b', cream, felt][i]!, Math.PI / 4);
      break;
    }
    case 'partition':
      block(1.92, 0.28);
      box(0, 1.23, 0, 1.91, 2.46, 0.119, steel);
      for (const x of [-0.91, 0, 0.91]) box(x, 1.24, 0, 0.064, 2.48, 0.25, gold, 6);
      for (const y of [0.14, 2.31]) box(0, y, 0, 1.91, 0.047, 0.26, cream, 11);
      for (const side of sides) {
        box(side * 0.452, 0.515, 0, 0.815, 0.608, 0.172, oak);
        for (let i = 0; i < 6; i++)
          box(side * (0.131 + 0.13 * i), 1.542, 0, 0.074, 1.435, 0.169, i % 2 ? '#7f4834' : '#a46640');
        box(0, 0.828, side * 0.094, 1.823, 0.055, 0.028, gold, 6);
        box(0, 1.516, side * 0.11, 0.507, 0.502, 0.045, ink);
        hanging(mesh, sigil, (x, y) => locate(side * x, 1.515 + y, side * 0.14), 0.442);
      }
      break;
    case 'trophy':
      block(0.82, 0.82);
      box(0, 0.53, 0, 0.82, 1.05, 0.82, ink);
      box(0, 0.114, 0, 0.851, 0.09, 0.85, steel);
      box(0, 0.84, 0, 0.861, 0.08, 0.86, gold);
      box(0, 1.05, 0, 0.83, 0.04, 0.83, cream, 11);
      box(0, 0.62, -0.421, 0.54, 0.21, 0.028, gold);
      for (let i = 0; i < 3; i++) box(0, 0.561 + i * 0.057, -0.443, 0.169 + i * 0.087, 0.012, 0.012, ink);
      mesh.tube(locate(0, 1.07, 0), locate(0, 1.55, 0), 0.09, gold);
      for (const side of sides) {
        mesh.beam(locate(0, 1.32, 0), locate(side * 0.34, 1.66, 0), 0.1, gold);
        mesh.beam(locate(side * 0.34, 1.66, 0), locate(side * 0.37, 1.87, 0), 0.08, cream);
        for (let i = 1; i <= 3; i++)
          mesh.beam(
            locate(side * 0.1 * i, 1.32 + 0.1 * i, 0),
            locate(side * (0.1 * i + 0.137), 1.42 + 0.1 * i, 0),
            0.042,
            gold,
          );
      }
      for (let i = 0; i < 6; i++) {
        const edge = (n: number) =>
          locate(0.154 * Math.cos((n * Math.PI) / 3), 1.681, 0.154 * Math.sin((n * Math.PI) / 3));
        mesh.sheet(locate(0, 1.481, 0), edge(i), locate(0, 1.981, 0), edge(i + 1), i % 2 ? '#5acfc9' : '#c5fbec', 11);
      }
      break;
    case 'plant':
      block(0.69, 0.69);
      mesh.tube(locate(0, 0.02, 0), locate(0, 0.092, 0), 0.29, ink);
      mesh.tube(locate(0, 0.092, 0), locate(0, 0.51, 0), 0.34, '#a25136', 2, 12);
      for (const y of [0.154, 0.413, 0.485])
        mesh.tube(locate(0, y, 0), locate(0, y + 0.042, 0), 0.358, y === 0.413 ? ink : gold, 6, 12);
      mesh.tube(locate(0, 0.527, 0), locate(0, 0.543, 0), 0.321, '#362329', 2, 12);
      fern(mesh, (x, y, z) => locate(x, y + 0.535, z), 1, prop.id);
      break;
    case 'banner':
      block(1.51, 0.34);
      for (const side of sides) {
        box(side * 0.72, 1.51, 0, 0.065, 3.02, 0.07, gold, 6);
        box(side * 0.72, 0.095, 0, 0.268, 0.181, 0.309, steel);
        box(side * 0.72, 2.993, 0, 0.108, 0.171, 0.106, cream, 11);
        box(side * 0.624, 1.911, 0, 0.047, 2.028, 0.065, gold);
        for (let i = 0; i < 5; i++)
          box(side * (0.074 + i * 0.132), 0.84 + 0.039 * i, 0, 0.146, 0.25, 0.052, i === 4 ? gold : felt);
      }
      box(0, 2.95, 0, 1.61, 0.08, 0.09, gold, 6);
      box(0, 1.94, 0, 1.4, 1.95, 0.042, ink);
      hanging(mesh, sigil, (x, y) => locate(-x, 1.95 + y, -0.027), 1.19);
      hanging(mesh, sigil, (x, y) => locate(x, 1.95 + y, 0.027), 1.19);
      break;
    case 'shelf':
      block(1.74, 0.57);
      box(0, 1.14, 0.25, 1.73, 2.27, 0.08, steel);
      for (const side of sides) box(side * 0.84, 1.14, 0, 0.08, 2.28, 0.56, oak);
      for (let i = 0; i < 5; i++) {
        box(0, 0.13 + i * 0.53, 0, 1.7, 0.076, 0.55, oak);
        if (i === 4) break;
        const shelf = 0.168 + i * 0.53;
        if (i === 0) {
          for (const side of sides) {
            box(0.393 * side, shelf + 0.207, 0, 0.714, 0.409, 0.446, ink);
            box(0.393 * side, shelf + 0.257, -0.226, 0.237, 0.058, 0.024, gold);
          }
        } else {
          const sign = i % 2 === 0 ? 1 : -1;
          volumes(mesh, (x, y, z) => locate(x + 0.272 * sign, shelf + y, z - 0.082), yaw, 9, i);
          for (let j = 0; j < 3; j++) {
            box(
              -0.473 * sign,
              shelf + 0.054 + j * 0.114,
              -0.027,
              0.417,
              0.103,
              0.322,
              [felt, '#468477', gold][(i + j) % 3]!,
            );
          }
        }
      }
      box(0, 2.18, -0.271, 1.592, 0.041, 0.059, cream, 11);
      break;
    case 'lamp':
      block(0.53, 0.53);
      mesh.tube(locate(0, 0.02, 0), locate(0, 0.08, 0), 0.266, steel);
      mesh.tube(locate(0, 0.08, 0), locate(0, 0.133, 0), 0.178, gold);
      mesh.tube(locate(0, 0.133, 0), locate(0, 1.93, 0), 0.032, gold);
      for (const side of sides) mesh.beam(locate(side * 0.163, 0.084, 0), locate(0, 0.48, 0), 0.034, oak);
      lantern(mesh, (x, y, z) => locate(x, y + 1.413, z), 0.327, 0.53);
      mesh.lamp(...locate(0, 1.37, 0), 4.21, cream, 0.98);
  }
}
