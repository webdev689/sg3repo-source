// The room owns the seal. Only animate a release witnessed from this mission, with no delay to
// unsealed(), the collision change or the sightline into the newly reachable compartment.
import type { ExpeditionState } from '../../rules/operation.ts';
import type { Camera, G } from '../render/g.ts';
import { black, dark, iron, steel } from '../wreck/kit.ts';
import { brass } from '../wreck/insignia.ts';
import { skin } from '../wreck/skins.ts';
import { tape, hand } from '../wreck/walkStamps.ts';
import { gateHeight, gateDepth, type Door, type ExpeditionPlan } from './expeditionPlan.ts';
import { unsealed } from './expeditionPath.ts';
import { alarm, amber, enamel, ice, mouth, pair, wallKit, type Kit } from './shiftKit.ts';

const captions = { relay: 'ISOLATION', roll: 'CREW ROLL', release: 'FREIGHT DOOR' };
const half = gateDepth / 2;
const travel = mouth + 0.05;
const seconds = 0.84;
interface Stroke {
  last: number;
  start: number | null;
  slide: number;
}

// A new plan owns new door objects. Skip the stroke on joins, time jumps, or a return from steady mode.
// With no wall-clock time involved, a pause holds both leaves exactly where they were.
const strokes = new WeakMap<Door, Stroke>();
function stroke(cam: Camera, d: Door, open: boolean, t: number, steady: boolean) {
  let s = strokes.get(d);
  if (!s) {
    s = { last: t, start: null, slide: open ? 1 : 0 };
    strokes.set(d, s);
  }
  if (!open || steady || t < s.last || t - s.last > seconds) {
    s.start = null;
    s.slide = open ? 1 : 0;
  }
  s.last = t;
  if (!open || s.slide === 1) return s.slide;
  s.start ??= t;
  // The dogs kick free quickly, then the runners brake into the wall pockets.
  const u = Math.min(1, (t - s.start) / seconds);
  const drive = u * (1 + u * (1 - u));
  // A player waiting up against the seal can pass on the very tick a squadmate frees it.
  // Retract ahead of the camera, even when crossing off centre, and never run the motor backwards.
  const normal = Math.abs(d.acrossX ? cam.z - d.z : cam.x - d.x);
  const lateral = Math.abs(d.acrossX ? cam.x - d.x : cam.z - d.z);
  const clearance = Math.min(1, (lateral + 0.57) / travel) * Math.max(0, Math.min(1, (2.75 - normal) / 1.8));
  s.slide = Math.max(s.slide, drive, clearance);
  return s.slide;
}

// When the intake trips, the passage closes. Keep the room beyond
// in the sight set while the two leaves cross it. This presentation state
// never opens a route or permits a shot through the room's closed seal.
const closingTime = 0.42;
const witnessed = new WeakMap<Door, { last: number; open: boolean; start: number | null }>();
export function shutter(plan: ExpeditionPlan, state: ExpeditionState, steady: boolean) {
  const intake = plan.doors.find((door) => door.kind === 'relay');
  if (!intake) return;
  const { incident, t } = state;
  const open = unsealed(intake, state);
  const prior = witnessed.get(intake);
  const stroke = prior ?? { last: t, open, start: null };
  if (
    steady ||
    open ||
    !incident?.spent ||
    incident.isolated ||
    incident.age === undefined ||
    t < stroke.last ||
    t - stroke.last > closingTime
  ) {
    stroke.start = null;
  } else if (stroke.open) {
    stroke.start = t;
  }
  stroke.last = t;
  stroke.open = open;
  if (!prior) witnessed.set(intake, stroke);
  if (stroke.start === null) return;
  const progress = (t - stroke.start) / closingTime;
  if (progress >= 1) {
    stroke.start = null;
    return;
  }
  return { door: intake, slide: 1 - progress * progress * (3 - 2 * progress) };
}

function tripWarning(g: G, door: Door, state: ExpeditionState, steady: boolean) {
  const trip = state.incident;
  if (door.kind !== 'relay' || !trip?.intake || trip.age === undefined || trip.isolated || trip.spent) return;
  // One pair of lamps goes dark every two seconds. If the threshold is
  // occupied, a steady red line stays lit until the catches settle.
  const remaining = Math.max(0, Math.ceil((12 - trip.age) / 2));
  const pulse = steady || !remaining ? 0.65 : 0.56 + 0.21 * Math.cos(trip.age * 3.6);
  for (const front of [true, false]) {
    const { block, p } = kit(g, door, front);
    for (const sign of pair) {
      for (let i = 0; i < 6; i++) {
        const x = sign * (0.2 + 0.38 * i);
        block(x, gateHeight - 0.478, half + 0.525, 0.292, 0.108, 0.048, i < remaining ? amber : alarm);
      }
      block(sign * 2.84, 1.94, half + 0.542, 0.087, 1.86, 0.06, alarm);
      g.glow(...p(sign * 2.84, 2.58, half + 0.61), 1.48, alarm, pulse);
    }
  }
}

