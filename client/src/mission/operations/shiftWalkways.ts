// The transverse walkways use the same ordered parts the room collides with.
// Static plates are baked with their room. Only the car and its position lamps move.
import type { G } from '../render/g.ts';
import { black, copper, dark, edge, iron, steel, wire } from '../wreck/kit.ts';
import { brass, bone } from '../wreck/insignia.ts';
import { tape, wardCross } from '../wreck/walkStamps.ts';
import type { Room, ExpeditionPlan } from './expeditionPlan.ts';
import { gallery, shaftTop, stepHeight, type Walk } from './shiftGalleries.ts';
import { amber, enamel, ice, pair, plate, shale, wallKit, type Kit } from './shiftKit.ts';
import { leftBehind } from './shiftLocker.ts';
import { grip } from './shiftTreads.ts';
import { stone } from './shiftCave.ts';
import { weather } from './shiftVistas.ts';

// The pitch line is the foot contact surface. Keep each riser a little less than a
// standard step, with a contrasting lip and a stringer on the underside of the flight.
function flight({ g, p, block, mat }: Kit, f: Walk, sign: number, worn: boolean) {
  const { u, v, w, d, h, top } = f;
  const toe = v + (sign * d) / 2;
  const n = 18;
  const rise = h / n;
  const tread = d / n;
  const at = (s: number, t: number, off: number) => p(u + (s * w) / 2, top - h + h * t + off, toe - sign * d * t);
  g.quad(at(-1, 0, -0.16), at(-1, 1, -0.16), at(1, 1, -0.16), at(1, 0, -0.16), dark);
  for (const s of pair) {
    g.rod(at(s, 0, -0.065), at(s, 1, -0.065), 0.126, iron, 4);
    g.rod(at(s, 0, 0.025), at(s, 1, 0.025), 0.043, brass, 4);
  }
  for (let i = 0; i < n; i++) {
    const z = toe - sign * tread * (i + 0.5);
    const y = top - h + rise * (i + 0.52);
    block(u, y - rise / 2, z, w, rise, tread + 0.005, i % 2 ? edge : iron);
    mat(grip(worn && i % 3 === 1), u, y + 0.006, z, w - 0.04, tread);
    if (i % 4 === 0)
      for (const s of pair)
        block(u + s * (w / 2 - 0.115), y - 0.041, z + sign * tread * 0.5, 0.16, 0.046, 0.027, amber);
  }
}

function floor(k: Kit, f: Walk, plan: ExpeditionPlan, id: number) {
  const { u, v, w, d, h, top } = f;
  const { block, mat } = k;
  const long = w > d;
  const cave = plan.site === 'cave';
  block(u, top - h * 0.5, v, w, h, d, dark);
  const n = Math.ceil(Math.max(w, d) / 2.8);
  for (let i = 0; i < n; i++) {
    const offset = (i + 0.5) / n - 0.5;
    const face = (i + id) % 4;
    const sheet = cave && i % 3 === 0 ? shale(face, plan.variant) : plate('deck', face, face === 1 ? 'ember' : 'dim');
    mat(
      sheet,
      u + (long ? w * offset : 0),
      top + 0.005,
      v + (long ? 0 : d * offset),
      long ? w / n : w,
      long ? d : d / n,
    );
    if (n > 2)
      block(
        u + (long ? w * offset : 0),
        top - h - 0.06,
        v + (long ? 0 : d * offset),
        long ? 0.11 : w - 0.04,
        0.18,
        long ? d - 0.04 : 0.11,
        iron,
      );
  }
  for (const s of pair) {
    const x = u + (long ? 0 : ((w - 0.08) * s) / 2);
    const z = v + (long ? ((d - 0.08) * s) / 2 : 0);
    block(x, top - 0.07, z, long ? w - 0.032 : 0.093, 0.155, long ? 0.093 : d - 0.032, cave ? copper : steel);
    block(x, top + 0.013, z, long ? w - 0.12 : 0.034, 0.019, long ? 0.034 : d - 0.12, id % 2 ? brass : bone);
    if (n > 3 && s > 0)
      for (let j = -1; j <= 1; j++) {
        block(u + j * w * 0.33, top - h - 0.018, v, 1.84, 0.16, 0.52, black);
        block(u + j * w * 0.33, top - h - 0.108, v, 1.24, 0.034, 0.23, weather(plan)[0]);
      }
  }
}

