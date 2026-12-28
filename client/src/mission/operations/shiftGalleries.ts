// All heights here are measured from the bottom of the court, including the freight car.
// Use ordinary shell flights. A road deck would send ground navigation across the top.
import { deck, type ExpeditionPlan, type Room } from './expeditionPlan.ts';
import type { FieldPart } from './fieldDamage.ts';
import { elevation } from './shiftStrata.ts';
import { random } from './land.ts';

export const stepHeight = 3.8;
export const shaftTop = 2 * stepHeight;
export const carSize = 3.2;
const thickness = 0.24;

export type Walk = {
  u: number;
  v: number;
  top: number;
  w: number;
  d: number;
  h: number;
  use: 'landing' | 'stair' | 'hoist' | 'pier' | 'housing' | 'lip' | 'locker';
};
const layouts = new WeakMap<Room, ReturnType<typeof fit>>();

function fit(r: Room, plan: ExpeditionPlan) {
  const rng = random(Math.imul(plan.seed, 0x9a33) + r.id);
  const approach: 1 | -1 = rng() < 0.5 ? 1 : -1;
  const side = rng() < 0.5 ? 1 : -1;
  const spans: Walk[] = [];
  const span = (use: Walk['use'], u: number, v: number, top: number, w: number, d: number, h = thickness) => {
    const part = { use, u, v: v * approach, top, w, d, h };
    spans.push(part);
    return part;
  };
  // Each stair has its own aisle to the next foot. The straight stairwell lets
  // the same local pursuit graph serve both levels, including from the opposite wing.
  for (const s of [-1, 1]) {
    for (const y of [stepHeight, shaftTop]) {
      span('stair', s * 6.8, 6.2, y, 2.4, 4.4, stepHeight);
    }
    span('landing', s * 5.6, 9.5, stepHeight, 4.8, 2.2);
    span('landing', s * 4.4, 6.2, stepHeight, 2.4, 4.4);
  }
  // Each mezzanine joins both heads. Beyond it a short transverse corridor runs
  // under a higher flank. Omit either the middle of the roof or that of the lower level.
  const bottom = plan.site === 'cave' || (plan.site === 'derelict' && plan.variant === 1);
  for (const top of [stepHeight, shaftTop]) {
    span('landing', 0, 2.55, top, 16, 2.9);
    span('landing', 0, -5.8, top, 16, 3.2);
    if (bottom === (top === stepHeight)) {
      span('landing', 0, -1.55, top, 3.2, 5.3);
    } else {
      for (const s of [-1, 1]) span('landing', s * 6.6, -1.55, top, 2.8, 5.3);
    }
    // A raised lip lets the player see a drop walking backwards, but can be stepped over.
    span('lip', 0, -7.32, top + 0.18, 16, 0.16, 0.18);
    for (const s of [-1, 1]) span('lip', s * 7.92, 2.55, top + 0.18, 0.16, 2.9, 0.18);
  }
  // No overhanging landing can pin a passenger. The threshold is a full-height wall,
  // slightly wider than the car. Its flush top and the platform make one walkable floor.
  span('pier', 8.24 * side, -5.8, shaftTop, 0.48, 4, shaftTop);
  const car = span('hoist', 10.08 * side, -5.8, 0, carSize, carSize, shaftTop);
  // An inspection passage between the open landings. Side panels stop rounds as well as feet.
  const y = bottom ? stepHeight : shaftTop;
  span('housing', 0, -1.55, y + 3, 3.2, 4.14, 0.22);
  const len = plan.site === 'wreck' ? 3.9 : plan.site === 'cave' ? 1.45 : 2.54;
  for (const s of [-1, 1]) span('housing', 1.49 * s, -1.55 + (s * (4 - len)) / 2, y + 2.78, 0.22, len, 2.78);
  const locker = span('locker', -3.1 * side, -6.89, shaftTop + 2.01, 1.62, 0.7, 2.01);
  return { spans, car, approach, side, bottom, locker };
}

export function gallery(r: Room, plan: ExpeditionPlan) {
  let data = layouts.get(r);
  if (!data) {
    data = fit(r, plan);
    layouts.set(r, data);
  }
  return data;
}

export function galleryEvidence(room: Room, plan: ExpeditionPlan) {
  const { locker } = gallery(room, plan);
  return { x: room.x + locker.u, z: room.z + locker.v };
}

export function galleryParts(plan: ExpeditionPlan): FieldPart[] {
  const room = plan.rooms.find((r) => r.form === 'court');
  if (!room) return [];
  const { spans, approach } = gallery(room, plan);
  const floor = deck + elevation(plan, room.z);
  return spans.map(({ u, v, top, w, h, d, use }, id) => ({
    id: 'gallery-' + id,
    x: room.x + u,
    z: room.z + v,
    y: floor + top - h * 0.5,
    w,
    h,
    d,
    yaw: 0,
    kind: 'shell',
    paint: 0x465367,
    ...(use === 'stair' ? { stair: approach === 1 ? (-1 as const) : (1 as const) } : {}),
    ...(use === 'hoist' ? { hoist: true as const } : {}),
  }));
}
