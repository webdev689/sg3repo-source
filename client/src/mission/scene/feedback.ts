// Incoming hits live outside the sights. Outgoing confirmations expand from the reticle.
import type { Host } from '../run.ts';
import { wallInView } from '../wreck/bulkhead.ts';
import { damageLabels } from './damageNumbers.ts';
import { deckAt } from './deckContact.ts';
import { gold, ice, ink, rect, text, white } from './draw.ts';
import { ctx, edge, field, g, prefs, profile, run } from './frame.ts';
import { standing } from './level.ts';
import { abs, clamp, cos, ease, min, pi, sin } from './shared.ts';
import { confirmed, injuries, rifleLanes, swipes } from './signals.ts';
import { fullHealth } from '../../platform/fieldSoldier.ts';
import { stageOf } from '../../platform/introStage.ts';

const hot = '#ff593e';
const dim = '#230814';
const impact = { hit: white, weak: gold, break: ice, kill: '#ff6154' };

/** Paint under the weapon so the scope and hands can occlude a world impact. */
export function damageNumbers(meter: boolean) {
  if (prefs.damageNumbers === false || run.dead) return;
  for (const { x, y, size, value, result, alpha } of damageLabels(run, g, edge, prefs.steady, !!profile.drill, meter)) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha *= alpha;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = ink;
    ctx.fillStyle = impact[result];
    ctx.font = size + 'px DM, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText(value, 0, 0);
    ctx.fillText(value, 0, 0);
    // A cross, a chevron or a split diamond also distinguishes the colour cues.
    if (result !== 'hit') {
      ctx.translate(-Math.round(size * value.length * 0.3) - 8, 0);
      ctx.beginPath();
      if (result === 'kill') {
        ctx.moveTo(-3, -3);
        ctx.lineTo(3, 3);
        ctx.moveTo(-3, 3);
        ctx.lineTo(3, -3);
      } else {
        ctx.moveTo(-4, 0);
        ctx.lineTo(0, -4);
        ctx.lineTo(4, 0);
        if (result === 'break') {
          ctx.moveTo(-4, 2);
          ctx.lineTo(0, 6);
          ctx.lineTo(4, 2);
        }
      }
      stroke(impact[result], 1.8);
    }
    ctx.restore();
  }
}

/** Keep the middle of the view unshaded even on a lethal hit. A soft wash follows
 * only the most recent bearing. The corners hold their colour until health recovers. */
export function damageFilm() {
  const critical = clamp(1 - run.p.hp / (fullHealth(run) * 0.35));
  const amount = run.hurt;
  if (!amount && !critical) return;
  const { w, h } = edge;
  ctx.save();
  ctx.scale(w, h);
  const shade = ctx.createRadialGradient(0.5, 0.5, 0.31, 0.5, 0.5, 0.71);
  shade.addColorStop(0, '#48021100');
  shade.addColorStop(0.58, '#6f03174b');
  shade.addColorStop(1, '#9f081ef4');
  ctx.globalAlpha = min(0.9, 0.8 * critical + amount * (prefs.damageFlash ?? 1) * (prefs.steady ? 0.28 : 0.63));
  rect(0, 0, 1, 1, shade);
  const latest = run.incoming?.at(-1);
  const yaw = latest ? latest.bearing - run.p.yaw : run.from;
  if (amount && typeof yaw === 'number') {
    const x = sin(yaw),
      y = -cos(yaw);
    const falloff = ctx.createLinearGradient(0.5 + 0.31 * x, 0.5 + 0.31 * y, 0.5 + 0.51 * x, 0.5 + 0.51 * y);
    falloff.addColorStop(0, '#cc1c1200');
    falloff.addColorStop(0.8, '#ec261b60');
    falloff.addColorStop(1, '#ff5434c4');
    ctx.globalAlpha = (prefs.damageFlash ?? 1) * (prefs.steady ? 0.35 : 0.8) * amount * amount;
    rect(0, 0, 1, 1, falloff);
  }
  ctx.restore();
}

function stroke(color: string, line: number) {
  ctx.strokeStyle = ink;
  ctx.lineWidth = line + 2.4;
  ctx.stroke();
  ctx.lineWidth = line;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function arc(radius: number, extent: number, color: string, weight: number) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, -pi / 2 - extent, -pi / 2 + extent);
  stroke(color, weight);
}

function blocked(e: Host) {
  const { p, cover } = run;
  if (
    run.walls?.length &&
    wallInView(run.walls, [e.x, (e.lift ?? 0) + 0.28, e.z], [p.x, (p.motion?.height ?? 0) + 0.28, p.z])
  )
    return true;
  for (const f of [0.25, 0.5, 0.75]) {
    const x = p.x + (e.x - p.x) * f,
      z = p.z + (e.z - p.z) * f;
    if (
      cover.some(
        (part) =>
          part.hp > 0 && abs(part.x - x) <= (part.side ? 0.34 : 0.48) && abs(part.z - z) <= (part.side ? 0.48 : 0.34),
      )
    )
      return true;
  }
  return false;
}