// Ward air filters, a fractured mineral baffle or the air sampler above a vacuum sleeve.
function chase(k: Kit, plan: ExpeditionPlan, f: Walk) {
  const { u, v, top, w, d, h } = f;
  const { block, bar, p, g } = k;
  const tall = h > 1;
  const low = top - h;
  const wreck = plan.site === 'wreck';
  const cave = plan.site === 'cave';
  const s = Math.sign(u);
  const ore = stone(plan.variant);
  const metal = cave ? ore.faces[2] : wreck ? '#5e5b50' : iron;
  block(u, top - h * 0.5, v, w, h, d, metal);
  if (tall) {
    const x = u - s * (w / 2 + 0.006);
    for (const sign of pair) {
      const z = v + sign * (d / 2 - 0.05);
      block(x, low + h * 0.5, z, 0.07, h, 0.11, steel);
      block(x - s * 0.036, low + 1.45, z, 0.031, 0.69, 0.072, weather(plan)[0]);
    }
    if (cave) {
      for (let j = 0; j < 7; j++) {
        const z = v + (j % 2 ? 0.31 : -0.31);
        const a = p(x, low + 0.18 + j * 0.34, z);
        const b = p(x, low + 0.49 + j * 0.34, -z + 2 * v);
        g.tri(a, b, p(x - s * 0.104, low + 0.32 + j * 0.34, v), ore.faces[j % 5]!);
        if (j % 3 === 1) g.rod(a, b, 0.027, ore.vein);
      }
    } else if (wreck) {
      const [a, , b] = p(x, 0, v);
      const face = wallKit(g, a, b, s === 1 ? 'E' : 'W');
      face.panel(wardCross(), 0, low + 1.72, 0.008, 1.06, 1.06);
      for (const y of [0.44, 0.57, 0.7]) block(x, low + y, v, 0.072, 0.054, d - 0.32, black);
      block(x, low + 2.55, v, 0.061, 0.084, d - 0.27, brass);
    } else {
      for (let j = -2; j <= 2; j++) {
        const z = v + j * 0.37;
        bar([x, low + 0.24, z], [x, top - 0.18, z], 0.091, j % 2 ? steel : dark, 5);
        block(x - s * 0.05, low + 1.67, z, 0.121, 0.074, 0.17, j === 1 ? amber : ice);
      }
    }
    return;
  }
  for (const sign of pair) {
    const z = v + sign * (d / 2 - 0.36);
    block(0, low - 0.084, z, 2.67, 0.17, 0.32, black);
    block(0, low - 0.179, z, 2.21, 0.044, 0.18, weather(plan)[0]);
    const frame = wallKit(g, p(0, 0, z)[0], p(0, 0, z)[2], sign === 1 ? 'N' : 'S');
    frame.panel(enamel(cave ? 'VENT' : wreck ? 'WARD' : 'AIR', bone), 0, top - 0.12, 0.384, 1.37, 0.19);
    bar([sign * 0.89, top, v - 1.55], [sign * 0.89, top + 0.12, v + 1.55], 0.113, steel);
  }
}

