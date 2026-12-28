// Frame-accurate overlay transitions, readability and encounter cues (`director.js`): the eyelids and the threat
// ticks. The ticks move to the screen's edges (`edge`); the eyelids close over the whole of it.
import { fieldMotion } from '../hudMotion.ts';
import { deckLevel } from '../wreck/incline.ts';
import { gaze } from '../render/geometry.ts';
import type { Step } from '../run.ts';
import { wallInView } from '../wreck/bulkhead.ts';
import { gold, ice, ink, rect, red, text } from './draw.ts';
import { uiEnvelope } from '../../platform/uiMotion.ts';
import { ctx, edge, g, near, outside, prefs, run, touchMode } from './frame.ts';
import { dot } from './ribbon.ts';
import { abs, angle, atan2, clamp, cos, ease, hypot, pi, stores } from './shared.ts';
import { stageOf } from '../../platform/introStage.ts';

/** How far off the middle of the player's look a store is still under the sight, as a cosine. */
const CONE = cos((7 * pi) / 180);

/** Closing eyes: shut by `amount`. */
export function eyelids(amount: number) {
  const h = 1 - clamp(amount);
  if (h >= 1) return;
  ctx.save();
  ctx.scale(edge.w / 768, edge.h / 432);
  ctx.fillStyle = '#05080f';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-10, 217 + s * 245);
    ctx.lineTo(-10, 217 + s * h * 125);
    ctx.quadraticCurveTo(375, 217 + s * h * 579, 778, 217 + s * h * 125);
    ctx.lineTo(778, 217 + s * 245);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
/** The threat ticks at the screen's edges, and the kit's toast. */
export function rangeTicks() {
  const { step: s, t, p, host } = run;
  if (!stageOf(s).combat) return;
  // One indicator for the most urgent threat on each side of the player.
  const side: ({ d: number; a: number } | null)[] = [null, null];
  for (const e of host) {
    // The rifle lane appears on a genuine lock, never on a footstep behind cover.
    if (e.kind === 'soldier' || e.kind === 'nest') continue;
    if (e.t < 0 || e.contact === 'scout' || e.hp <= 0 || s === 'strafe' || e.kind === 'bulwark') continue;
    const a = angle(atan2(e.x - p.x, p.z - e.z) - p.yaw);
    const d = near(e.x, e.z),
      i = +(a > 0);
    if (abs(a) < 0.8 || d > 7.2 || (side[i] && d >= side[i].d)) continue;
    if (
      run.walls?.length &&
      wallInView(
        run.walls,
        [p.x, p.y, p.z],
        [e.x, (e.lift ?? deckLevel(run.ramps ?? [], e.x, e.z)) + (e.kind === 'skitter' ? 0.48 : 1.25), e.z],
      )
    )
      continue;
    side[i] = { d, a };
  }
  side.forEach((q, i) => {
    if (!q) return;
    ctx.save();
    const close = q.d < 2.26;
    ctx.translate(i ? 738 + edge.r : 30 + edge.l, 210 + edge.y + 24 * clamp((abs(q.a) - 1.57) / 1.57));
    ctx.globalAlpha = 0.74 + 0.26 * ease(1 - q.d / 7);
    if (!i) ctx.scale(-1, 1);
    for (let k = 0; k < (close ? 2 : 1); k++) {
      const off = -7 * k;
      ctx.beginPath();
      ctx.moveTo(off - 5, -10);
      ctx.lineTo(off + 3, 0);
      ctx.lineTo(off - 5, 10);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = close ? red : gold;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  });
  if (t - run.repair < 1.56) {
    ctx.save();
    ctx.globalAlpha = uiEnvelope(t - run.repair, Infinity, prefs.steady) * clamp((1.56 - t + run.repair) * 2.36);
    ctx.translate(73 + edge.l, 74 + edge.t);
    rect(0, 0, 91, 17, '#0c1c22e8');
    text('+' + run.amount + '   TRAUMA KIT', 6, 12, 9, '#a2f8c4');
    ctx.restore();
  }
  if (!(['breach', 'survivors', 'siege', 'vault'] as Step[]).includes(s)) return;
  // Focus context is hidden when a caption or controls occupy the same row.
  if (run.note || touchMode || run.aim > 0.5) return;
  for (const m of stores) {
    if (m.id in run.used || m.out !== outside() || near(m.x, m.z) > 12) continue;
    const aid = m.type === 'aid',
      to = [m.x - g.cam.x, (aid ? 0.46 : 0.78) - g.cam.y, m.z - g.cam.z] as const,
      ahead = dot(to, gaze(g.cam));
    if (ahead < 0.63 || ahead < CONE * hypot(...to)) continue;
    const label = aid ? 'TRAUMA KIT   +40' : 'PRESSURE CELL';
    fieldMotion.draw(
      ctx,
      'supplies',
      () => {
        rect(327 + edge.x, 252 + edge.y, 114, 16, '#0b111cde');
        text(label, 384 + edge.x, 263 + edge.y, 9, aid ? ice : gold, 'center');
      },
      4,
    );
    break;
  }
}
