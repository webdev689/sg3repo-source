// Keep the action in the same place from target acquisition to impact. A timed bar, a shape
// and a verb communicate the lock independently of the floor colour or the weapon sight.
import { exposed } from '../ordnance/observer.ts';
import { fieldMotion } from '../hudMotion.ts';
import type { Host, Volley } from '../run.ts';
import { braced, carapace, escape, hullAdvice, lockAdvice, STEP_WINDOW } from './bulwark.ts';
import { gold, ice, ink, rect, text, white } from './draw.ts';
import { grade } from './level.ts';
import { stripPlate } from './strip.ts';
import { ctx, padMode, run, touchMode } from './frame.ts';
import { areaDist, clamp, max } from './shared.ts';

const threat = '#ff7259',
  jumpable = '#ffd36f';
function glyph(safe: boolean, low: boolean, dir: number | null, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  if (safe) {
    ctx.moveTo(-5, 0);
    ctx.lineTo(-1.4, 3.6);
    ctx.lineTo(5, -3.6);
  } else if (low) {
    for (const y of [-5, 0]) {
      ctx.moveTo(-5, y + 4);
      ctx.lineTo(0, y);
      ctx.lineTo(5, y + 4);
    }
  } else if (dir !== null) {
    ctx.rotate(dir);
    ctx.moveTo(0, 6);
    ctx.lineTo(0, -6);
    ctx.moveTo(-5, -1);
    ctx.lineTo(0, -6);
    ctx.lineTo(5, -1);
  } else {
    ctx.moveTo(0, -5);
    ctx.lineTo(0, 1);
    ctx.moveTo(0, 3);
    ctx.lineTo(0, 5);
  }
  ctx.stroke();
  ctx.restore();
}

function warning(v: Volley, mission = false) {
  const p = run.p;
  const { hull } = exposed(run);
  const leap = touchMode ? 'JUMP' : (padMode ? 'LB' : 'SPACE') + '  JUMP';
  // As the rules measure how high somebody is: from the ground before any crater.
  const cue = hull
    ? hullAdvice(v, hull, run.t, grade(hull.x, hull.z))
    : lockAdvice(v, p, run.t, leap, mission ? grade(p.x, p.z) : undefined);
  const rest = max(0, v.finish - run.t);
  const low = v.phase === 3 && cue.action !== 'MOVE';
  const color = cue.safe ? ice : low ? jumpable : threat;
  // The vault's escape arrows assume its four walls. Only advise a move on a changing battlefield.
  const dir = mission || cue.safe || low ? null : escape(v, p, rest, run.aim > 0.5);
  const hot = rest <= STEP_WINDOW && !cue.safe;
  const left = -122,
    right = 122;
  const filled = clamp(1 - rest / max(0.001, v.finish - v.start));
  ctx.save();
  if (mission) {
    fieldMotion.forget('incident');
    stripPlate(123, 73, 24);
    ctx.translate(0, 11);
  } else ctx.translate(384, 60);
  rect(left, -11, 244, 23, ink);
  rect(left, -11, 3, 21, color);
  rect(left + 3, -10, 111, 19, '#101821');
  rect(10, -10, 112, 19, cue.safe ? '#0c3537' : hot ? color : low ? '#432f17' : '#441d21');
  text(cue.name, left + 10, 3.5, 10.5, white, 'left', 'Space');
  text((Math.ceil(rest * 10) / 10).toFixed(1) + 's', -12, 3.5, 9.5, color, 'right');
  // The marker and the highlighted prompt share the current launch window.
  text(cue.action, 64, 4, 11.8, hot ? ink : cue.safe ? ice : white, 'center', 'Space');
  glyph(cue.safe, low, dir, color);
  rect(left, 10, 244, 2.6, '#43454b');
  rect(left, 10, (right - left) * filled, 2.6, color);
  if (v.phase === 3 && !hull) {
    const at = clamp(1 - STEP_WINDOW / max(0.001, v.finish - v.start));
    rect(left + 244 * at - 0.6, 9, 1.2, 5, white);
  }
  ctx.restore();
}

export const activeVolley = (e: Host) =>
  e.hp > 0 && (e.wind || (e.status === 'attack' && !e.dealt)) ? e.volley : null;

/** A live volley takes precedence over the radio. The mission clocks and main objective stay visible. */
export function fieldLock() {
  const boss = run.host?.find((e) => {
    const v = activeVolley(e);
    if (e.kind !== 'bulwark' || !v) return false;
    // A lane aimed across the map at a teammate must not drown out local requests.
    return v.tracks.some(([a, b]) => areaDist(run.p, a, b) <= v.radius + 4);
  });
  if (!boss?.volley) return false;
  warning(boss.volley, true);
  return true;
}

export function objective(e: Host) {
  const volley = activeVolley(e);
  if (volley) return warning(volley);
  const armour = braced(e, run.t);
  const msg = armour
    ? 'Plate broken    /    75% resist'
    : ['Break both shoulders', 'Break right shoulder', 'Break left shoulder', 'Core exposed'][e.mask & 3]!;
  ctx.save();
  ctx.translate(384, 58);
  ctx.font = '10.5px Space';
  const width = Math.ceil(ctx.measureText(msg).width / 2) + 15;
  rect(-width, -8, width * 2, 17, '#080e16e6');
  if (armour) rect(-width, 8, width * 2 * clamp(1 - (run.t - e.shattered!) / carapace), 1.5, gold);
  text(msg, 0, 3.5, 10.5, armour ? ice : gold, 'center', 'Space');
  ctx.restore();
}
