// Keep the action in the same place from target acquisition to impact. A timed bar, a shape
// and a verb communicate the lock independently of the floor colour or the weapon sight.
import { fieldKeys } from '../../platform/keyBindings.ts';
import { exposed } from '../ordnance/observer.ts';
import { fieldMotion } from '../hudMotion.ts';
import { handsFull } from '../squad.ts';
import type { Host, Volley } from '../run.ts';
import { braced, carapace, escape, hullAdvice, lockAdvice, STEP_WINDOW } from './bulwark.ts';
import { gold, ice, ink, rect, red, text, white } from './draw.ts';
import { grade } from './level.ts';
import { stripPlate } from './strip.ts';
import { ctx, padMode, prefs, run, touchMode } from './frame.ts';
import { areaDist, clamp, max } from './shared.ts';

const threat = '#ff7259',
  jumpable = '#ffd36f';
const lockTop = 73,
  lockHeight = 24;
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

function advice(v: Volley, mission: boolean, form?: Host['form']) {
  const p = run.p;
  const blocked = run.ride || run.action === 'throw' || run.action === 'frag' || handsFull(run);
  const leap = blocked ? null : touchMode ? 'JUMP' : (padMode ? 'LB' : fieldKeys(prefs).jump.toUpperCase()) + '  JUMP';
  const { hull } = exposed(run);
  // As the rules measure how high somebody is: from the ground before any crater.
  if (hull) return hullAdvice(v, hull, run.t, grade(hull.x, hull.z), form);
  return lockAdvice(v, p, run.t, leap, mission ? grade(p.x, p.z) : undefined, form);
}

function warning(v: Volley, cue: ReturnType<typeof advice>, mission: boolean) {
  const p = run.p;
  const rest = max(0, v.finish - run.t);
  const upward = cue.action === 'RISING' || (v.phase === 3 && cue.action !== 'MOVE');
  const color = cue.safe ? ice : upward ? jumpable : threat;
  // The vault's escape arrows assume its four walls. Only advise a move on a changing battlefield.
  const dir = mission || cue.safe || upward ? null : escape(v, p, rest, run.aim > 0.5);
  const hot = rest <= STEP_WINDOW && !cue.safe;
  const left = -122,
    right = 122;
  const filled = clamp(1 - rest / max(0.001, v.finish - v.start));
  ctx.save();
  if (mission) fieldMotion.forget('incident');
  stripPlate(123, lockTop, lockHeight);
  ctx.translate(0, 11);
  rect(left, -11, 244, 23, ink);
  rect(left, -11, 3, 21, color);
  rect(left + 3, -10, 111, 19, '#101821');
  rect(10, -10, 112, 19, cue.safe ? '#0c3537' : hot ? color : upward ? '#432f17' : '#441d21');
  text(cue.name, left + 10, 3.5, 10.5, white, 'left', 'Space');
  text((Math.ceil(rest * 10 - 1e-9) / 10).toFixed(1) + 's', -12, 3.5, 9.5, color, 'right');
  // The marker and the highlighted prompt share the current launch window.
  text(cue.action, 64, 4, 11.8, hot ? ink : cue.safe ? ice : white, 'center', 'Space');
  glyph(cue.safe, upward, dir, color);
  rect(left, 10, 244, 2.6, '#43454b');
  rect(left, 10, (right - left) * filled, 2.6, color);
  if (v.phase === 3 && !exposed(run).hull) {
    const at = clamp(1 - STEP_WINDOW / max(0.001, v.finish - v.start));
    rect(left + 244 * at - 0.6, 9, 1.2, 5, white);
  }
  ctx.restore();
}

export function activeVolley(e: Host) {
  const v = e.volley;
  if (e.hp <= 0 || e.t < 0 || !v || v.start > run.t || v.finish <= run.t) return null;
  return e.wind || (e.status === 'attack' && !e.dealt) ? v : null;
}

function nearbyVolley(e: Host) {
  if (e.kind !== 'bulwark') return null;
  const v = activeVolley(e);
  return v?.tracks.some(([a, b]) => areaDist(run.p, a, b) <= v.radius + 4) ? v : null;
}

// Captions drawn after the HUD must reserve the dodge row only while it is in use.
export function fieldLockBottom() {
  if (run.dead || run.squad?.fall || !(run.expedition ? !run.expedition.outcome : run.front)) return 0;
  return run.host?.some(nearbyVolley) ? lockTop + lockHeight : 0;
}

/** A volley striking this soldier outranks one nearby aimed at a teammate.
 * Keep the earliest impact in either group, regardless of spawn order. */
export function fieldLock() {
  if (run.dead || run.squad?.fall) return false;
  let next: { volley: Volley; cue: ReturnType<typeof advice> } | undefined;
  for (const e of run.host ?? []) {
    const v = nearbyVolley(e);
    if (!v) continue;
    const cue = advice(v, true, e.form);
    if (!next || (next.cue.safe !== cue.safe ? !cue.safe : v.finish < next.volley.finish)) next = { volley: v, cue };
  }
  if (!next) return false;
  warning(next.volley, next.cue, true);
  return true;
}

// The Vault teaches each part separately. Both views identify the guardian,
// its current vulnerability and the percentage from the same live record.
export function guardianStatus(e: Host) {
  const life = e.hp / e.full;
  const plating = braced(e, run.t);
  return {
    label: (e.form ?? 'bulwark').toUpperCase(),
    reading: Math.ceil(life * 100) + '%',
    position: plating ? 'ARMORED' : ['SHOULDERS', 'SHOULDER', 'SHOULDER', 'CORE'][e.mask & 3]!,
    tone: plating ? ice : e.mask === 3 ? red : gold,
    life,
  };
}

export function objective(e: Host) {
  if (e.hp <= 0 || run.dead) return;
  const volley = activeVolley(e);
  if (volley) {
    warning(volley, advice(volley, false, e.form), false);
    return;
  }
  const armour = braced(e, run.t);
  // A turn reverses screen left and right. Name the remaining target as the wrist does.
  const target = e.mask === 3 ? 'Shoot the core' : e.mask ? 'Break last shoulder' : 'Break both shoulders';
  const msg = armour ? target + '    /    75% less damage' : target;
  ctx.save();
  stripPlate(123, lockTop, 20);
  if (armour) rect(-118, 18, 236 * clamp(1 - (run.t - e.shattered!) / carapace), 1.5, gold);
  text(msg, 0, 13.5, 10.5, armour ? ice : gold, 'center', 'Space');
  ctx.restore();
}
