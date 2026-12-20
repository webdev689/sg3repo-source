// A single projection. Both navigation and beacon controls stay in view while the user
// points at either. The device, light cone and projected edge share the same lift.
import { RAUM_LOCATION } from '../../platform/skyCatalog.ts';
import { opener, projection, unitOrigin, type Wrist } from '../wrist.ts';
import { weaponState } from './weapon.ts';
import { orbitals } from './orbitals.ts';
import { sector } from './guidance.ts';
import { rescueFree, rescueStep } from './rescueGuide.ts';
import { chart } from './chart.ts';
import { fade, ice, rect, text } from './draw.ts';
import { Arms } from './elsewhere.ts';
import { ctx, edge, outside, padMode, prefs, profile, run, touchMode } from './frame.ts';
import { ease } from './shared.ts';
import { drawWrist } from './wristArt.ts';

const light = '#82fff4';
function rim() {
  const { left: l, right: r, top: t, bottom: b } = projection;
  ctx.beginPath();
  ctx.moveTo(l + 15, t);
  ctx.lineTo(r - 15, t);
  ctx.lineTo(r, t + 15);
  ctx.lineTo(r, b - 15);
  ctx.lineTo(r - 15, b);
  ctx.lineTo(429, b);
  ctx.lineTo(419, b + 5);
  ctx.lineTo(349, b + 5);
  ctx.lineTo(339, b);
  ctx.lineTo(l + 15, b);
  ctx.lineTo(l, b - 15);
  ctx.lineTo(l, t + 15);
  ctx.closePath();
}
function emitter(f: number) {
  ctx.save();
  const beam = ctx.createLinearGradient(384, 343, 384, 388);
  beam.addColorStop(0, '#12c9cf0d');
  beam.addColorStop(0.87, '#31ebf248');
  beam.addColorStop(1, '#d6ffff81');
  ctx.fillStyle = beam;
  ctx.globalAlpha *= f;
  ctx.beginPath();
  ctx.moveTo(378, 382);
  ctx.lineTo(84, 343);
  ctx.lineTo(684, 343);
  ctx.lineTo(390, 382);
  ctx.fill();
  for (const off of [-308, -224, -70, -39, 39, 70, 224, 308]) {
    ctx.beginPath();
    ctx.moveTo(384 + off * 0.025, 382);
    ctx.lineTo(384 + off, 344);
    ctx.strokeStyle = '#7afffa48';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
  const glow = ctx.createRadialGradient(384, 380, 1, 384, 380, 58);
  glow.addColorStop(0, '#e2ffffc8');
  glow.addColorStop(0.18, '#57fff579');
  glow.addColorStop(1, '#18efff00');
  rect(326, 322, 116, 116, glow);
  ctx.restore();
}

function panel(w: Wrist) {
  ctx.save();
  const gradient = ctx.createLinearGradient(36, 20, 43, 344);
  gradient.addColorStop(0, '#104751e6');
  gradient.addColorStop(0.22, '#031e2bd6');
  gradient.addColorStop(0.74, '#05212fd8');
  gradient.addColorStop(1, '#0d4956df');
  rim();
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = '#23fff225';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = '#77ebebad';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.clip();
  const mid = projection.divider;
  rect(mid, 35, 1, 295, '#80fff674');
  rect(44, 55, 410, 0.65, '#68fff47f');
  for (let i = 0; i < 12; i++) rect(353 + 5.5 * i, 344, 3, 2, light);
  for (const side of [36, 730]) {
    rect(side, 71, 2, 34, light);
    rect(side, 257, 2, 34, light);
    for (let i = 0; i < 15; i++) rect(side, 122 + 8 * i, 2, 2, '#74fffba0');
  }
  const zone = outside() ? RAUM_LOCATION + ' / OUTSKIRTS' : 'DEEP REACH  /  ' + sector(run.p.z, !!profile.drill);
  text('MAP', 51, 44, 14, light, 'left', 'Space');
  text(zone, 96, 44, 10, '#d8ffff');
  text('TASKS', 479, 44, 13, light, 'left', 'Space');
  rect(676, 28, 0.8, 23, '#70fff86f');
  text(touchMode ? '×' : padMode ? 'B' : 'ESC', 701, 44, touchMode ? 21 : 11, '#d8ffff', 'center', 'Space');
  chart(w);
  if (!rescueStep(run)) orbitals(w);
  for (let y = 24; y < 346; y += 3) rect(36, y, 696, 0.5, '#e2fffc0e');
  if (!prefs.steady) {
    const y = 20 + ((w.clock * 50) % 344);
    const g = ctx.createLinearGradient(0, y - 20, 0, y);
    g.addColorStop(0, '#1dfdf100');
    g.addColorStop(1, '#1dfdf115');
    rect(36, y - 20, 696, 20, g);
    rect(36, y, 696, 0.5, '#51ffed31');
  }
  ctx.restore();
}
export function drawFieldUnit(w?: Wrist) {
  const phase = rescueStep(run);
  if (phase && !rescueFree(phase)) return;
  if (!w) {
    const [x, y] = opener(run.step, edge, !!phase);
    if (!touchMode && run.step === 'boss') return;
    rect(x - 48, y - 10, 96, 20, '#04191ded');
    rect(x - 48, y + 9, 96, 1, '#5ad8d6');
    text(touchMode ? 'WRIST  /  MAP' : padMode ? 'VIEW   WRIST' : 'M   WRIST MAP', x, y + 3, 9.2, ice, 'center');
    return;
  }
  ctx.save();
  const fraction = ease((w.progress - 0.53) / 0.44);
  fade(0.28 * ease(w.progress));
  if (run.gun && w.progress < 0.36) {
    ctx.save();
    ctx.translate(0, ease(w.progress / 0.36) * 255);
    Arms.draw(ctx, { ...weaponState(), hud: false }, edge);
    ctx.restore();
  }
  ctx.translate(...unitOrigin(edge));
  drawWrist(w.progress, w.clock, w.tap, !w.raised);
  if (fraction > 0) {
    emitter(fraction);
    ctx.globalAlpha = fraction;
    ctx.translate(384, 347);
    ctx.scale(0.5 + fraction * 0.5, 0.04 + fraction * 0.96);
    ctx.translate(-384, -347);
    panel(w);
  }
  ctx.restore();
}
