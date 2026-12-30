// A single channel strip leaves the crosshair, captions, equipment and touch controls free.
import { takesRows } from '../dialogue.ts';
import { fieldMotion } from '../hudMotion.ts';
import { strikes } from '../ordnance/clock.ts';
import { C } from '../arms/painter.ts';
import { callPlate, drawDeployment } from './deploymentHud.ts';
import { orbitalReady } from './quickOrbitals.ts';
import { rect, text, white } from './draw.ts';
import { ctx, edge, field, g, near, prefs, run, touchMode } from './frame.ts';
import { soil } from './level.ts';
import { abs, angle, atan2, clamp, sin } from './shared.ts';
import { feedBounds, feedVisible } from './pickups.ts';
import { fieldCalls, supportCue } from './supportCue.ts';
import { stageOf } from '../../platform/introStage.ts';
import { callSeconds } from './strikeCue.ts';
import { strikeHud, strikesRead, strikeWarnings } from './strikeHud.ts';

const { teal: mint, warn: hazard } = C;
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
  const caption = takesRows(run.note) && stageOf(run.step).combat;
  // Three rows of large caption reach 11 pixels farther down.
  const large = takesRows(run.note) && prefs.largeCaptions && (touchMode || caption) ? 11 : 0;
  const top = (touchMode || caption ? 137 + large : open ? 120 : 78) + edge.t;
  const center = abs(px - 384 - edge.x) < 109;
  const py = off ? 176 + edge.t : clamp(p.y - 18, top, center ? 133 + large + edge.y : 255 + edge.b);
  // Leave a clear vertical path for the carrier jets and the descending round.
  const inset = off || crate ? 0 : clamp(px - lo, 0, 76);
  ctx.save();
  if (!kinetic) ctx.globalAlpha *= alpha;
  ctx.translate(px - inset, py);
  callPlate(-43, -10, 86, 19, tone);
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
  const relay = stageOf(run.step).relay && s?.available[3];
  const calls = fieldCalls(run.step) || relay || s?.selected === 4;
  const inFlight = elapsed !== null;
  // An earlier strike can keep its result above the sights without hiding a newer drop below.
  const delivery = !strikes(slot) && (inFlight || !!(calls && s && slot));
  if (target && delivery) marker(target.x, target.z, slot, false, open);
  else if (crate) marker(crate.x, crate.z, 2, true, open);
  const strike = strikesRead();
  const warned = strikeWarnings(strike && !delivery, open);
  if (strike) strikeHud(open, !delivery && orbitalWrist <= 0.15, warned);
  // Keep the dial clear during the handoff. Blast warnings always take priority.
  if (!delivery || (orbitalWrist > 0.15 && !danger)) return;
  const ready = orbitalReady(run, slot);
  drawDeployment({
    slot,
    state: danger ? (inFlight ? 'GET CLEAR' : 'TOO CLOSE') : cue.detail,
    tone: danger ? hazard : slot === 3 ? C.gold : mint,
    left: inFlight ? callSeconds(remaining) : ready ? 'READY' : 'WAIT',
    full: inFlight ? 1 - remaining / cue.duration : Number(ready),
    urgent: danger,
  });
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
