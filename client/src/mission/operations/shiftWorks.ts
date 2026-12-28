// Machinery that changes with the Company's own state. No local countdown or moving barrier can get out of
// step with a release, including for a seat that reconnects partway through the charge.
import type { ExpeditionState } from '../../rules/operation.ts';
import type { G, Point } from '../render/g.ts';
import { black, dark, iron, steel } from '../wreck/kit.ts';
import { bone, brass, plate } from '../wreck/insignia.ts';
import { spike } from '../wreck/crystal.ts';
import { skin } from '../wreck/skins.ts';
import type { Room, Site } from './expeditionPlan.ts';
import { bulkhead } from './shiftHull.ts';
import { relaySeconds, relayRadius } from './shiftLimits.ts';
import { contractReader } from './shiftContract.ts';
import { evidenceWall } from './shiftEvidence.ts';
import { random, type XZ } from './land.ts';
import { amber, deck, enamel, ice, pair, wallKit } from './shiftKit.ts';

export { doors } from './shiftDoors.ts';

const glyph = { relay: 'RELAY', roll: 'CREW ROLL', release: 'FREIGHT DOOR', box: 'RECORDER' };
const pass = { relay: 'ONLINE', roll: 'COPIED', release: 'OPEN', box: 'PLAYED' };

function ring(g: G, at: XZ, r: number, width: number, h: number, col: string, n: number, broken = false) {
  const { x, z } = at;
  const p = (i: number, d: number): Point => [
    x + d * Math.sin((2 * i * Math.PI) / n),
    deck + h,
    z + d * Math.cos((2 * i * Math.PI) / n),
  ];
  for (let i = 0; i < n; i++) {
    if (broken && i % 4 === 3) continue;
    g.quad(p(i, r - width), p(i, r), p(i + 1, r), p(i + 1, r - width), col);
  }
}

type Job = 'relay' | 'roll' | 'box' | 'release';

// Each breaker is physically attached to the hoist bank. A power cut freezes the
// number lit because the remaining charge only falls while a soldier holds the ring.
function hoistLights(g: G, r: Room, state: ExpeditionState) {
  const side = evidenceWall(r);
  if (!side) return;
  const k = bulkhead(g, r, side);
  const lit = state.powered
    ? 9
    : Math.max(0, Math.min(8, Math.floor(((relaySeconds - (state.charge ?? relaySeconds)) * 9) / relaySeconds)));
  for (let i = 0; i < 9; i++) {
    const x = i - 4;
    const col = i < lit ? ice : i === lit && state.charge !== null ? amber : '#493934';
    k.block(x, 1.38, 0.563, 0.62, 0.29, 0.032, col);
    if (i < lit) g.glow(...k.p(x, 1.38, 0.59), 1.21, ice, 0.22);
  }
}

function socket(g: G, r: Room, job: Job, col: string, label: string) {
  const { x, z, h } = r;
  // A recessed contact wheel, flush enough to rappel onto. Four readers under the overhead head can
  // be seen from opposite approaches. The edge stripes on the floor are the same width in every bay.
  g.rod([x, deck + 0.008, z], [x, deck + 0.058, z], 1.586, black, 10);
  ring(g, r, 1.62, 0.114, 0.07, steel, 24);
  ring(g, r, 1.35, 0.141, 0.076, col, 32, true);
  ring(g, r, 0.92, 0.105, 0.078, plate, 16);
  const { mat } = wallKit(g, x, z);
  mat(skin(job === 'roll' ? 'screen' : 'seam', 1), 0, 0.067, 0, 1.27, 1.01);
  const rim = 4.61;
  for (const side of ['N', 'E', 'S', 'W'] as const) {
    const { block, panel, bar } = wallKit(g, x, z, side);
    block(0, 4.39, 1.17, 2.69, 0.92, 0.52, iron);
    block(0, 4.26, 1.47, 2.53, 0.64, 0.11, dark);
    panel(enamel(label, col), 0, 4.26, 1.537, 2.38, 0.52);
    block(0, 3.89, 1.32, 1.72, 0.121, 0.33, col);
    block(0, 4.93, 1.16, 1.87, 0.12, 0.38, brass);
    bar([1.23, rim, 1.16], [2.42, h - 0.03, 2.41], 0.16, iron, 5);
    bar([1.25, rim, 1.19], [1.45, h - 0.1, 1.47], 0.062, steel);
    for (const s of pair) bar([s * 0.53, 0.041, 2.23], [0, 0.041, 1.91], 0.039, col);
    block(0, 0.016, 2.38, 1.26, 0.023, 0.08, col);
  }
  g.rod([x, deck + rim, z], [x, deck + h, z], 0.93, dark, 9);
  for (let j = 0; j < 7; j++) {
    const y = deck + rim + ((h - rim) * j) / 7;
    g.rod([x, y, z], [x, y + 0.18, z], 1.26, j === 2 ? col : iron, 9);
  }
  if (job === 'box') {
    const rand = random(46);
    for (let i = 0; i < 23; i++) {
      const a = i * 5.3;
      spike(
        g,
        x + Math.cos(a),
        deck + 6.7 + rand() * 2.4,
        z + Math.sin(a),
        -1.88 + rand() * 0.47,
        0.18 + rand() * 0.26,
        Math.cos(a) * 1.74,
        Math.sin(a) * 1.74,
        rand,
      );
    }
  }
}

