// Incoming hits live outside the sights. Outgoing confirmations expand from the reticle.
import type { Host } from '../run.ts';
import type { Projected } from '../render/g.ts';
import { wallInView } from '../wreck/bulkhead.ts';
import { restrainedBy } from './assaultState.ts';
import { damageLabels } from './damageNumbers.ts';
import { deckAt } from './deckContact.ts';
import { gold, ice, ink, rect, text, white } from './draw.ts';
import { ctx, edge, field, g, padMode, playable, prefs, profile, run, touchMode } from './frame.ts';
import { standing } from './level.ts';
import { abs, clamp, cos, ease, min, pi, sin } from './shared.ts';
import { confirmed, injuries, rifleLanes, swipes } from './signals.ts';
import { cut } from './watchInk.ts';
import { drivenFor, moveStick, stickReach } from './touch.ts';
import { C } from '../arms/painter.ts';
import { woundedFraction } from '../../platform/portrait/portraitMood.ts';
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

/** Never carry a soldier's warnings through a fall, a film or a change of control. */
function inFight() {
  return playable() && run.p.hp > 0 && !run.squad?.fall && stageOf(run.step).combat && !profile.drill;
}

/** The flash slider affects the impact, never the standing warning. A called vehicle
 * has its own hull meter and its riders' health is unchanged by a hit. */
export function damageFilm() {
  if (inFight()) shadeDamage();
}

/** In a live Company only the controls pause. Show hits without restoring sights or combat inputs. */
export function lootDamage() {
  if (!run.company || run.company.names.length < 2 || run.p.hp <= 0) return;
  shadeDamage();
  // The grids cover the sights. Keep the directional edge flash and put health in the clear corner.
  healthReadout(injuries(run).loss, edge.l + 8, edge.t + 4);
}

function shadeDamage() {
  const critical = run.ride ? 0 : clamp(1 - run.p.hp / (fullHealth(run) * woundedFraction));
  const flash = prefs.damageFlash ?? 1;
  const amount = flash === 0 ? 0 : run.hurt;
  if (!amount && !critical) return;
  const { w, h } = edge;
  ctx.save();
  ctx.scale(w, h);
  const shade = ctx.createRadialGradient(0.5, 0.5, 0.31, 0.5, 0.5, 0.71);
  shade.addColorStop(0, '#48021100');
  shade.addColorStop(0.58, '#6f03174b');
  shade.addColorStop(1, '#9f081ef4');
  ctx.globalAlpha = min(0.9, 0.8 * critical + amount * flash * (prefs.steady ? 0.28 : 0.63));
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
    ctx.globalAlpha = flash * (prefs.steady ? 0.35 : 0.8) * amount * amount;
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

// Keep both plates between squad orders and the blast pointer. If the movement
// stick lands there, clear its whole throw, including the row the loss fades out of.
const left = -153,
  width = 59,
  height = 19,
  stride = 22;
function healthTop() {
  const top = 11;
  const stick = touchMode && !drivenFor(run) && moveStick();
  if (!stick) return top;
  const x = stick.x - (384 + edge.x),
    y = stick.y - (216 + edge.y),
    reach = stickReach + 4,
    both = stride + height;
  if (x < left - reach || x > left + width + reach || y < top - reach || y > top + both + reach) return top;
  return y < 0 ? Math.ceil(y + reach) : Math.floor(y - reach - both);
}

function healthReadout(loss: number, x = left, y?: number) {
  const low = !run.ride && !run.pursuit && (run.soldier?.low ?? run.p.hp < fullHealth(run) * woundedFraction);
  if (!low && !loss) return;
  const top = y ?? healthTop();
  if (low) {
    cut(x, top, width, height, 3, ink, C.warn);
    rect(x + 5, top + 8, 9, 3, C.warn);
    rect(x + 8, top + 5, 3, 9, C.warn);
    text('LOW HP', x + 18, top + 13, 10, C.ice, 'left', 'Space');
  }
  if (loss > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(run.hurt * 4);
    const row = low ? top + stride : top;
    cut(x, row, width, height, 3, '#240c14ef', ink);
    rect(x, row + 3, 2, 13, hot);
    text('−' + loss + (run.ride ? '%' : ' HP'), x + 30, row + 13, 11, C.ice, 'center');
    ctx.restore();
  }
}

/** Live blows use an open amber arc that fills towards impact. Actual impacts are
 * solid red with a white inside edge. Preserve ADS, including an empty sight centre. */
export function feedback(sight?: Pick<Projected, 'x' | 'y'> | null) {
  if (!playable() || run.p.hp <= 0 || run.squad?.fall) return;
  ctx.save();
  ctx.translate(384 + edge.x, 216 + edge.y);
  // A pair of open brackets closes as the rifle settles. A three-round burst
  // fills the gap. Keep each threat outside both the sights and the red hit arc.
  const lanes = rifleLanes(run);
  for (const { yaw, progress, firing, remaining } of lanes) {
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
    for (const { yaw, progress } of swipes(run.p, run.host, blocked, floor, run.squad?.me ?? 0)) {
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
  if (inFight()) {
    incoming();
    const local = run.squad?.me ?? 0;
    const caught = restrainedBy(run.host, local);
    if (caught) {
      const action = touchMode ? 'JUMP' : padMode ? 'LB' : 'SPACE';
      cut(-79, 75, 158, 20, 3, ink, hot);
      text(action + '   BREAK FREE', 0, 89, 11, white, 'center', 'Space');
      rect(-76, 93, 152 * clamp(1 - (caught.age - caught.wind) / Math.max(0.001, caught.active)), 2, gold);
    }
  }
  // Only outgoing hits follow the gun. On foot the mark stays centred. An inactive seat passes null.
  if (sight !== null && run.hit > 0 && prefs.hitMarkers !== false) {
    if (sight) ctx.translate(sight.x - (384 + edge.x), sight.y - (216 + edge.y));
    confirmation();
  }
  ctx.restore();
  return lanes.length > 0;
}

function incoming() {
  const { loss, marks } = injuries(run);
  healthReadout(loss);
  // A hit or burst taking 30% of a full bar holds for half a second. Even a
  // graze gets the old arc. Both clear with the room's last injury at 650 ms.
  for (const { yaw, power, loss: taken } of marks) {
    ctx.save();
    ctx.rotate(yaw);
    const strength = clamp(taken / (0.3 * (run.ride ? 100 : fullHealth(run))));
    ctx.globalAlpha = clamp(power / (0.53 - strength * 0.31));
    const r = 45 + (prefs.steady ? 0 : ease(1 - power));
    arc(r, 0.325 + 0.1 * strength, '#ff4025', 5 + 3 * strength);
    arc(r - 2, 0.2 + 0.09 * strength, C.hot, 1.3 + strength);
    ctx.fillStyle = dim;
    ctx.beginPath();
    ctx.moveTo(0, -r - 9);
    ctx.lineTo(6, -r - 2);
    ctx.lineTo(-6, -r - 2);
    ctx.fill();
    ctx.fillStyle = hot;
    ctx.beginPath();
    ctx.moveTo(0, -r - 7);
    ctx.lineTo(4, -r - 2);
    ctx.lineTo(-4, -r - 2);
    ctx.fill();
    ctx.restore();
  }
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
