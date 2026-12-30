// The machinery seen on the approach to each incident. Keep the lower fixtures on the wall
// side of the first cover. Anything that projects into the room hangs above the line of fire.
import { black, copper, dark, edge, iron, steel, wire } from '../wreck/kit.ts';
import { bone, brass } from '../wreck/insignia.ts';
import { tape } from '../wreck/walkStamps.ts';
import { records } from '../../platform/lastShiftRecords.ts';
import type { Room, Side, Site } from './expeditionPlan.ts';
import { random } from './land.ts';
import { timeClock } from './shiftClock.ts';
import { amber, dispatch, enamel, ice, type Kit, pair, sides } from './shiftKit.ts';

/** Face the single approach to the recorder, even when the last hall turns east or west. */
export function evidenceWall(room: Room): Side | undefined {
  if (room.role === 'box' && room.opens.length === 1) return sides[(sides.indexOf(room.opens[0]!) + 2) % 4];
  return sides.find((s) => !room.opens.includes(s));
}

// The purser and lamp clerk kept the same punch clock or lamp hooks seen at the entrance. Every tag in the mine is
// still up, for those below. On the food ship, only the card of the one who stayed outside is missing.
export function register(k: Kit, site: Site) {
  const { block, panel } = k;
  block(0, 2.21, 0.07, 10.91, 4.36, 0.33, dark);
  block(0, 3.72, 0.23, 10.81, 1.1, 0.2, black);
  panel(enamel(site === 'cave' ? 'LAMP TALLY' : 'TIME CARDS', bone), 0, 3.72, 0.35, 7.26, 1.02);
  block(-2.57, 1.65, 0.22, 4.76, 2.99, 0.17, black);
  timeClock(k, site, -2.57);
  const crew = records[site].names;
  for (let j = 0; j < 9; j++) {
    const u = 1.14 + (j % 3) * 1.49,
      y = 2.59 - Math.floor(j / 3) * 0.88;
    block(u, y, 0.26, 1.34, 0.82, 0.26, black);
    const name = crew[j];
    const stayed = j === crew.length - 1;
    if (name && (site === 'cave' || !stayed)) {
      block(u, y + 0.08, 0.39, 0.95, 0.51, 0.065, bone);
      block(u - 0.08, y + 0.21, 0.43, 0.58, 0.059, 0.029, iron);
    }
    block(u, y - 0.19, 0.44, 1.32, 0.34, 0.16, stayed ? copper : steel);
    if (name) panel(enamel(name.toUpperCase(), stayed ? amber : bone), u, y - 0.19, 0.53, 1.24, 0.27);
  }
}

// The twin winding drums share the relay's power feed. Their rims run into the
// vertical cables, ending in the two hoist couplings below.
export function winders(k: Kit) {
  const { block, bar, panel, p } = k;
  for (const s of pair) {
    const u = 7.64 * s,
      y = 4.34;
    block(u, y, 0.01, 4.93, 5.01, 0.67, dark);
    for (const j of pair) {
      const x = u + j * 2.06;
      bar([x, 0, 0.19], [x, 13, 0.19], 0.23, iron);
      bar([x, 0.42, 0.45], [x, y, 0.45], 0.09, brass, 5);
      block(x, 1.03, 0.34, 0.47, 1.22, 0.36, black);
      block(x, 1.09, 0.54, 0.29, 0.6, 0.07, amber);
    }
    bar([u, y, 0.29], [u, y, 0.4], 2, black, 12);
    const rim = (i: number, r: number) =>
      [u + Math.sin((i * Math.PI) / 6) * r, y + Math.cos((i * Math.PI) / 6) * r, 0.47] as const;
    for (let j = 0; j < 12; j++) {
      bar(rim(j, 1.93), rim(j + 1, 1.93), 0.14, j % 3 ? brass : amber);
      if (j % 2 === 0) bar(rim(j, 0), rim(j, 1.88), 0.18, edge);
    }
    bar([u, y, 0.43], [u, y, 0.57], 0.61, copper, 8);
    bar([u, y, 0.55], [u, y, 0.61], 0.34, steel, 8);
    block(u, 6.8, 0.18, 4.8, 0.82, 0.81, black);
    panel(enamel(s < 0 ? '01 STOP' : '02 LIFT', bone), u, 6.8, 0.61, 4.28, 0.74);
    block(u, 1.49, 0.21, 3.84, 0.59, 0.51, iron);
    panel(tape(), u, 1.51, 0.48, 3.59, 0.33);
    wire(k.g, [p(s * 4.05, 2.08, 0.34), p(s * 5.07, 1.31, 0.52), p(s * 5.58, 1.12, 0.38)], 0.09, black);
  }
  block(0, 6.67, 0.36, 10.16, 1.65, 1.16, dark);
  panel(enamel('NINE BELL', amber), 0, 6.67, 0.96, 8.02, 1.52);
  block(0, 1.38, 0.15, 9.48, 0.76, 0.56, black);
  for (let i = -4; i <= 4; i++) {
    block(i, 1.38, 0.44, 0.86, 0.52, 0.12, steel);
    block(i, 1.38, 0.52, 0.75, 0.39, 0.07, dark);
  }
}

