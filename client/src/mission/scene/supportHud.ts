// A single channel strip leaves the crosshair, captions, equipment and touch controls free.
import { fieldMotion } from '../hudMotion.ts';
import { callClock } from '../ordnance/clock.ts';
import { gold, rect, text, white } from './draw.ts';
import { ctx, edge, field, g, near, prefs, run, touchMode } from './frame.ts';
import { soil } from './level.ts';
import { abs, angle, atan2, clamp, sin } from './shared.ts';
import { feedBounds, feedVisible } from './pickups.ts';
import { fieldCalls, supportCue } from './supportCue.ts';
import { stageOf } from '../../platform/introStage.ts';
import { strikeHud, strikesRead, strikeWarnings } from './strikeHud.ts';

const mint = '#79f2d6',
  hazard = '#ff8159';
function marker(x: number, z: number, slot: number, crate: boolean, open: boolean) {
  const kinetic = slot === 3;
  const visible = !crate || (!run.support?.crate?.near && run.aim <= 0.5);
  const alpha = fieldMotion.marker(crate ? 'crate' : 'supportSpot', visible);
  if (!alpha) return;
  const d = near(x, z);
  const tone = kinetic ? hazard : mint;
  const p = g.project(x, (field ? soil(x, z) : 0) + (crate ? 1.58 : 0.36), z);
  const receipts = feedVisible(run.loot?.receipts, run.t);
  const lane = feedBounds(edge, touchMode);
  // The label extends 43 pixels either side of the marker. Keep both the
  // planted beacon and the supply crate readable through a pickup burst.
  const lo = receipts && touchMode ? lane.x + 142 + 52 : 65 + edge.l,
    hi = touchMode ? 472 + edge.r : receipts ? lane.x - 52 : 703 + edge.r;
  const off = p.depth <= 0 || p.x < lo || p.x > hi;
  const left = angle(atan2(x - run.p.x, run.p.z - z) - run.p.yaw) < 0;
  const px = off ? (left ? lo : hi) : p.x;
  const caption = run.note && stageOf(run.step).combat;
  // Three rows of large caption reach 11 pixels farther down.
  const large = run.note && prefs.largeCaptions && (touchMode || caption) ? 11 : 0;
  const top = (touchMode || caption ? 137 + large : open ? 120 : 78) + edge.t;
  const center = abs(px - 384 - edge.x) < 109;
  const py = off ? 176 + edge.t : clamp(p.y - 18, top, center ? 133 + large + edge.y : 255 + edge.b);
  // Leave a clear vertical path for the carrier jets and the descending round.
  const inset = off || crate ? 0 : clamp(px - lo, 0, 76);
  ctx.save();
  if (!kinetic) ctx.globalAlpha *= alpha;
  ctx.translate(px - inset, py);
  rect(-43, -10, 86, 19, '#07131eef');
  rect(-43, -10, 2, 19, tone);
  text(kinetic ? 'STRIKE' : slot === 4 ? 'BOOST' : crate ? 'SUPPLY' : 'DROP', -35, 3, 9.5, tone, 'left', 'Space');
  text(Math.ceil(d) + ' M', 36, 3, 9, white, 'right');
  const bob = prefs.steady ? 0 : 1.5 * sin(5 * run.t);
  if (inset > 54) {
    ctx.beginPath();
    ctx.moveTo(43, 0);
    ctx.lineTo(inset - 21, 0);
    ctx.lineTo(inset - 12, 9 + bob);
    ctx.strokeStyle = '#07131e';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.strokeStyle = tone;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (off) {
    ctx.rotate(left ? Math.PI / 2 : -Math.PI / 2);
    ctx.translate(0, 33);
  }
  ctx.translate(0, 15 + bob);
  if (crate) {
    rect(-6, -3, 12, 6, '#092426');
    rect(-3, -6, 6, 12, '#092426');
    rect(-5, -1.5, 10, 3, mint);
    rect(-1.5, -5, 3, 10, mint);
  }
  if (!crate || off) {
    ctx.translate(0, crate ? 8 : 0);
    ctx.beginPath();
    ctx.moveTo(-5, -2);
    ctx.lineTo(0, 2);
    ctx.lineTo(5, -2);
    ctx.strokeStyle = '#081018';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = tone;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

export function supportHud(open = false, orbitalWrist = 0) {
  const s = run.support;
  const crate = s?.crate;
  const cue = supportCue(run);
  const { target, elapsed, danger, slot, remaining } = cue;
  // Another commander's shell on its way to where the player stands is said before the player's own strike.
  const strike = strikesRead() && !(elapsed !== null && danger);
  // What is marked in the world comes first, so that a strike's warning lies over it.
  if (target && !strike) marker(target.x, target.z, slot, false, open);
  else if (crate) marker(crate.x, crate.z, 2, true, open);
  const warned = strikeWarnings(strike, open);
  if (strike) return strikeHud(open, orbitalWrist, warned);
  const relay = stageOf(run.step).relay && s?.available[3];
  const calls = fieldCalls(run.step) || relay || s?.selected === 4;
  const inFlight = elapsed !== null;
  // The orbital tab carries readiness and the cast key. Reserve this band for active targeting and flight warnings.
  if (!inFlight && (!calls || !s || !slot)) return;
  // Keep the dial clear during the handoff. Blast warnings always take priority.
  if (orbitalWrist > 0.15 && !danger) return;
  const tint = danger ? hazard : slot === 3 ? gold : mint;
  const caption = danger ? (inFlight ? 'GET CLEAR' : 'TOO CLOSE') : cue.name;
  const right = inFlight
    ? (Math.ceil(remaining * 10) / 10).toFixed(1) + ' s'
    : s?.available[slot - 1]
      ? 'READY'
      : 'WAIT';
  const message = () => {
    ctx.save();
    ctx.translate(384 + edge.x, 343 + edge.b);
    rect(-115, 0, 230, 19, danger ? '#39151aef' : '#07121df0');
    rect(-115, 0, 2, 19, tint);
    rect(-111, 2, 48, 14, danger ? '#792923' : '#243840');
    text(cue.detail, -87, 12.5, 8.8, tint, 'center');
    text(caption, -56, 12.7, 10, white, 'left', 'Space');
    text(right, 106, 12.5, 9.5, tint, 'right');
    if (inFlight) rect(-113, 17, 228 * clamp(1 - remaining / callClock.impact), 2, tint);
    ctx.restore();
  };
  if (danger) {
    // Never dim an impact warning or keep one after the soldier is clear.
    fieldMotion.forget('support');
    message();
  } else fieldMotion.draw(ctx, 'support', message, 5);
  if (inFlight && target && danger) {
    // Stay visible if the player has turned away from the planted beacon.
    const yaw = angle(atan2(target.x - run.p.x, run.p.z - target.z) - run.p.yaw);
    ctx.save();
    ctx.translate(384 + edge.x, 216 + edge.y);
    ctx.rotate(yaw);
    ctx.fillStyle = '#33110f';
    ctx.beginPath();
    ctx.moveTo(-9, -72);
    ctx.lineTo(0, -90);
    ctx.lineTo(9, -72);
    ctx.fill();
    ctx.fillStyle = hazard;
    ctx.beginPath();
    ctx.moveTo(-7, -73);
    ctx.lineTo(0, -87);
    ctx.lineTo(7, -73);
    ctx.fill();
    ctx.restore();
  }
}
