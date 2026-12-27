// The clock under the compass: what is coming, how long until it does, and how far along it is.
import { fieldMotion } from '../hudMotion.ts';
import { ctx, edge, touchMode } from './frame.ts';
import { gold, ice, ink, rect, text, white } from './draw.ts';
import { C } from '../arms/painter.ts';
import { cut } from './watchInk.ts';
import { clamp, pi } from './shared.ts';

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

// Center the plates in the safe area, like the compass. The expanded Ordnance rows reach farther in on touch.
export function stripPlate(half: number, top: number, height: number) {
  const center = 384 + (edge.l + edge.r) / 2,
    room = Math.min(center - edge.l - 231, (touchMode ? 514 : 546) + edge.r - center);
  ctx.translate(center, edge.t + top);
  if (room < half) ctx.scale(clamp(room / half, 0.5, 1), 1);
  cut(-half, 0, half * 2, height, 3, C.glass, C.ink);
  rect(-half + 4, 0, half * 2 - 8, 1, C.lip);
}

// One track per physical row. Rolling clocks and the handoff from objectives to extraction
// update in place. A line that actually disappears slides back towards the compass.
export function stripRow(half: number, top: number, height: number, content: () => void) {
  const key = top === 36 ? 'clock' : top === 73 ? 'incident' : 'status';
  fieldMotion.draw(
    ctx,
    key,
    () => {
      ctx.save();
      stripPlate(half, top, height);
      content();
      ctx.restore();
    },
    -4,
  );
}

interface StripLook {
  readonly ticks?: readonly number[];
  readonly road?: number | null;
  readonly tone?: string;
  /** Where the player is with respect to the ring, independent of the countdown. */
  readonly position?: string;
  /** A threat shown under the countdown once the way out opens. */
  readonly below?: boolean;
}

/** The clock, with `ticks` on its line and an arrow to the `road` it comes by. */
export function strip(
  label: string,
  reading: string,
  progress: number,
  { ticks = [], road = null, tone = ice, position, below = false }: StripLook = {},
) {
  stripRow(98, below ? 55 : 36, 18, () => {
    if (road !== null) needle(-86, 8, road, 0.6);
    else rect(-96, 4, 2, 9, tone);
    text(label, road !== null ? -74 : -90, 12, 9.5, white, 'left', 'Space');
    if (position) text(position, 52, 12, 9, tone, 'right', 'Space');
    text(reading, 91, 12, 10.5, tone, 'right');
    const start = road !== null ? -74 : -91,
      span = 91 - start;
    rect(start, 14.5, span, 2, C.steel);
    rect(start, 14.5, span * clamp(progress), 2, tone);
    for (const at of ticks) rect(start + span * at, 14, 1.5, 3, ink);
  });
}
