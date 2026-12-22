// Keep the action in the same place from target acquisition to impact. A timed bar, a shape
// and a verb communicate the lock independently of the floor colour or the weapon sight.
import type { Host, Volley } from '../run.ts';
import { braced, carapace, escape, jumpWindow, lockAdvice } from './bulwark.ts';
import { gold, ice, ink, rect, text, white } from './draw.ts';
import { ctx, padMode, run, touchMode } from './frame.ts';
import { clamp, max } from './shared.ts';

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

function warning(v: Volley) {
  const p = run.p;
  const leap = touchMode ? 'JUMP' : (padMode ? 'LB' : 'SPACE') + '  JUMP';
  const cue = lockAdvice(v, p, run.t, leap);
  const rest = max(0, v.finish - run.t);
  const low = v.phase === 3 && cue.action !== 'MOVE';
  const color = cue.safe ? ice : low ? jumpable : threat;
  const dir = cue.safe || low ? null : escape(v, p, rest, run.aim > 0.5);
  const window = v.phase === 3 ? jumpWindow(p) : 0.45;
  const hot = rest <= window && !cue.safe;
  const action = cue.action === 'READY TO JUMP' ? 'GET READY' : cue.action;
  const left = -122,
    right = 122;
  const filled = clamp(1 - rest / max(0.001, v.finish - v.start));
  ctx.save();
  ctx.translate(384, 60);
  rect(left, -11, 244, 23, ink);
  rect(left, -11, 3, 21, color);
  rect(left + 3, -10, 111, 19, '#101821');
  rect(10, -10, 112, 19, cue.safe ? '#0c3537' : hot ? color : low ? '#432f17' : '#441d21');
  text(cue.name, left + 10, 3.5, 10.5, white, 'left', 'Space');
  text((Math.ceil(rest * 10) / 10).toFixed(1) + 's', -12, 3.5, 9.5, color, 'right');
  // The marker and the highlighted prompt share the current launch window.
  text(action, 64, 4, 11.8, hot ? ink : cue.safe ? ice : white, 'center', 'Space');
  glyph(cue.safe, low, dir, color);
  rect(left, 10, 244, 2.6, '#43454b');
  rect(left, 10, (right - left) * filled, 2.6, color);
  if (v.phase === 3) {
    const at = clamp(1 - window / max(0.001, v.finish - v.start));
    rect(left + 244 * at - 0.6, 9, 1.2, 5, white);
  }
  ctx.restore();
}

export function objective(e: Host) {
  if (e.hp > 0 && e.volley && (e.wind || (e.status === 'attack' && !e.dealt))) {
    warning(e.volley);
    return;
  }
  const armour = braced(e, run.t);
  const msg = armour
    ? 'PLATE BROKEN    /    75% RESIST'
    : ['BREAK BOTH SHOULDERS', 'BREAK RIGHT SHOULDER', 'BREAK LEFT SHOULDER', 'CORE EXPOSED'][e.mask & 3]!;
  ctx.save();
  ctx.translate(384, 58);
  ctx.font = '10.5px Space';
  const width = Math.ceil(ctx.measureText(msg).width / 2) + 15;
  rect(-width, -8, width * 2, 17, '#080e16e6');
  if (armour) rect(-width, 8, width * 2 * clamp(1 - (run.t - e.shattered!) / carapace), 1.5, gold);
  text(msg, 0, 3.5, 10.5, armour ? ice : gold, 'center', 'Space');
  ctx.restore();
}
