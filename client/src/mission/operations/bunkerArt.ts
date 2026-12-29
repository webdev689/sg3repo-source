// All depths and contacts come from the live mission survey. Reuse the Last Shift's
// fittings, desk records, plates and evidence in the world, at the actual elevation.
import type { FieldG, Point } from '../render/g.ts';
import { black, dark, iron, steel, copper } from '../wreck/kit.ts';
import { type Bunker, bunkerRise } from './bunker.ts';
import { wallKit, pair, plate, amber, ice, enamel, dispatch } from './shiftKit.ts';
import { stores } from './shiftStores.ts';
import { drawing, lampRack } from './shiftTraces.ts';
import { remnant } from './shiftRelics.ts';
import { shining } from './siteKit.ts';

function shell(g: FieldG, b: Bunker) {
  const { x, z, floor: y, powered } = b;
  const light = powered ? ice : amber;
  for (const part of b.walls) g.box(part.x, part.y, part.z, part.w, part.h, part.d, part.paint);
  const k = wallKit(g, x, z, 'N', y);
  // Service entrance, numbered cap and parallel yellow rails on the actual 5 m incline.
  k.block(0, 3.8, 12.08, 6.74, 1.08, 0.22, black);
  k.panel(enamel('PUMP 07', light), 0, 3.8, 12.201, 3.89, 0.75);
  for (const side of pair) {
    k.block(side * 3.22, 1.63, 12.1, 0.46, 3.26, 0.25, iron);
    for (let j = 0; j < 7; j++) k.block(side * 3.22, 0.28 + j * 0.42, 12.24, 0.3, 0.18, 0.04, amber, 0, side * 0.41);
    k.block(side * 5.95, 2.25, 12.01, 1.86, 0.62, 0.18, dark);
    k.panel(enamel(side < 0 ? '07' : 'L1', amber), side * 5.95, 2.25, 12.12, 1.68, 0.49);
    for (let v = 12; v < 28; v += 4) {
      const post = (d: number): Point => [x + side * 7.7, bunkerRise(b, z + d) + 1.1, z + d];
      const top = post(v);
      g.rod([top[0], top[1] - 1.1, top[2]], top, 0.063, black, 5);
      g.rod(top, post(v + 4), 0.05, copper, 5);
    }
    k.block(side * 7.8, 5.45, 27.7, 0.26, 0.58, 0.26, iron);
    k.block(side * 7.8, 5.81, 27.7, 0.22, 0.17, 0.22, shining(powered ? 0x8cf9ef : 0xffb04e));
    // Raised joints and vents are flush with the walkable lid.
    for (let j = -2; j <= 2; j++) k.block(side * 4, 5.26, 4 * j, 7.95, 0.02, 3.96, j % 2 ? iron : dark);
    for (let j = 0; j < 10; j++) k.block(side * 5, 5.292, 7.3 + 0.14 * j, 2.52, 0.045, 0.067, black);
  }
  const deck = (u: number, v: number, offset = 0.024): Point => [x + u, bunkerRise(b, z + v) + offset, z + v];
  const stripe = (u: number, v: number) => deck(u, v, 0.039);
  for (let v = 12; v < 28; v += 4)
    for (let u = -8; u < 8; u += 4) {
      g.tile(plate('deck', Math.abs(u + v) % 3, 'dim'), deck(u, v), deck(u + 4, v), deck(u + 4, v + 4), deck(u, v + 4));
      if (u === -4 || u === 0) {
        const edge = u === 0 ? 2.76 : -2.94;
        g.quad(stripe(edge, v), stripe(edge + 0.18, v), stripe(edge + 0.18, v + 3.6), stripe(edge, v + 3.6), amber);
      }
    }
}