export function work(g: G, r: Room, state: ExpeditionState, t: number, revision: string, site: Site) {
  const { x, z, role } = r;
  const reader = contractReader(state, r);
  if (role !== 'relay' && role !== 'roll' && role !== 'box' && role !== 'release') {
    // Deep Descent can choose a room without a permanent socket. Keep its
    // temporary plate beside the drill, clear of the service box.
    if (
      reader?.status === 'active' &&
      state.contract?.kind === 8 &&
      (reader.label === 'SAMPLE' || reader.label === 'GO DEEPER')
    )
      for (const side of ['N', 'S'] as const)
        wallKit(g, x, z, side).mat(enamel(reader.label, amber), 0, 0.023, 2.78, 1.93, 0.47);
    return;
  }
  if (role === 'relay' && site === 'cave') hoistLights(g, r, state);
  // Both send stations accept a recovered register, including a closed freight
  // door. Revise the cached overhead reader when the task changes.
  const send =
    !reader &&
    (role === 'relay' || role === 'release') &&
    state.incident?.job === 3 &&
    state.recovered &&
    state.exit.phase === 'locked';
  const on = reader
    ? reader.status !== 'active'
    : !send && { relay: state.powered, roll: state.recovered, release: state.shortcut, box: state.opened }[role];
  const col = reader?.status === 'idle' ? steel : on ? ice : amber;
  const label = reader?.label ?? (send ? 'SEND ROLL' : on ? pass[role] : glyph[role]);
  g.cache('shift/post/' + role, () => socket(g, r, role, col, label), revision + '/' + label + '/' + col, 'visible');
  for (const s of pair) for (const u of pair) g.glow(x + s, deck + 3.86, z + u, 0.96, col, 0.39);
  // Read off the nearest edge only while an interaction is possible. Fixed lettering
  // on the opposite side read upside down once the player crossed onto the pad.
  if (!on && (role !== 'relay' || state.charge === null)) {
    const dx = g.cam.x - x,
      dz = g.cam.z - z;
    if (Math.hypot(dx, dz) > 2.83) {
      const side = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'W' : 'E') : dz > 0 ? 'N' : 'S';
      wallKit(g, x, z, side).mat(enamel(label, col), 0, 0.023, 2.78, 1.93, 0.47);
    }
    const scale = 0.85 + 0.09 * Math.sin(t * 2.7);
    g.glow(x, deck + 0.42, z, 2.53, col, 0.34 * scale);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.094 + t * 0.24;
      const h = deck + 0.13 + (i % 3) * 0.138 + 0.22 * (1 + Math.sin(t * 2.7));
      g.box(x + 0.61 * Math.sin(a), h, z + 0.61 * Math.cos(a), 0.23, 0.053, 0.044, col, a);
    }
  }
  if (role === 'relay' && state.charge !== null) {
    g.cache(
      'shift/charge',
      () => {
        ring(g, r, relayRadius + 0.032, 0.121, 0.038, ice, 72, true);
        ring(g, r, relayRadius - 0.23, 0.045, 0.042, bone, 72);
      },
      revision,
      'visible',
    );
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI * 0.2;
      g.glow(
        x + Math.sin(a) * (relayRadius - 0.02),
        deck + 0.14,
        z + Math.cos(a) * (relayRadius - 0.02),
        0.92,
        ice,
        0.29,
      );
    }
  }
}
