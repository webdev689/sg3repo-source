// The briefing's map: the mission's own ground as a projection, with what is on it. Hatched ground is too steep to
// walk.
import { fieldParts } from '../../client/src/mission/operations/fieldDamage.ts';
import type { XZ } from '../../client/src/mission/operations/land.ts';
import type { MissionFrame } from './messages.ts';
import type { Plan } from './sortiePlan.ts';

type Pen = CanvasRenderingContext2D;
/** The map's width in its own pixels, and how many of the land's go across it. */
export const size = 1440;
const fine = size / 2,
  rim = 0.465 * size;
/** Metres from the middle of a walled place to the map's edge. */
const place = 145;
const inks = { job: '#ffd28a', done: '#85f8db', way: '#85f8db', plain: '#f0f6fc', extra: '#a7bdce', broken: '#ff8261' };

const spread = ({ hold, radius }: Plan) => (hold ? place : radius);
/** The map's pixels to a metre. */
const scale = (plan: Plan) => rim / spread(plan);
/** Where on the ground a point of the map is, given from its top left corner to 1, 1. */
export const groundAt = (plan: Plan, u: number, v: number): XZ => ({
  x: plan.centre.x + ((u - 0.5) * size) / scale(plan),
  z: plan.centre.z + ((v - 0.5) * size) / scale(plan),
});

function sheet(width: number): [HTMLCanvasElement, Pen] {
  const made = Object.assign(document.createElement('canvas'), { width, height: width });
  return [made, made.getContext('2d')!];
}
/** Height as light, with contours, water and the slopes nobody can walk. */
function relief(plan: Plan): HTMLCanvasElement {
  const { centre, ground } = plan,
    metres = 2 / scale(plan),
    wide = fine + 1,
    level = plan.hold ? 2 : 5;
  const heights = new Float32Array(wide * wide),
    within = (i: number, j: number) => Math.hypot(i - fine / 2, j - fine / 2) < rim / 2;
  const at = (i: number, half = fine / 2) => (i - half) * metres;
  let [low, high] = [Infinity, 1];
  for (let j = 0; j < wide; j++)
    for (let i = 0; i < wide; i++) {
      const y = ground.region.height(centre.x + at(i), centre.z + at(j));
      heights[j * wide + i] = y;
      if (!within(i, j)) continue;
      low = Math.min(low, Math.max(0, y));
      high = Math.max(high, y);
    }
  const [made, g] = sheet(fine),
    image = g.createImageData(fine, fine);
  for (let j = 0; j < fine; j++)
    for (let i = 0; i < fine; i++) {
      if (!within(i, j)) continue;
      const y = heights[j * wide + i]!,
        [right, down] = [heights[j * wide + i + 1]!, heights[(j + 1) * wide + i]!];
      let ink: [number, number, number];
      if (y < 0) ink = j % 5 ? [9, 31, 51] : [20, 58, 82];
      else {
        const t = (y - low) / (high - low),
          light = Math.max(-0.4, Math.min(0.5, ((y - right + y - down) / metres) * 0.45)),
          line =
            Math.floor(y / level) !== Math.floor(right / level) || Math.floor(y / level) !== Math.floor(down / level),
          k = (0.62 + 0.5 * t + light) * (line ? 1.42 : 1);
        ink = [(20 + 44 * t) * k, (62 + 74 * t) * k, (76 + 66 * t) * k];
        if (ground.steep(centre.x + at(i), centre.z + at(j))) {
          const [r, g, b] = (i + j) % 9 < 3 ? [92, 104, 122] : [27, 33, 45];
          ink = [r * k, g * k, b * k];
        }
      }
      image.data.set([...ink, 255], 4 * (j * fine + i));
    }
  g.putImageData(image, 0, 0);
  return made;
}
/** Draws in metres from the mission's middle. */
function measured(g: Pen, plan: Plan, draw: () => void) {
  g.save();
  g.translate(size / 2, size / 2);
  g.scale(scale(plan), scale(plan));
  g.translate(-plan.centre.x, -plan.centre.z);
  draw();
  g.restore();
}
function trace(g: Pen, line: readonly XZ[]) {
  g.beginPath();
  for (const { x, z } of line) g.lineTo(x, z);
  g.stroke();
}