function chamber(g: FieldG, b: Bunker) {
  const { x, z, floor: y, powered, variant } = b;
  const active = powered ? 'pool' : 'ember';
  const k = wallKit(g, x, z, 'N', y);
  // Leave a continuous dark gap at each joint. A powered line lights the
  // equipment side. The opposite lane always has emergency lamps to navigate by.
  for (let j = 0; j < 6; j++) {
    const v = -10 + j * 4;
    for (let i = 0; i < 4; i++) {
      const u = -6 + 4 * i;
      k.mat(plate('deck', (i + j) % 4, i === 2 && j % 2 ? active : i === 0 ? 'edge' : 'dim'), u, 0.022, v, 4, 4);
      k.mat(plate('roof', (i + j) % 3, 'edge'), u, 4.33, v, 4, 4);
      if (j === 0) k.panel(plate('wall', i, active), u, 2.17, -11.98, 4, 4.34);
    }
    for (const s of pair) {
      const wall = wallKit(g, x + 8 * s, z + v, s < 0 ? 'W' : 'E', y);
      wall.panel(plate('wall', j % 4, j % 2 ? 'edge' : active), 0, 2.17, 0.02, 4, 4.34);
      wall.block(1.89, 2.17, 0.11, 0.22, 4.32, 0.18, iron);
      wall.block(0, 0.25, 0.08, 4, 0.5, 0.08, dark);
      wall.bar([-2, 3.6, 0.26], [2, 3.6, 0.26], 0.12, j % 3 ? iron : copper, 7);
      wall.bar([-2, 3.23, 0.26], [2, 3.23, 0.26], 0.064, steel, 6);
      wall.block(1.77, 3.43, 0.31, 0.12, 0.69, 0.17, black);
      k.block(5 * s, 4.14, v, 2.46, 0.23, 0.44, dark);
      k.block(5 * s, 4, v, 2.18, 0.062, 0.25, shining(powered ? 0x89d6d6 : 0xad653b));
      k.block(3.16 * s, 0.033, v, 0.074, 0.018, 3.42, amber);
    }
  }
  k.block(0, 4.24, 0, 0.88, 0.16, 23.8, black);
  for (const s of pair) k.bar([s * 0.25, 4.11, -11.8], [s * 0.25, 4.11, 11.8], 0.085, s === 1 ? iron : copper, 5);
  const exit = wallKit(g, x, z + 10.96, 'S', y);
  exit.panel(enamel('EXIT', ice), 0, 3.76, 0.025, 2.6, 0.58);
  for (const [i, box] of b.stores.entries())
    stores(g, box, { x, z, role: box.kind === 'bank' ? 'box' : 'pump' }, b.site, i, variant, y);
  k.panel(dispatch(powered), 0, 1.81, 4.53, 2.9, 1.31);
  k.panel(enamel(powered ? 'GRID LIVE' : 'BACKUP', powered ? ice : amber), 0, 2.82, 4.53, 2.74, 0.5);
  drawing(wallKit(g, b.sign.x, z - 11.89, 'N', y), b.site);
  remnant(wallKit(g, b.sign.x - 1.62, z - 11.89, 'N', y), b);
  lampRack(wallKit(g, x + 1.82, z - 11.89, 'N', y), variant);
}

export function drawBunker(g: FieldG, b: Bunker, t: number, steady: boolean) {
  const { x, z, floor: y, powered, variant, stores } = b;
  const far = Math.hypot(g.cam.x - x, g.cam.z - z);
  if (far > 500) return;
  const revision = [x, z, y, powered, variant, stores[1]!.x].join('/');
  g.cache('shelter/exterior', () => shell(g, b), revision);
  if (far > 92) return;
  g.cache('shelter/chamber', () => chamber(g, b), revision);
  if (far > 45) return;
  const lamp = powered ? ice : amber;
  const intensity = powered ? 0.75 : steady ? 0.34 : 0.34 + 0.06 * Math.sin(t * 3);
  for (const v of [-8, 0, 8]) g.light(x, y + 3.45, z + v, lamp, intensity, 7.2);
  g.glow(x, y + 3.89, z + 12.33, 1.45, lamp, 0.3);
  g.light(x, y + 3.05, z + 13.2, lamp, 0.52, 6.4);
}
