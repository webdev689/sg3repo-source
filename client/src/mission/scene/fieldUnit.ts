// A single map and task list projected from the field watch.
import { fieldKeys } from '../../platform/keyBindings.ts';
import { uiPaint } from '../../platform/uiMotion.ts';
import { RAUM_LOCATION } from '../../platform/skyCatalog.ts';
import { siteNames } from '../operations/expeditionPlan.ts';
import { tier } from '../operations/shiftStrata.ts';
import { missionNames } from '../../platform/warWords.ts';
import { projection, rescueOpener, unitOrigin, type Wrist } from '../wrist.ts';
import { bladeStow, mapStow } from '../arms/orbitalWrist.ts';
import { weaponState } from './weapon.ts';
import { locality } from '../operations/shiftStrata.ts';
import { sector } from './guidance.ts';
import { rescueFree, rescueStep } from './rescueGuide.ts';
import { chart } from './chart.ts';
import { fade, ice, rect, text } from './draw.ts';
import { Arms } from './elsewhere.ts';
import { ctx, edge, field, outside, padMode, prefs, profile, run, touchMode } from './frame.ts';
import { ease } from './shared.ts';
import { drawWrist } from './wristArt.ts';
import { glow, paper, muted, cap, cut } from './watchInk.ts';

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
  const glass = ctx.createLinearGradient(0, 20, 0, 344);
  glass.addColorStop(0, '#102d3aef');
  glass.addColorStop(0.24, '#061522ef');
  glass.addColorStop(0.84, '#071522ed');
  glass.addColorStop(1, '#0b2634ed');
  rim();
  ctx.strokeStyle = '#41e7ed1b';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#63c7c8cd';
  ctx.stroke();
  ctx.clip();
  const mid = projection.divider;
  rect(mid, 21, 1, 322, '#598e9b78');
  for (const side of [36, 730]) {
    rect(side, 54, 2, 23, glow);
    rect(side, 287, 2, 23, glow);
  }
  for (const x of [51, 680]) rect(x, 20, 37, 1.5, glow);
  rect(355, 346, 58, 1, glow);
  const zone = field?.shift
    ? siteNames[field.shift.site]
    : field
      ? missionNames[
          run.expedition ? 'expedition' : run.hold ? 'hold' : run.conquest ? 'conquest' : 'open'
        ].toUpperCase()
      : outside()
        ? RAUM_LOCATION + ' / OUTSKIRTS'
        : 'DEEP REACH / ' + sector(run.p.z, !!profile.drill);
  // Folded map and task list.
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 4; j++) rect(51 + i * 5 + j, 32 + (i % 2 === 0 ? j : 3 - j), 1, 11, i === 1 ? '#49afae' : glow);
  text('MAP', 73, 46, 20, paper, 'left', 'Barlow');
  rect(112, 32, 1, 14, '#78b1bf75');
  text(zone, 122, 43, 10.5, '#afced6');
  if (field?.shift) {
    // The zoom control owns the right edge of this header on every input.
    text(locality(field.shift).toUpperCase(), 245, 43, 10, muted);
    text('FLOOR ' + tier(field.shift, run.p.z), mid - 117, 43, 10.5, glow, 'right');
  }
  for (let j = 0; j < 3; j++) {
    rect(mid + 16, 33 + j * 5, 3, 3, glow);
    rect(mid + 21, 33.5 + j * 5, 9 - j, 2, glow);
  }
  text('TASKS', mid + 38, 46, 20, paper, 'left', 'Barlow');
  if (touchMode) {
    cut(679, 26, 38, 27, 4, '#193847', '#49727e');
    ctx.save();
    ctx.translate(698, 39.5);
    ctx.rotate(Math.PI / 4);
    rect(-7, -1, 14, 2, paper);
    rect(-1, -7, 2, 14, paper);
    ctx.restore();
  } else {
    text('CLOSE', padMode ? 689 : 677, 43, 10, muted, 'right', 'Space');
    cap(padMode ? 'B' : 'ESC', padMode ? 704 : 701, 39, muted);
  }
  rect(mid + 12, 55, 208, 0.75, '#81adb451');
  chart(w);
  ctx.restore();
}
export function rescueMapButton() {
  const [x, y] = rescueOpener(edge);
  rect(x - 48, y - 10, 96, 20, '#04191ded');
  rect(x - 48, y + 9, 96, 1, '#5ad8d6');
  text(
    touchMode ? 'CODEX' : padMode ? 'VIEW   CODEX' : fieldKeys(prefs).codex + '   CODEX',
    x,
    y + 3,
    9.2,
    ice,
    'center',
  );
}

export function drawFieldUnit(w: Wrist) {
  const phase = rescueStep(run);
  if (phase && !rescueFree(phase)) return;
  ctx.save();
  const fraction = ease((w.progress - 0.53) / 0.44);
  fade(0.38 * ease(w.progress));
  // Stay behind the vehicle. The same chart and hit targets sit directly on the HUD.
  if (run.ride) {
    ctx.translate(...unitOrigin(edge));
    uiPaint(ctx, ease(w.progress), () => panel(w));
    ctx.restore();
    return;
  }
  const utility = run.dead ? undefined : run.utility,
    stow = mapStow(w.progress);
  if ((run.gun || run.blade || utility?.held) && stow < 1) {
    ctx.save();
    ctx.translate(0, stow * (run.blade ? bladeStow(edge) : 255));
    Arms.draw(ctx, weaponState(), edge, undefined, undefined, utility);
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
