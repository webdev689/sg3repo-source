// A lock stays fixed in metres until impact. Combine intersecting capsules into one
// silhouette so a join or the cut across the centre never invents a safe edge.
import type { Volley } from '../run.ts';
import { groundStamp } from './groundStamp.ts';
import { field, g } from './frame.ts';
import { max, min } from './shared.ts';

const pixels = 480;
let sheet: OffscreenCanvas | undefined;
let last = '';

/** The smallest square containing all of the tracks and room for the under-stroke. */
export function lockBounds(v: Volley) {
  const points = v.tracks.flat();
  const left = min(...points.map((p) => p.x)),
    top = min(...points.map((p) => p.z));
  const size = max(max(...points.map((p) => p.x)) - left, max(...points.map((p) => p.z)) - top) + 2 * (v.radius + 0.22);
  return { x: left - v.radius - 0.22, z: top - v.radius - 0.22, size };
}

function drawShape(v: Volley, urgent: boolean, ctx: OffscreenCanvasRenderingContext2D) {
  const { x, z, size } = lockBounds(v);
  const low = v.phase === 3;
  const line = low ? '#ffc357' : '#ff473b';
  const inside = low ? '#fff2ae' : '#ffb491';
  ctx.clearRect(0, 0, pixels, pixels);
  ctx.save();
  ctx.scale(pixels / size, pixels / size);
  ctx.translate(-x, -z);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [a, b] of v.tracks) {
    ctx.moveTo(a.x, a.z);
    // Skia drops point-sized strokes under some transforms. Give a strike disc
    // a half-millimetre baseline, shorter than a tenth of a texel.
    ctx.lineTo(b.x + (a.x === b.x && a.z === b.z ? 0.0005 : 0), b.z);
  }
  const band = (amount: number, color: string) => {
    ctx.lineWidth = (v.radius + amount) * 2;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  // The outer edge of the bright rail is exactly the damage boundary.
  band(0.047, '#1d0d13');
  band(0, urgent ? inside : line);
  band(-0.073, low ? '#653920' : '#69172c');
  band(-0.123, urgent ? line : inside);
  ctx.globalCompositeOperation = 'destination-out';
  band(-0.16, '#ffffff');
  ctx.globalCompositeOperation = 'source-over';
  // Spare diagonal bars let the deck texture and pods show through. An upward double
  // chevron distinguishes the jumpable wave without relying on colour.
  const stamp = new OffscreenCanvas(40, 40),
    b = stamp.getContext('2d')!;
  b.strokeStyle = urgent ? inside : line;
  b.lineWidth = urgent ? 4 : 2.5;
  b.beginPath();
  if (low) {
    for (const t of [11, 23]) {
      b.moveTo(9, t + 8);
      b.lineTo(20, t);
      b.lineTo(31, t + 8);
    }
  } else {
    for (const k of [-40, 0, 40]) {
      b.moveTo(k - 4, 44);
      b.lineTo(k + 44, -4);
    }
  }
  b.stroke();
  const pattern = ctx.createPattern(stamp, 'repeat')!;
  pattern.setTransform({ a: 0.021, d: 0.021 });
  ctx.lineWidth = (v.radius - 0.14) * 2;
  ctx.strokeStyle = pattern;
  ctx.stroke();
  ctx.restore();
}

/** Two uploads per attack, independent of camera motion and size. */
export function warningFloor(v: Volley, progress: number) {
  const { x, z, size } = lockBounds(v);
  const urgent = progress >= 0.72;
  const key = JSON.stringify([v.start, v.tracks, v.radius, v.phase, urgent]);
  if (!sheet || key !== last) {
    sheet ??= new OffscreenCanvas(pixels, pixels);
    drawShape(v, urgent, sheet.getContext('2d')!);
    g.dirty(sheet);
    last = key;
  }
  // Keep the decal clear of floor scars and below the creature contact pads.
  const y = 0.056;
  if (field) return groundStamp(sheet, x + size / 2, y, z + size / 2, size, size, 0, true);
  g.tile(sheet, [x, y, z], [x + size, y, z], [x + size, y, z + size], [x, y, z + size]);
}
