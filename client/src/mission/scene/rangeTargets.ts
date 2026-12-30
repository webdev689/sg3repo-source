import { newCanvas, paper } from '../keel/ink.ts';
import { drawLettering } from '../keel/pixels.ts';
import { crewLane, crewTrim } from './rangeHall.ts';
import type { G, Picture } from '../render/g.ts';
import { sideFrom } from '../field/fronts.ts';
import { fieldActor, socketPoint } from '../crew/fieldPlayer.ts';
import type { FieldCell } from '../crew/fieldAtlas.ts';
import { height, pivot, scale, width } from '../crew/native.ts';
import { rifleTrail } from '../hostiles/soldier.ts';
import { rifleTravel } from '../hostiles/soldierIssue.ts';
import type { Look, Run } from '../run.ts';

export interface RangePlate {
  x: number;
  y: number;
  depth: number;
  radius: number;
  face: 'ring' | 'diamond' | 'shield' | 'crew';
}
const faces = new Map<string, Picture>();
function face(kind: RangePlate['face'], struck: boolean) {
  const key = kind + Number(struck);
  const known = faces.get(key);
  if (known) return known;
  const picture = newCanvas(128, 128);
  const ctx = paper(picture);
  const ink = '#111d24';
  const white = '#fff4d2';
  const accent = struck ? white : kind === 'crew' ? crewTrim : kind === 'shield' ? '#59ceed' : '#fe7834';
  function fill(color: string, radius: number) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(64, 64, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  fill(ink, 64);
  fill(kind === 'crew' ? '#315951' : white, 61);
  fill(ink, 56);
  fill(accent, 52);
  fill(ink, 46);
  for (let j = 0; j < 8; j++) {
    const a = (j * Math.PI) / 4;
    ctx.fillStyle = j % 2 ? ink : accent;
    const w = j % 4 === 0 ? 12 : 4;
    const h = j % 4 === 2 ? 12 : 4;
    ctx.fillRect(64 - w / 2 + 49 * Math.cos(a), 64 - h / 2 + 49 * Math.sin(a), w, h);
  }
  if (kind === 'crew') {
    // A numbered plate is outside the shooter's course, even where the lanes overlap in perspective.
    drawLettering(ctx, '01', accent, 31, 39, 66, 49, false);
  } else if (kind === 'ring') {
    fill(white, 39);
    fill('#28333b', 34);
    fill(white, 25);
    fill(accent, 22.4);
    fill('#fff2b8', 7);
  } else {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(64, 23);
    if (kind === 'shield') {
      ctx.lineTo(96, 35);
      ctx.lineTo(94, 74);
      ctx.lineTo(82, 92);
      ctx.lineTo(64, 104);
      ctx.lineTo(46, 92);
      ctx.lineTo(34, 74);
      ctx.lineTo(32, 35);
    } else {
      ctx.lineTo(105, 64);
      ctx.lineTo(64, 105);
      ctx.lineTo(23, 64);
    }
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.fillRect(42, 59, 44, 10);
    if (kind !== 'shield') ctx.fillRect(59, 42, 10, 44);
  }
  faces.set(key, picture);
  return picture;
}

export function rangePlate(g: G, plate: RangePlate, hit?: { x: number; y: number; age: number }, steady = false) {
  const { x, y, radius: r, depth, face: kind } = plate;
  const z = -depth;
  const top = 4.08;
  // The neighbouring tracer takes time to cross its bay. The flash and
  // the sparks start as it reaches the plate, not as it leaves the gun.
  const impact = hit && kind === 'crew' ? { ...hit, age: hit.age - rifleTravel(depth + crewLane.z) } : hit;
  const lit = !!impact && impact.age >= 0 && impact.age < 0.11 && !steady;
  const tint = kind === 'crew' ? crewTrim : kind === 'shield' ? '#5dcedc' : '#ffc477';
  g.box(x, (y + top) / 2, z - 0.09, 0.082, top - y, 0.086, '#64747b');
  g.box(x, top - 0.12, z - 0.06, 0.38, 0.25, 0.27, '#384751');
  g.box(x, top - 0.12, z + 0.08, 0.25, 0.063, 0.023, tint);
  // Bolt the clamp to the back. No part of the front light or the yoke
  // may mask the upper rim where a grazing hit still counts.
  g.box(x, y + r, z - 0.1, 0.36, 0.25, 0.14, '#333e49');
  g.box(x, y + r + 0.068, z - 0.026, 0.25, 0.053, 0.022, tint);
  g.rod([x, y, z - 0.074], [x, y, z - 0.006], r, '#48525a', 10);
  g.tile(face(kind, lit), [x - r, y + r, z], [x + r, y + r, z], [x + r, y - r, z], [x - r, y - r, z]);
  if (impact) rangeImpact(g, depth, impact, steady);
}

export function rangeImpact(g: G, depth: number, hit: { x: number; y: number; age: number }, steady: boolean) {
  if (hit.age < 0 || hit.age > 0.32) return;
  const z = -depth;
  const t = hit.age;
  if (!steady) {
    g.glow(hit.x, hit.y, z + 0.04, 0.36, '#ffc674', Math.max(0, 1 - t * 5));
    for (let i = 0; i < 7; i++) {
      const a = 5.3 * i;
      const point = (u: number): [number, number, number] => [
        hit.x + Math.cos(a) * u * 1.4,
        hit.y + Math.sin(a) * u * 1.3 - 3 * u * u,
        z + 0.03 + u * (1 + (i % 3)),
      ];
      g.rod(point(Math.max(0, t - 0.036)), point(t + 0.001), 0.018 * (1 - t / 0.33), i % 2 ? '#ffc162' : '#fff9d6', 3);
    }
  }
}

// A local actor owns its pose cache. Resolve the barrel from the very cell drawn, as the field squad does.
export function laneActor() {
  let cell: FieldCell | undefined;
  const stand = fieldActor((value) => {
    cell = value;
  });
  return (g: G, look: Look, state: Run, steady: boolean) => {
    const { x, z } = state.p;
    const angle = sideFrom(g.cam, x, z);
    const picture = stand(state, look, steady, false, angle, g);
    const at = 0.018 + (pivot[1] - height + 1) * scale;
    const fine = picture.width / width;
    g.contact(x, 0.018, z, 21 * scale, 0.29, 1, [picture, pivot[0] * fine, pivot[1] * fine]);
    g.cast(picture, x, at, z, width * scale, height * scale);
    g.sprite(picture, x, at, z, width * scale, height * scale, 0.026);
    const { trace, t } = state;
    if (!cell || !trace || t - trace.born >= 0.19) return;
    const muzzle = socketPoint({ x, z }, 0.018, g.cam.yaw, cell.muzzle);
    rifleTrail(g, muzzle, [trace.x, trace.y, trace.z], t - trace.born, steady, muzzle, '#a9efe4');
  };
}