// The cold store's sign and its clock lead the eye from one condenser to the other. The clock stopped with the wave,
// as the one in the docking bay did.
export function coldStore(k: Kit, id: number) {
  const { block, bar, panel, p, g } = k;
  const r = random(id + 761);
  for (const s of pair) {
    const u = s * 7.62;
    block(u, 4.15, -0.02, 5.47, 8.07, 0.66, dark);
    for (const sign of pair) {
      const x = u + sign * 2.58;
      block(x, 4.14, 0.35, 0.33, 8, 0.42, steel);
      block(x, 3.21, 0.58, 0.11, 5.66, 0.066, ice);
    }
    for (let j = 0; j < 9; j++) {
      const y = 0.31 + j * 0.182;
      block(u, y, 0.39, 4.65, 0.11, 0.11, j % 4 ? iron : steel);
    }
    block(u, 6.95, 0.36, 5.42, 1.39, 0.58, black);
    panel(enamel(s < 0 ? 'COLD STORE' : '04.10', s < 0 ? ice : amber), u, 6.95, 0.67, 5, 1.02);
    for (const y of [7.79, 1.97]) {
      block(u, y, 0.41, 5.21, 0.22, 0.42, '#afdee0');
      for (let j = 0; j < 19; j++) {
        const x = u - 2.39 + j * 0.26,
          tip = p(x + r() * 0.12, y - 0.14 - (0.17 + r() ** 3 * 0.9), 0.57);
        const a = p(x - 0.13, y - 0.073, 0.59),
          b = p(x + 0.071, y - 0.04, 0.66),
          c = p(x + 0.16, y - 0.06, 0.48);
        g.tri(a, b, tip, '#93c8d9');
        g.tri(b, c, tip, '#608f9c');
      }
    }
    bar([u, 7.75, 0.25], [u, 9.22, 0.25], 0.29, steel, 6);
    bar([u, 9.17, 0.25], [0, 9.17, 0.25], 0.29, steel, 6);
    wire(g, [p(u, 6.44, 0.58), p(s * 4.2, 5.03, 0.92), p(s * 1.52, 4.68, 1.21), p(0, 5.91, 0.52)], 0.06, brass);
  }
}

export function flightDeck(k: Kit) {
  const { block, panel } = k;
  for (const s of pair) {
    const u = s * 7.82;
    block(u, 3.82, 0.07, 6.4, 3.55, 0.52, black);
    panel(dispatch(s < 0), u, 3.82, 0.36, 6.08, 2.79);
    block(u, 5.54, 0.21, 6.37, 0.18, 0.35, amber);
    panel(tape(), u, 2.23, 0.36, 6.07, 0.17);
  }
}