export function upperWorks(g: G, r: Room, plan: ExpeditionPlan) {
  if (r.form !== 'court') return;
  const { spans, approach, side, car } = gallery(r, plan);
  const k = wallKit(g, r.x, r.z);
  const { block, bar, p, mat } = k;
  const worn = plan.site === 'wreck';
  const tint = weather(plan)[0];
  for (const [id, f] of spans.entries()) {
    const { use, u, v, top, w, d, h } = f;
    if (use === 'stair') flight(k, f, approach, worn);
    else if (use === 'landing') floor(k, f, plan, id);
    else if (use === 'housing') chase(k, plan, f);
    else if (use === 'locker') leftBehind(g, r, plan, approach, f);
    else if (use === 'lip') block(u, top - h * 0.5, v, w, h, d, brass);
    else if (use === 'pier') {
      block(u, top * 0.5, v, w, h, d - 0.172, iron);
      for (const s of pair) {
        const z = v + s * (d / 2 - 0.041);
        block(u, top * 0.5, z, w + 0.04, h, 0.09, black);
        block(u, 0.97, z, w + 0.06, 0.28, 0.1, amber);
      }
      mat(tape(), u, top + 0.012, v, w, d - 0.21);
    }
  }
  // The load is carried out to the four full-height piers. Drop lamps show
  // both ground approaches, without putting posts in either return aisle.
  for (const s of pair)
    for (const t of pair) {
      const end = t * (t === approach ? 3.59 : 7.14);
      for (const y of [stepHeight, shaftTop]) {
        bar([s * 7.86, y - 0.146, end], [s * 9.12, y - 0.146, t * 9.7], 0.177, iron);
        bar([s * 7.88, y - 0.12, end], [s * 9.1, y - 1.45, t * 9.59], 0.081, steel);
      }
      if (t === approach) {
        const a = p(s * 6.8, stepHeight - 0.24, t * 10.5);
        const b = p(s * 8.97, stepHeight - 0.24, t * 10.5);
        g.rod(a, b, 0.155, copper);
        block(s * 6.8, stepHeight - 0.36, t * 10.29, 1.39, 0.12, 0.14, tint);
        mat(tape(), s * 6.8, 0.03, t * 8.67, 2.44, 0.34);
      }
    }
  // Feed cables and a large counterweight above the opening stay high enough
  // for a passenger to jump or walk straight off the raised platform.
  for (const s of pair) {
    bar([car.u + s * 1.26, 11.1, car.v], [car.u + s * 1.26, r.h - 0.08, car.v], 0.113, copper, 5);
    block(car.u + s * 1.26, 11.13, car.v, 0.54, 0.52, 3.56, steel);
  }
  block(car.u, 11.44, car.v, 3.38, 0.36, 2.94, iron);
  mat(plate('roof', 1, 'pool'), car.u, 11.213, car.v, 2.38, 2.68);
  wire(g, [p(car.u, 11.54, car.v), p(side * 9.84, 12.66, car.v), p(side * 10, 12.99, -approach * 9.48)], 0.114, black);
}

export function freightCar(g: G, room: Room, plan: ExpeditionPlan, lift: number) {
  if (room.form !== 'court') return;
  const { car } = gallery(room, plan);
  const { u, v, w, d } = car;
  const { block, mat } = wallKit(g, room.x, room.z);
  const docked = lift < 0.05 || lift > shaftTop - 0.05;
  if (lift > 0.18) {
    block(u, (lift - 0.14) * 0.5, v, w - 0.032, lift - 0.14, d - 0.032, dark);
    const folds = Math.ceil((lift - 0.18) / 0.58);
    for (let i = 0; i < folds; i++)
      block(u, ((i + 0.5) * (lift - 0.18)) / folds, v, w - 0.012, 0.083, d - 0.012, i % 2 ? iron : edge);
  }
  block(u, lift - 0.09, v, w, 0.18, d, steel);
  mat(plate('deck', 1, 'pool'), u, lift + 0.01, v, w - 0.13, d - 0.13);
  for (const s of pair) {
    mat(tape(), u, lift + 0.018, v + s * (d / 2 - 0.23), w - 0.26, 0.24);
    block(u + s * (w / 2 - 0.062), lift, v, 0.116, 0.049, d - 0.023, docked ? ice : amber);
    block(u + s * 1.27, 10.86, v, 0.32, 0.08, 1.65, docked ? ice : amber);
  }
  for (let i = -1; i <= 1; i++) {
    block(u + i * 0.37, lift + 0.019, v, 0.21, 0.026, 0.86, docked ? ice : amber);
  }
}
