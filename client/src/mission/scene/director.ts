// Frame-accurate overlay transitions, readability and encounter cues (`director.js`): the eyelids, the threat ticks
// and comlink, and the meeting's drifting camera. Each moves to its edge of the screen (`edge`); the
// eyelids close over the whole of it.
import { deckLevel } from '../wreck/incline.ts';
import type { Camera } from '../render/g.ts';
import type { Step } from '../run.ts';
import { wallInView } from '../wreck/bulkhead.ts';
import { gold, ice, ink, rect, red, text } from './draw.ts';
import { ctx, edge, g, near, outside, prefs, profile, readTag, run, touchMode } from './frame.ts';
import { abs, angle, atan2, clamp, ease, hypot, lostTeam, sin, stampMask, stores } from './shared.ts';
import { orbitalSlots } from './quickOrbitals.ts';
import { vesselName } from '../../platform/vesselName.ts';
import { stageOf } from '../../platform/introStage.ts';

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
/** The threat ticks at the screen's edges, the kit's toast and the team's tags. */
export function rangeTicks() {
  const { step: s, t, p, host } = run;
  if (!stageOf(s).combat) return;
  // One indicator for the most urgent threat on each side of the player.
  const side: ({ d: number; a: number } | null)[] = [null, null];
  for (const e of host) {
    // The rifle lane appears on a genuine lock, never on a footstep behind cover.
    if (e.kind === 'soldier') continue;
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
    ctx.globalAlpha = clamp((1.56 - t + run.repair) * 2.36);
    ctx.translate(73 + edge.l, 74 + edge.t);
    rect(0, 0, 91, 17, '#0c1c22e8');
    text('+' + run.amount + '   TRAUMA KIT', 6, 12, 9, '#a2f8c4');
    ctx.restore();
  }
  if (s === 'survivors' || s === 'breach') {
    const taken = stampMask(profile.tags);
    // The quick-call tab owns this corner while the west relay is online.
    if (
      (taken || s === 'survivors') &&
      !orbitalSlots({ step: s, profile, ...(run.support && { support: run.support }) }).length
    ) {
      ctx.save();
      ctx.translate(628 + edge.r, 12 + edge.t);
      rect(0, 0, 126, 18, '#07111cd9');
      text('TEAM  04', 11, 12, 8.7, ice);
      for (let k = 0; k < 3; k++) {
        const x = 70 + k * 16,
          y = 5;
        const active = !!(profile.tags & (1 << k));
        rect(x, y, 10, 7, active ? '#a3eee2' : '#405061');
        rect(x + 2, y + 2, 6, 3, active ? '#44a7aa' : '#111922');
      }
      ctx.restore();
    }
  }
  if (!(['breach', 'survivors', 'siege', 'vault'] as Step[]).includes(s)) return;
  // Focus context is hidden when the tag prompt or controls occupy the same row.
  if (readTag() || run.note || touchMode || run.aim > 0.5) return;
  for (const m of stores) {
    if (m.id in run.used || m.out !== outside() || near(m.x, m.z) > 12) continue;
    const aid = m.type === 'aid',
      a = g.project(m.x, aid ? 0.46 : 0.78, m.z);
    if (a.depth < 0.63 || hypot(a.x - edge.w / 2, a.y - edge.h / 2) > 37) continue;
    const label = aid ? 'TRAUMA KIT   +40' : 'PRESSURE CELL';
    rect(327 + edge.x, 252 + edge.y, 114, 16, '#0b111cde');
    text(label, 384 + edge.x, 263 + edge.y, 9, aid ? ice : gold, 'center');
    break;
  }
}
// The comlink is carried into unarmed first person. The four receiver
// contacts light on the same clock as the individual recovered tags.
/** The comlink's readout in the radio and meeting films. */
export function receiver() {
  const { age: t, step: s } = run;
  if (!['radio', 'meeting'].includes(s)) return;
  const radio = s === 'radio',
    u = radio ? t - 0.5 : t - 3.74;
  if (u < 0 || u > (radio ? 9.53 : 5.77)) return;
  const y = (radio ? 44 : 50) + edge.t;
  ctx.save();
  ctx.globalAlpha = ease(u / 0.23) * ease(((radio ? 9.53 : 5.77) - u) / 0.45);
  const source = radio && profile.intro ? 'COMMAND' : vesselName(profile.intro).toUpperCase();
  const label = source + (radio ? '   /   07' : '   /   DECK');
  ctx.font = '9.4px DM';
  const width = profile.intro ? Math.max(131, Math.ceil(ctx.measureText(label).width) + 32) : 131;
  // In the two-shot, leave both faces clear and read the tags over the chart.
  const x = profile.intro && !radio ? (edge.w - width) / 2 : (radio ? 32 : 40) + edge.l;
  rect(x, y, width, 20, '#091420dc');
  for (let j = 0; j < 4; j++) rect(x + 7 + j * 3, y + 14 - j * 2, 2, 2 + j * 2, radio && j === 3 ? '#344e51' : ice);
  text(label, x + 25, y + 14, 9.4, ice);
  if (!radio && profile.tags) {
    for (const member of lostTeam) {
      const slot = member.id - 1;
      const lit = (profile.tags & (1 << slot)) !== 0 && t >= 4.31 + slot * 0.125;
      const row = y + 22 + slot * 15;
      rect(x, row, width, 14, '#091420dc');
      rect(x + 7, row + 4, 8, 6, lit ? (t < 4.74 + slot * 0.125 ? gold : ice) : '#344e51');
      text(member.name, x + 25, row + 10, 9.4, lit ? ice : '#778a96');
    }
  }
  ctx.restore();
}
/** The meeting's camera `c`, drifting `t` seconds in. */
export function hoverDeck(c: Camera, s: Step, t: number) {
  if (s !== 'meeting') return;
  // Sight down the aisle on the starboard side of the chart table.
  c.z += 1.65;
  c.pitch -= 0.227;
  if (prefs.steady) return;
  c.pitch += 0.11 * (1 - ease(t / 2.4));
  c.y += 0.013 * sin(t * 2.12);
  c.x += 0.12 * ease(t / 4);
  c.yaw += 0.035 * sin(0.33 * t);
}