/** What stays the same for as long as a mission is planned here: the land, its ways, its walls and the grid. */
export function projection(plan: Plan): HTMLCanvasElement {
  const { region } = plan.ground,
    { centre } = plan,
    far = spread(plan),
    [made, g] = sheet(size);
  g.save();
  g.beginPath();
  g.arc(size / 2, size / 2, rim, 0, Math.PI * 2);
  g.clip();
  g.drawImage(relief(plan), 0, 0, size, size);
  measured(g, plan, () => {
    Object.assign(g, { lineCap: 'round', lineJoin: 'round', strokeStyle: '#c9fff03d' });
    for (const road of region.roads) {
      g.lineWidth = road.minor ? 4 : 7;
      trace(g, road.line);
    }
    Object.assign(g, { strokeStyle: '#c9fff07a', lineWidth: 1.6 });
    g.setLineDash([5, 6]);
    for (const line of region.trails) trace(g, line);
    g.setLineDash([]);
    for (const part of fieldParts(region)) {
      if (Math.hypot(part.x - centre.x, part.z - centre.z) > far + 40) continue;
      // Only what stands on the ground: an upper floor would fill in the rooms under it.
      if (part.y - part.h / 2 > plan.ground.floor(part.x, part.z) + 2) continue;
      g.save();
      g.translate(part.x, part.z);
      g.rotate(-part.yaw);
      g.fillStyle = part.kind === 'bay' ? inks.job : '#c4fbee';
      const deep = Math.max(part.d, 1.8 / scale(plan));
      g.fillRect(-part.w / 2, -deep / 2, part.w, deep);
      g.restore();
    }
    const cell = plan.hold ? 50 : 100;
    Object.assign(g, { strokeStyle: '#a9f4e52b', lineWidth: 2 / scale(plan) });
    for (let i = -Math.floor(far / cell); i <= far / cell; i++) {
      trace(
        g,
        [-far, far].map((t) => ({ x: centre.x + i * cell, z: centre.z + t })),
      );
      trace(
        g,
        [-far, far].map((t) => ({ x: centre.x + t, z: centre.z + i * cell })),
      );
    }
  });
  g.restore();
  // The rim, its bearings, north and a scale.
  Object.assign(g, { strokeStyle: '#85f8db', lineWidth: 4 });
  g.beginPath();
  g.arc(size / 2, size / 2, rim, 0, Math.PI * 2);
  g.stroke();
  for (let k = 0; k < 72; k++) {
    const [sin, cos] = [Math.sin((k * Math.PI) / 36), Math.cos((k * Math.PI) / 36)],
      out = rim + (k % 18 ? (k % 6 ? 11 : 18) : 26);
    g.lineWidth = k % 6 ? 2 : 4;
    g.beginPath();
    g.moveTo(size / 2 + sin * (rim + 5), size / 2 - cos * (rim + 5));
    g.lineTo(size / 2 + sin * out, size / 2 - cos * out);
    g.stroke();
  }
  const bar = plan.hold ? 50 : 100;
  Object.assign(g, { fillStyle: inks.plain, font: '34px DM', textBaseline: 'alphabetic' });
  g.fillText(`${bar} m`, 24, size - 46);
  g.fillRect(24, size - 32, bar * scale(plan), 6);
  g.fillText('N', size / 2 + 22, 38);
  return made;
}

/** Lays the mission over its land: the jobs, the ways in and out, and where the soldier is and has been. */
export function drawHolo(g: Pen, plan: Plan, base: CanvasImageSource, trail: readonly XZ[], live?: MissionFrame) {
  const on = ({ x, z }: XZ): [number, number] => [
    size / 2 + (x - plan.centre.x) * scale(plan),
    size / 2 + (z - plan.centre.z) * scale(plan),
  ];
  g.clearRect(0, 0, size, size);
  g.drawImage(base, 0, 0);
  const zone = (at: XZ, metres: number) => {
    g.beginPath();
    g.arc(...on(at), metres * scale(plan), 0, Math.PI * 2);
    Object.assign(g, { fillStyle: '#ff5a4838', strokeStyle: '#ff8261', lineWidth: 3 });
    g.fill();
    g.stroke();
  };
  plan.jobs.forEach((job, i) => {
    if (live?.done[i] !== undefined) return;
    if (job.kind === 'nest') zone(job, 38);
    if (!job.to) return;
    Object.assign(g, { strokeStyle: inks.job, lineWidth: 4 });
    g.setLineDash([14, 12]);
    g.beginPath();
    g.moveTo(...on(job));
    g.lineTo(...on(job.to));
    g.stroke();
    g.setLineDash([]);
    mark(job.to, `${i + 1}`, inks.job, 19);
  });
  if (trail.length > 1) {
    Object.assign(g, { strokeStyle: '#f0f6fc', lineWidth: 5, lineJoin: 'round' });
    g.beginPath();
    for (const at of trail) g.lineTo(...on(at));
    g.stroke();
  }
  function mark(at: XZ, sign: string, ink: string, half = 30) {
    const [x, y] = on(at);
    g.beginPath();
    for (const [u, v] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ] as const)
      g.lineTo(x + u * half * 1.28, y + v * half * 1.28);
    g.closePath();
    Object.assign(g, { fillStyle: '#071320f2', strokeStyle: ink, lineWidth: 4 });
    g.fill();
    g.stroke();
    Object.assign(g, { fillStyle: ink, font: `${half * 1.15}px DM`, textAlign: 'center', textBaseline: 'middle' });
    g.fillText(sign, x, y + 2);
  }
  for (const extra of plan.extras) mark(extra, '+', inks.extra, 22);
  if (plan.hold) {
    const states = { open: inks.job, shut: inks.done, broken: inks.broken };
    plan.hold.gates.forEach((gate, i) => mark(gate, 'G', states[live?.hold?.gates[i] ?? 'open'], 24));
    mark(plan.hold.core, 'M', inks.plain);
  }
  mark(plan.exit, 'X', inks.way);
  plan.jobs.forEach((job, i) => mark(job, String(i + 1), live?.done[i] === undefined ? inks.job : inks.done));
  if (!plan.hold) {
    const [x, y] = on(plan.landing);
    Object.assign(g, { strokeStyle: inks.plain, lineWidth: 3 });
    g.beginPath();
    g.arc(x, y, 54, 0, Math.PI * 2);
    g.stroke();
    mark(plan.landing, 'L', inks.plain);
  }
  if (!live) return;
  g.beginPath();
  g.arc(...on(live), 13, 0, Math.PI * 2);
  Object.assign(g, { fillStyle: '#ff8261', strokeStyle: '#071320', lineWidth: 4 });
  g.fill();
  g.stroke();
}