/** Live blows use an open amber arc that fills towards impact. Actual impacts are
 * solid red with a white inside edge. Preserve ADS, including an empty sight centre. */
export function feedback() {
  const { loss, marks } = injuries(run);
  if (loss > 0 && run.p.hp > 0) {
    ctx.save();
    ctx.translate(168 + edge.l, 85 + edge.t);
    ctx.globalAlpha = clamp(run.hurt * 3);
    rect(0, -11, 55, 17, '#240c14ef');
    rect(0, -11, 2, 17, hot);
    text('−' + loss, 6, 1, 12, '#ffd7be', 'left', 'Space');
    text('HP', 50, 1, 8, '#ffa084', 'right');
    ctx.restore();
  }
  ctx.save();
  ctx.translate(384 + edge.x, 216 + edge.y);
  // A pair of open brackets closes as the rifle settles. A three-round burst
  // fills the gap. Keep each threat outside both the sights and the red hit arc.
  for (const { yaw, progress, firing, remaining } of rifleLanes(run)) {
    ctx.save();
    ctx.rotate(yaw);
    const gap = prefs.steady ? 4 : 9 - 6 * progress;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(12 * side, -65);
      ctx.lineTo(gap * side, -65);
      ctx.lineTo(gap * side, -71);
    }
    stroke(firing ? '#ff8b55' : gold, 2);
    if (firing) {
      // Count down in place, the last three rounds of a longer burst. A short magazine can end it early.
      rect(-8, -63, 16, 6, ink);
      for (let i = 0; i < 3; ++i) rect(i * 5 - 6, -62, 2, 4, i < remaining ? white : '#98573f');
    } else {
      rect(-11, -62, 22, 2, ink);
      rect(-11 * progress, -62, 22 * progress, 2, gold);
    }
    ctx.restore();
  }
  if (!stageOf(run.step).strafe) {
    const { x, z, motion } = run.p;
    const feet = motion?.height ?? 0;
    // As the rules land a jump: on a storey, a bridge, the ground before any crater, or the wreck's own deck.
    const floor = deckAt(field, x, z, feet) ?? field?.height(x, z, feet) ?? standing(run.ramps, x, z);
    for (const { yaw, progress } of swipes(run.p, run.host, blocked, floor)) {
      ctx.save();
      ctx.rotate(yaw);
      const radius = 58;
      const color = progress > 0.75 ? '#ff8b55' : gold;
      arc(radius, 0.235, '#674633', 2.5);
      arc(radius, 0.025 + progress * 0.21, color, 2.5);
      ctx.beginPath();
      ctx.moveTo(-5, -61);
      ctx.lineTo(0, -66);
      ctx.lineTo(5, -61);
      stroke(color, 2);
      ctx.restore();
    }
  }
  for (const { yaw, power } of marks) {
    ctx.save();
    ctx.rotate(yaw);
    ctx.globalAlpha = clamp(power * 1.88);
    const r = 42 + (prefs.steady ? 0 : 4 * ease(1 - power));
    arc(r, 0.325, '#ff4025', 5);
    arc(r - 2, 0.2, '#ffb78f', 1.3);
    ctx.fillStyle = dim;
    ctx.beginPath();
    ctx.moveTo(0, -r - 10);
    ctx.lineTo(6, -r - 2);
    ctx.lineTo(-6, -r - 2);
    ctx.fill();
    ctx.fillStyle = hot;
    ctx.beginPath();
    ctx.moveTo(0, -r - 8);
    ctx.lineTo(4, -r - 2);
    ctx.lineTo(-4, -r - 2);
    ctx.fill();
    ctx.restore();
  }
  if (run.hit > 0 && prefs.hitMarkers !== false) confirmation();
  ctx.restore();
}

function confirmation() {
  const kind = confirmed(run);
  if (!kind) return;
  const kill = kind === 'kill',
    crack = kind === 'break',
    weak = kind === 'weak';
  const d = (run.aim > 0.5 ? 8 : 7) + (prefs.steady ? 0 : 4 * ease(1 - run.hit));
  ctx.globalAlpha = clamp(run.hit * 2.4);
  if (kind === 'guard') {
    // A shield never shares a hit cross with a successful strike.
    ctx.beginPath();
    ctx.moveTo(-6, -18);
    ctx.lineTo(0, -20);
    ctx.lineTo(6, -18);
    ctx.lineTo(5, -12);
    ctx.lineTo(0, -9);
    ctx.lineTo(-5, -12);
    ctx.closePath();
    stroke(gold, 1.7);
    return;
  }
  ctx.beginPath();
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const length = kill || crack ? 7 : 4;
      ctx.moveTo(i * d, j * d);
      ctx.lineTo(i * (d + length), j * (d + length));
      if (kill) ctx.lineTo(i * (d + length + 4), j * (d + length));
      if (weak || crack) {
        ctx.moveTo(i * (d + 1), j * (d + 5));
        ctx.lineTo(i * (d + 4), j * (d + 8));
      }
    }
  stroke(impact[kind], kill || crack ? 2.4 : 1.6);
}
