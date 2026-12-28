// Both panes look into a shared maintenance well. Build it once, from
// the west or north end of the survey, and slope the edges between landings.
import { black, dark, iron, copper, steel } from '../wreck/kit.ts';
import { bone, brass } from '../wreck/insignia.ts';
import { tape, hand } from '../wreck/walkStamps.ts';
import type { ExpeditionPlan, Room } from './expeditionPlan.ts';
import { amber, enamel, ice, inward, mouth, pair, type Kit } from './shiftKit.ts';
import { glazing } from './shiftReveal.ts';
import { elevation, tier } from './shiftStrata.ts';
import type { Well } from './shiftLookthrough.ts';

const foot = 0.64,
  lintel = 5.2,
  half = 2.6;

export function inspection(k: Kit, plan: ExpeditionPlan, r: Room, well: Well) {
  const { block, bar, panel } = k;
  const other = plan.rooms[well.a === r.id ? well.b : well.a]!;
  const number = String(other.id + 1).padStart(2, '0');
  const tone = well.rise === 0 ? ice : amber;
  const mid = (foot + lintel) / 2;
  const span = lintel - foot;
  block(0, foot / 2, -0.12, 2 * mouth, foot, 0.27, iron);
  block(0, (lintel + r.h) / 2, -0.12, 2 * mouth, r.h - lintel, 0.27, dark);
  for (const s of pair) {
    block(((mouth + half) / 2) * s, mid, -0.14, mouth - half, span, 0.28, dark);
    block(half * s, mid, 0.08, 0.21, span + 0.4, 0.32, iron);
    block(half * s, mid, 0.251, 0.071, span + 0.22, 0.035, steel);
    for (const h of [foot, lintel]) {
      block(0, h, 0.08, half * 2 + 0.36, 0.25, 0.36, black);
      block(0, h, 0.27, half * 2 + 0.18, 0.12, 0.057, iron);
      bar([s * (half - 0.06), h === foot ? h + 0.53 : h - 0.53, 0.14], [s * (half - 0.58), h, 0.14], 0.14, iron);
      for (let i = 0; i < 3; i++) block(s * (half - 0.47 - i * 0.37), h, 0.31, 0.14, 0.123, 0.025, tone, 0, 0.21);
    }
    for (const h of [1.37, 2.84, 4.31]) block(half * s, h, 0.29, 0.25, 0.12, 0.075, black);
    block(s * 1.71, mid, 0.029, 0.041, span, 0.08, steel);
    block(s * 2.82, 1.72, 0.032, 0.11, 1.71, 0.135, black);
  }
  panel(glazing(plan), 0, mid, 0, half * 2, span);
  block(0, foot + 0.19, 0.12, half * 2, 0.057, 0.09, brass);
  panel(enamel(other.name.toUpperCase().replaceAll('’', "'"), bone), 0, lintel + 0.61, 0.09, 4.3, 0.82);
  panel(enamel('F' + tier(plan, other.z) + ' / ' + number, tone), 0, 0.34, 0.115, 1.78, 0.36);
}

export function lightWell({ block, bar, p, g }: Kit, well: Well, plan: ExpeditionPlan) {
  const mid = (foot + lintel) / 2,
    span = lintel - foot;
  const tone = well.rise === 0 ? ice : amber;
  // Via onDeck both ends of a rod rise with their respective room. A
  // straight box would miss the second sill on a change of grade.
  const far = -(well.alongX ? well.w : well.d) - 2 * inward;
  const base = elevation(plan, p(0, 0, 0)[2]);
  for (const s of pair) {
    const side = half * s;
    const h = s === 1 ? lintel : foot;
    g.quad(p(side, foot, 0), p(side, lintel, 0), p(side, lintel, far), p(side, foot, far), dark);
    g.quad(p(-half, h, 0), p(half, h, 0), p(half, h, far), p(-half, h, far), s === 1 ? black : iron);
    for (const y of [foot + 0.13, lintel - 0.14]) {
      bar([side * 0.9, y, 0], [side * 0.9, y, far], 0.105, iron, 7);
      bar([side * 0.82, y, 0], [side * 0.82, y, far], 0.046, s > 0 ? copper : steel, 5);
    }
    const n = Math.ceil(-far / 3);
    for (let j = 0; j < n; j++) {
      const z = (far * (j + 0.5)) / n;
      // Ribs follow the straight rail between sills. The walking deck
      // stays level for a few metres before its ramp begins.
      const rise = base + (well.rise * z) / far - elevation(plan, p(0, 0, z)[2]);
      block(side, mid + rise, z, 0.16, span, 0.21, black);
      block(0, h + rise, z, half * 2, 0.14, 0.23, s > 0 ? iron : dark);
      block(side * 0.96, 3.44 + rise, z, 0.1, 0.63, 0.099, tone);
    }
  }
}

// No destination board. The service shutters have been hauled up by hand.
// Keep all loose metal above jump height and away from the six-metre aisle.
export function serviceMouth({ block, bar, mat, panel }: Kit, h: number, site: ExpeditionPlan['site']) {
  block(0, (h + 4.96) / 2, -inward, mouth * 2, h - 4.96, inward * 2, dark);
  for (let i = 0; i < 8; i++) {
    block(0, 5.15 + 0.3 * i, 0.052, 2 * mouth, 0.23, 0.17, i % 2 ? iron : dark);
    block(0, 5.11 + 0.3 * i, 0.152, 2 * mouth, 0.034, 0.028, steel);
  }
  block(0, 5.02, 0.18, mouth * 2, 0.23, 0.27, black);
  panel(tape(), 0, 5.02, 0.324, mouth * 2, 0.176);
  for (const s of pair) {
    block((mouth + 0.22) * s, 3.8, 0, 0.43, 7.6, 0.7, black);
    block((mouth + 0.22) * s, 3.8, 0.36, 0.3, 7.6, 0.072, iron);
    for (let i = 0; i < 5; i++) {
      bar(
        [s * (mouth + 0.16), 1.23 * i, 0.53],
        [s * (mouth + 0.16), 1.23 * (i + 1), 0.53],
        0.065,
        site === 'cave' ? brass : copper,
      );
      block((mouth + 0.19) * s, 1.23 * i + 0.29, 0.53, 0.24, 0.093, 0.19, steel);
    }
    for (let i = 0; i < 3; i++) block(s * 2.81, 0.025, 0.25 + i * 0.35, 0.079, 0.011, 0.225, brass);
  }
  mat(hand(1), 0.54, 0.031, 0.53, 0.41, 0.51);
  mat(hand(2), 0.62, 0.032, 1.16, 0.34, 0.42);
}
