// Machinery that changes with the Company's own state. No local countdown or moving barrier can get out of
// step with a release, including for a seat that reconnects partway through the charge.
import type { ExpeditionState } from '../../rules/operation.ts';
import type { G, Point } from '../render/g.ts';
import { black, dark, iron, steel, wire } from '../wreck/kit.ts';
import { bone, brass, plate } from '../wreck/insignia.ts';
import { spike } from '../wreck/crystal.ts';
import { skin } from '../wreck/skins.ts';
import { stamp } from '../wreck/stamps.ts';
import { tape, hand } from '../wreck/walkStamps.ts';
import { gateHeight, gateDepth, type Door, type ExpeditionPlan, type Room, type Site } from './expeditionPlan.ts';
import { unsealed } from './expeditionPath.ts';
import { bulkhead } from './shiftHull.ts';
import { relaySeconds, relayRadius } from './shiftLimits.ts';
import { evidenceWall } from './shiftEvidence.ts';
import { random, type XZ } from './land.ts';
import { amber, alarm, deck, enamel, ice, mouth, pair, wallKit } from './shiftKit.ts';

const captions = { relay: 'NO POWER', roll: 'RECORD LOCK', release: 'FAR SIDE' };
const glyph = { relay: 'RELAY', roll: 'CREW ROLL', release: 'RELEASE', box: 'RECORDER' };
const pass = { relay: 'ONLINE', roll: 'COPIED', release: 'OPEN', box: 'READ' };

function pressureDoor(g: G, door: Door, open: boolean) {
  const { x, z, kind, acrossX } = door;
  const half = gateDepth / 2;
  if (!open)
    g.box(
      x,
      deck + gateHeight / 2,
      z,
      acrossX ? mouth * 2 : gateDepth,
      gateHeight,
      acrossX ? gateDepth : mouth * 2,
      dark,
    );
  for (const s of pair) {
    const { block, panel, bar } = wallKit(g, x, z, acrossX ? (s === 1 ? 'N' : 'S') : s === 1 ? 'E' : 'W');
    const col = open ? ice : alarm;
    for (const side of pair) {
      block(side * (mouth - 0.079), 3.73, half, 0.162, gateHeight, 0.16, black);
      block(side * (mouth - 0.079), 1.94, half + 0.11, 0.099, 1.86, 0.072, col);
      if (open) continue;
      block(side * mouth * 0.5, 3.68, half + 0.026, mouth - 0.24, 6.97, 0.052, iron);
      for (const y of [1.48, 4.08, 6.21]) {
        block(side * mouth * 0.5, y, half + 0.07, mouth - 0.53, 1.78, 0.058, black);
        panel(skin('wall', y > 3 ? 2 : 1), side * mouth * 0.5, y, half + 0.118, mouth - 0.71, 1.62);
      }
      for (const j of [0, 1, 2]) {
        const y = 2.96 + j * 1.19;
        bar([side * 2.68, y + 0.83, half + 0.16], [side * 0.31, y, half + 0.16], 0.17, dark);
        bar([side * 2.68, y + 0.87, half + 0.26], [side * 0.31, y + 0.04, half + 0.26], 0.053, brass);
      }
      block(side * 0.124, 3.68, half + 0.18, 0.22, 7.01, 0.24, steel);
      block(side * 0.056, 3.68, half + 0.31, 0.042, 6.82, 0.039, alarm);
      block(side * 0.76, 1.54, half + 0.171, 0.56, 0.31, 0.13, black);
      block(side * 0.76, 1.54, half + 0.26, 0.46, 0.161, 0.041, col);
    }
    if (!open) {
      block(0, 2.56, half + 0.32, 4.47, 1.14, 0.24, black);
      panel(enamel(captions[kind], amber), 0, 2.58, half + 0.45, 4.08, 0.89);
      panel(tape(), 0, 0.57, half + 0.36, 5.59, 0.23);
      panel(hand(2), -1.39, 1.61, half + 0.139, 0.45, 0.65);
    }
    block(0, gateHeight - 0.28, half + 0.07, mouth * 2, 0.53, 0.58, black);
    block(0, gateHeight - 0.31, half + 0.39, 3.12, 0.123, 0.049, col);
  }
}
export function doors(g: G, plan: ExpeditionPlan, status: ExpeditionState, revision: string) {
  for (const door of plan.doors) {
    const { x, z, kind } = door;
    if (Math.hypot(g.cam.x - x, g.cam.z - z) > 55) continue;
    const open = unsealed(door, status);
    g.cache('shift/lock/' + kind, () => pressureDoor(g, door, open), revision + '/' + open, 'visible');
    const s = Math.sign(door.acrossX ? g.cam.z - z : g.cam.x - x);
    const k = wallKit(g, x, z, door.acrossX ? (s > 0 ? 'N' : 'S') : s > 0 ? 'W' : 'E');
    for (const side of pair) g.glow(...k.p(side * 2.89, 2, 0.52), 1.32, open ? ice : alarm, 0.42);
  }
}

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

