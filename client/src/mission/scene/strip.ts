// The clock under the compass: what is coming, how long until it does, and how far along it is.
import { ctx, edge } from './frame.ts';
import { gold, ice, ink, rect, text, white } from './draw.ts';
import { pi } from './shared.ts';

// Keep bearings on the rails, clear of the rifle sights and touch controls.
function needle(x: number, y: number, bearing: number, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, pi * 2);
  ctx.fillStyle = '#04111cc9';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#a0cece8c';
  ctx.stroke();
  ctx.rotate(bearing);
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(-5, 6);
  ctx.lineTo(0, 3.5);
  ctx.lineTo(5, 6);
  ctx.closePath();
  ctx.fillStyle = gold;
  ctx.fill();
  ctx.restore();
}

/** The clock, with `ticks` on its line and an arrow to the `road` it comes by. */
export function strip(
  label: string,
  reading: string,
  progress: number,
  ticks: readonly number[] = [],
  road: number | null = null,
) {
  ctx.save();
  ctx.translate(384 + (edge.l + edge.r) * 0.5, edge.t + 36);
  rect(-98, 0, 196, 17, '#081320d9');
  if (road !== null) needle(-86, 8, road, 0.63);
  text(label, road !== null ? -74 : -91, 11, 9, ice);
  text(reading, 92, 11, 9, white, 'right', 'Space');
  rect(-96, 15, 192, 1, '#363f42');
  rect(-96, 15, 192 * progress, 1, ice);
  for (const at of ticks) rect(-96 + 192 * at, 14, 1, 3, ink);
  ctx.restore();
}
