// The leaves run inside the authored threshold walls. Each pair shares a motor.
// Travel is measured in metres, so visibility and geometry use exactly the same gap.
import type { Piece } from './hullPieces.ts';
import type { Kit } from './kit.ts';

export const jambs = [-5.094, 5.094] as const;
export type Gaps = readonly [number, number];
type Position = { readonly x: number; readonly z: number };
const TRAVEL = 1.54;
const THICKNESS = 0.114;
const OPEN = 0.41;
const HOLD = 0.85;
const SHUT = 0.62;

function leaf(kit: Kit, z: number, side: number, lamp: string) {
  // Overlap the sill and header slightly. The centre seals meet on the centreline.
  kit.block([side * 0.765, 1.57, z], [1.53, 3.2, THICKNESS], 'rubber', 0.008);
  for (const face of [-1, 1]) {
    const panel = (x: number, y: number, offset: number, w: number, h: number, d: number, tile: string) =>
      kit.block([side * x, y, z + face * offset], [w, h, d], tile);
    panel(0.797, 1.59, 0.063, 1.43, 3.14, 0.04, 'hatch');
    panel(0.066, 1.59, 0.068, 0.085, 3.14, 0.048, 'brushed');
    panel(0.8, 1.65, 0.087, 1.36, 0.39, 0.02, 'recess');
    panel(0.85, 1.65, 0.098, 0.92, 0.19, 0.018, 'darkGlass');
    panel(0.22, 1.65, 0.101, 0.052, 0.255, 0.014, lamp);
    panel(0.81, 0.21, 0.09, 1.35, 0.29, 0.028, 'tread');
    panel(0.78, 0.41, 0.09, 1.28, 0.075, 0.018, 'hazard');
    panel(1.24, 2.55, 0.087, 0.31, 0.87, 0.022, 'service');
    // Painted chevrons point away from the seam on both faces.
    for (const sign of [-1, 1])
      kit.beam(
        [side * 0.26, 1.03 + 0.19 * sign, z + face * 0.096],
        [side * 0.46, 1.03, z + face * 0.096],
        0.021,
        'ivory',
        0.067,
      );
  }
}

export const pressureDoors: readonly Piece[] = jambs.flatMap((z, pair) =>
  [-1, 1].map((side): Piece => ({
    name: (pair ? 'Operations' : 'Command') + (side < 0 ? ' port door' : ' starboard door'),
    slot: 'fixed',
    tier: 0,
    zone: 'pressure',
    slide: 1 + 2 * pair + Number(side > 0),
    draw: (kit) => leaf(kit, z, side, pair ? 'litAmber' : 'litBlue'),
  })),
);

function motor(z: number) {
  let lift = 0,
    hold = 0,
    ready = false;
  return (dt: number, people: readonly Position[], cue?: (z: number, opening: boolean) => void) => {
    // Sense distance to the opening, including someone approaching from the side.
    let distance = Infinity;
    for (const p of people) {
      const d = Math.hypot(p.z - z, Math.max(0, Math.abs(p.x) - 1.5));
      if (d < distance) distance = d;
    }
    const elapsed = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    const before = hold > 0;
    const near = distance < 2.65;
    // A slow frame can span the end of the hold. Only the remainder spends time closing.
    const rising = near ? elapsed : Math.min(hold, elapsed);
    hold = near ? HOLD : hold - rising;
    const opening = hold > 0;
    if (ready && before !== opening && (opening ? lift < 0.75 : lift > 0)) cue?.(z, opening);
    // Never draw a leaf through a sprint, a late network sample, or a camera cut.
    const clearance = Math.min(1, Math.max(0, (2.6 - distance) / 1.75));
    const next = Math.min(1, lift + rising / OPEN) - (elapsed - rising) / SHUT;
    lift = Math.max(clearance, ready ? next : Number(opening));
    ready = true;
    return TRAVEL * lift * lift * (3 - 2 * lift);
  };
}

export function pressureMotors() {
  const [fore, aft] = [motor(jambs[0]), motor(jambs[1])];
  return (dt: number, people: readonly Position[], cue?: (z: number, opening: boolean) => void): Gaps => [
    fore(dt, people, cue),
    aft(dt, people, cue),
  ];
}

/** A closed pair hides the entire next compartment. Leave partial silhouettes to the depth buffer. */
export function behindSeal(eye: Position, person: Position, gaps: Gaps) {
  return jambs.some((z, i) => gaps[i] === 0 && (eye.z - z) * (person.z - z) < 0);
}

/** A sightline to a name or voice has to clear both faces of the seal. */
export function throughDoors(eye: Position, head: Position, gaps: Gaps) {
  for (const i of [0, 1] as const) {
    const z = jambs[i];
    const start = Math.max(z - THICKNESS / 2, Math.min(eye.z, head.z));
    const end = Math.min(z + THICKNESS / 2, Math.max(eye.z, head.z));
    if (start > end) continue;
    const span = head.z - eye.z;
    const xAt = (at: number) => Math.abs(eye.x + ((head.x - eye.x) * (at - eye.z)) / span);
    const far = span ? Math.max(xAt(start), xAt(end)) : Math.max(Math.abs(eye.x), Math.abs(head.x));
    if (!(far < gaps[i])) return false;
  }
  return true;
}