// The guides, limit switches and track stay bolted in place after the panels disappear into the wall.
function frame(k: Kit, open: boolean) {
  const { block, panel } = k;
  const col = open ? ice : alarm;
  block(0, gateHeight - 0.28, half + 0.18, mouth * 2, 0.53, 0.58, black);
  block(0, gateHeight - 0.31, half + 0.49, 3.12, 0.123, 0.049, col);
  block(0, 0.011, half + 0.05, 2 * mouth, 0.018, 0.27, black);
  block(0, 0.025, half + 0.09, 2 * mouth, 0.014, 0.045, steel);
  for (const side of pair) {
    const u = side * (mouth - 0.084);
    block(u, gateHeight / 2, half + 0.3, 0.168, gateHeight, 0.23, black);
    block(u, 1.94, half + 0.43, 0.09, 1.86, 0.052, col);
    block(u, 4.91, half + 0.43, 0.073, 3.18, 0.061, steel);
    for (const y of [0.5, 3.11, 6.69]) {
      block(u, y, half + 0.4, 0.28, 0.26, 0.23, iron);
      block(u, y, half + 0.52, 0.19, 0.07, 0.032, brass);
    }
    panel(tape(), side * 2.23, gateHeight - 0.31, half + 0.483, 1.03, 0.13);
    for (let i = 0; i < 3; i++) block(side * (2.66 - i * 0.21), 0.028, half + 0.04, 0.1, 0.012, 0.115, col);
  }
}

// Keep the old enamel, worn stripes and prints. Each half of the sign and its backing rides
// its own leaf. The jambs overlap their edges throughout the full stroke on both faces.
function leaf(k: Kit, kind: Door['kind'], side: number, offset: number, open: boolean) {
  const { block, panel, bar } = k;
  const u = (v: number) => side * (offset + v);
  const col = open ? ice : alarm;
  const uv = side < 0 ? ([0, 0, 0.5, 1] as const) : ([0.5, 0, 1, 1] as const);
  block(u(mouth * 0.5), 3.68, half + 0.016, mouth - 0.24, 6.97, 0.032, iron);
  for (const y of [1.48, 4.08, 6.21]) {
    block(u(mouth * 0.5), y, half + 0.044, mouth - 0.53, 1.78, 0.036, black);
    panel(skin('wall', y > 3 ? 2 : 1), u(mouth * 0.5), y, half + 0.071, mouth - 0.71, 1.62);
  }
  for (let j = 0; j < 3; j++) {
    const y = 3.14 + j * 1.19;
    bar([u(2.68), y + 0.83, half + 0.06], [u(0.31), y, half + 0.06], 0.092, dark);
    bar([u(2.68), y + 0.87, half + 0.14], [u(0.31), y + 0.04, half + 0.14], 0.029, brass);
  }
  block(u(0.124), 3.68, half + 0.053, 0.22, 7.01, 0.106, steel);
  block(u(0.056), 3.68, half + 0.114, 0.042, 6.82, 0.016, col);
  block(u(0.76), 1.54, half + 0.093, 0.56, 0.31, 0.062, black);
  block(u(0.76), 1.54, half + 0.134, 0.46, 0.161, 0.028, col);
  block(u(1.118), 2.56, half + 0.09, 2.236, 1.14, 0.14, black);
  panel(enamel(open ? '<<<  >>>' : captions[kind], open ? ice : amber), u(1.02), 2.58, half + 0.17, 2.04, 0.89, uv);
  panel(tape(), u(1.3975), 0.57, half + 0.14, 2.795, 0.23, uv);
  if (side === -1) panel(hand(2), u(1.39), 1.61, half + 0.083, 0.45, 0.65);
}

function kit(g: G, d: Door, front: boolean) {
  return wallKit(g, d.x, d.z, d.acrossX ? (front ? 'N' : 'S') : front ? 'W' : 'E');
}

function leaves(g: G, d: Door, slide: number, open: boolean) {
  const offset = slide * travel;
  const near = kit(g, d, true);
  const far = kit(g, d, false);
  if (!open && !slide) near.block(0, gateHeight / 2, 0, 2 * mouth, gateHeight, gateDepth, dark);
  for (const side of pair) {
    if (open || slide > 0) {
      near.block(side * (offset + mouth / 2), gateHeight / 2, 0, mouth, gateHeight, gateDepth, dark);
      // Machined tongues appear only on the revealed edge between the two plates.
      for (const y of [0.91, 2.86, 5.66]) near.block(side * offset, y, 0, 0.041, 0.27, 0.31, brass);
    }
    leaf(near, d.kind, side, offset, open);
    leaf(far, d.kind, side, offset, open);
  }
}

export function doors(
  g: G,
  plan: ExpeditionPlan,
  status: ExpeditionState,
  revision: string,
  steady: boolean,
  closure?: ReturnType<typeof shutter>,
) {
  const far = (g.cam.atmosphere?.visibility ?? 52) + mouth + 1.5;
  for (const door of plan.doors) {
    const { x, z, kind } = door;
    const open = unsealed(door, status);
    const slide = stroke(g.cam, door, open, status.t, steady);
    if (Math.hypot(g.cam.x - x, g.cam.z - z) > far) continue;
    const closing = closure?.door === door;
    g.cache(
      'shift/lock/' + kind,
      () => {
        frame(kit(g, door, true), open);
        frame(kit(g, door, false), open);
        if (!open && !closing) leaves(g, door, 0, false);
      },
      revision + '/' + (closing ? 'closing' : open),
      'visible',
    );
    if (open && slide < 1) leaves(g, door, slide, true);
    if (closing) leaves(g, door, closure.slide, false);
    tripWarning(g, door, status, steady);
    // Fade the halo as the eye passes the lamp. The two physical strips stay lit on both faces.
    const normal = door.acrossX ? g.cam.z - z : g.cam.x - x;
    const falloff = Math.max(0, Math.min(1, (Math.abs(normal) - half - 0.48) / 1.32));
    if (falloff === 0) continue;
    const k = kit(g, door, normal > 0);
    const intensity = 0.42 * falloff * falloff * (3 - 2 * falloff);
    for (const side of pair) g.glow(...k.p(side * 2.89, 2, half + 0.48), 1.32, open ? ice : alarm, intensity);
  }
}