function socket(g: G, r: Room, job: Job, on: boolean) {
  const { x, z, h } = r;
  const col = on ? ice : amber;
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
    panel(enamel(on ? pass[job] : glyph[job], col), 0, 4.26, 1.537, 2.38, 0.52);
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
  if (role !== 'relay' && role !== 'roll' && role !== 'box' && role !== 'release') return;
  if (role === 'relay' && site === 'cave') hoistLights(g, r, state);
  const on = { relay: state.powered, roll: state.recovered, release: state.shortcut, box: state.opened }[role];
  const col = on ? ice : amber;
  g.cache('shift/post/' + role, () => socket(g, r, role, on), revision + '/' + on, 'visible');
  for (const s of pair) for (const u of pair) g.glow(x + s, deck + 3.86, z + u, 0.96, col, 0.39);
  // Read off the nearest edge only while an interaction is possible. Fixed lettering
  // on the opposite side read upside down once the player crossed onto the pad.
  if (!on && (role !== 'relay' || state.charge === null)) {
    const dx = g.cam.x - x,
      dz = g.cam.z - z;
    if (Math.hypot(dx, dz) > 2.83) {
      const side = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'W' : 'E') : dz > 0 ? 'N' : 'S';
      wallKit(g, x, z, side).mat(enamel(glyph[role], col), 0, 0.023, 2.78, 1.93, 0.47);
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

export function burst(g: G, state: ExpeditionState, steady: boolean) {
  const warn = state.warning;
  if (!warn) return;
  const { x, z, clock } = warn,
    t = steady ? 0 : state.t;
  const f = 1 - Math.min(1, clock / 3);
  const n = 13;
  const r = random(1123);
  const y = deck + 0.041;
  const p = (a: number, d: number, h: number): Point => [x + Math.sin(a) * d, y + h, z + Math.cos(a) * d];
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n;
    const span = 0.86 + r() * 1.47;
    const lift = f * (0.08 + r() * 0.47);
    const tip = a + 0.14 * r();
    g.tri(p(a, 0.07, 0), p(tip, span, 0), p(a + 0.26, 0.34, lift + 0.022), i % 2 ? '#dd452f' : '#772438');
    g.tri(p(a + 0.23, 0.08, 0), p(tip, span * 0.92, 0), p(a + 0.26, 0.34, lift + 0.022), '#341320');
    const d = span * 0.61;
    wire(
      g,
      [p(a, 0.04, 0.034), p(a + 0.072, d * 0.46, lift + 0.041), p(tip, d, 0.054)],
      0.029,
      i % 2 ? '#ffb572' : alarm,
    );
    if (i % 2) g.glow(...p(a, 0.76, lift + 0.21), 1.78, alarm, 0.35 + 0.11 * Math.sin(7 * t + i));
  }
  const { mat } = wallKit(g, x, z);
  mat(stamp(0), 0, 0.023, 0, 3.28, 3.31);
  g.glow(x, y + 0.54, z, 4.73, alarm, 0.47 + 0.23 * f);
}
