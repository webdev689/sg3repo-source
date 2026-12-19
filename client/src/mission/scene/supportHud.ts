// A single channel strip leaves the crosshair, captions, frag rail and touch controls free.
import { gold, ice, rect, text, white } from './draw.ts';
import { ctx, edge, g, near, padMode, prefs, run, touchMode } from './frame.ts';
import { abs, angle, atan2, clamp, sin } from './shared.ts';
import { callClock, fieldCalls, supportCue } from './supportCue.ts';

const mint = '#79f2d6',
  hazard = '#ff8159';
export const castKey = () => (touchMode ? 'CAST' : padMode ? 'D-pad ↑' : 'Q');

function marker(x: number, z: number, kinetic: boolean, crate: boolean) {
  const d = near(x, z);
  if (crate && d < 2.8) return;
  const tone = kinetic ? hazard : mint;
  const p = g.project(x, crate ? 1.58 : 0.36, z);
  const lo = 65 + edge.l,
    hi = (touchMode ? 472 : 703) + edge.r;
  const off = p.depth <= 0 || p.x < lo || p.x > hi;
  const left = angle(atan2(x - run.p.x, run.p.z - z) - run.p.yaw) < 0;
  // Route diamonds occupy y=122 at the left and right. Use a separate line
  // for support markers so that two offscreen signals cannot mask one another.
  const px = off ? (left ? lo : hi) : p.x;
  const top = (touchMode ? 137 : 78) + edge.t;
  const center = abs(px - 384 - edge.x) < 109;
  const py = off ? 176 + edge.t : clamp(p.y - 18, top, center ? 133 + edge.y : 255 + edge.b);
  // Leave a clear vertical path for the carrier jets and the descending round.
  const inset = off || crate ? 0 : clamp(px - lo, 0, 76);
  ctx.save();
  ctx.translate(px - inset, py);
  rect(-43, -10, 86, 19, '#07131eef');
  rect(-43, -10, 2, 19, tone);
  text(kinetic ? 'STRIKE' : crate ? 'SUPPLY' : 'DROP', -35, 3, 9.5, tone, 'left', 'Space');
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

export function supportHud() {
  const s = run.support;
  const field = fieldCalls(run.step);
  const cue = supportCue(run);
  const { target, elapsed, danger, slot, remaining } = cue;
  const { crate, flight } = s ?? {};
  if (target) marker(target.x, target.z, slot === 3, false);
  else if (crate && run.aim <= 0.5) marker(crate.x, crate.z, false, true);
  const inFlight = elapsed !== null;
  if (!inFlight && (!field || !s)) return;
  const armed = slot !== 0;
  const tint = danger ? hazard : slot === 3 ? gold : armed ? mint : ice;
  const caption = danger ? (inFlight ? 'EXIT BLAST AREA' : 'TOO CLOSE') : armed ? cue.name : 'ORBITALS';
  const number = cue.ready
    ? cue.ready + ' READY'
    : Number.isFinite(cue.wait) && cue.wait > 0
      ? Math.ceil(cue.wait) + ' s'
      : 'STANDBY';
  const trigger = s?.available[slot - 1] ? 'THROW' : 'WAIT';
  const right = inFlight ? (Math.ceil(remaining * 10) / 10).toFixed(1) + ' s' : armed ? trigger : number;
  const key = inFlight ? cue.detail : castKey();
  ctx.save();
  ctx.translate(384 + edge.x, 343 + edge.b);
  rect(-115, 0, 230, 19, danger ? '#39151aef' : '#07121df0');
  rect(-115, 0, 2, 19, tint);
  rect(-111, 2, 48, 14, danger ? '#792923' : '#243840');
  text(key, -87, 12.5, 8.8, tint, 'center');
  text(caption, -56, 12.7, 10, white, 'left', 'Space');
  text(right, 106, 12.5, 9.5, tint, 'right');
  if (inFlight) rect(-113, 17, 228 * clamp(1 - remaining / callClock.impact), 2, tint);
  ctx.restore();
  if (flight && danger) {
    // Stay visible if the player has turned away from the planted beacon.
    const yaw = angle(atan2(flight.x - run.p.x, run.p.z - flight.z) - run.p.yaw);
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
