// Leave the room and the hands visible. The only navigation during the
// rescue is a pin in the room and a bearing beside the current instruction.
import { fieldKeys, movementKeys } from '../../platform/keyBindings.ts';
import { uiPaint } from '../../platform/uiMotion.ts';
import { fieldMotion } from '../hudMotion.ts';
import { ctx, edge, g, padMode, prefs, run, touchMode } from './frame.ts';
import { gold, ice } from './draw.ts';
import { drawPrompt } from './prompt.ts';
import { bay, reviveSeconds } from '../recovery.ts';
import { clamp } from './shared.ts';
import { rescueBearing, rescueMarker, holdKey, lossNotice, type RescuePhase, rescueStop } from './rescueGuide.ts';

const centre = () => 384 + (edge.l + edge.r) / 2;
const use = () => (touchMode ? 'Use' : padMode ? 'A' : fieldKeys(prefs).interact);

function pin(x: number, y: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.lineTo(0, 7);
  ctx.lineTo(8, 0);
  ctx.lineTo(8, 5);
  ctx.lineTo(0, 12);
  ctx.lineTo(-8, 5);
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#03121dc2';
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

// The rescue has the foot of the screen to itself, so its prompts are the larger size.
const place = () => ({
  center: centre(),
  left: edge.l + 12,
  right: 756 + edge.r,
  top: 376 + edge.b,
  touch: touchMode,
  size: 14 as const,
});

export function reviveBar(name: string, age: number) {
  drawPrompt(ctx, holdKey(touchMode, padMode, prefs) + '   ' + (age > 0 ? 'Reviving ' : 'Revive ') + name, {
    ...place(),
    progress: age / reviveSeconds,
  });
}

function loss(age: number) {
  ctx.save();
  ctx.globalAlpha = clamp((lossNotice - age) / 0.55);
  drawPrompt(ctx, 'Hale · No pulse', place());
  ctx.restore();
}

export function rescueHud(phase: RescuePhase) {
  if (phase === 'loss') return loss(run.rescue!.age);
  if (phase === 'revive') return reviveBar(bay.name, run.rescue!.age);
  const target = rescueStop(phase, run.p);
  if (!target) return;
  const color = phase === 'find' ? gold : ice;
  const { x, z, ready, distance } = target;
  if (fieldMotion.needsProjection('rescue', !ready)) {
    const point = phase === 'carry' ? g.project(x, 0.56, z) : g.project(x - 0.18, 1.07, z);
    const marker = rescueMarker(point, edge, touchMode);
    if (marker) uiPaint(ctx, fieldMotion.marker('rescue', !ready), () => pin(marker.x, marker.y, color));
  }
  if (phase === 'aid' && ready) return reviveBar(bay.name, 0);
  const key = ready ? use() : touchMode ? 'Drag left' : padMode ? 'Left stick' : movementKeys(prefs);
  drawPrompt(ctx, key + '   ' + (ready ? target.action : target.approach), {
    ...place(),
    tone: color,
    ...(!ready && { quiet: true, reading: distance.toFixed(1) + ' m', heading: rescueBearing(run.p, target) }),
  });
}
