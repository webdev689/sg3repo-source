// Leave the room and the hands visible. The only navigation during the
// rescue is a pin in the room and a bearing beside the current instruction.
import { ctx, edge, g, outsideView, padMode, run, touchMode } from './frame.ts';
import { gold, ice, ink, rect, text, white } from './draw.ts';
import { bay, reviveSeconds } from '../recovery.ts';
import { clamp } from './shared.ts';
import { rescueBearing, rescueMarker, holdKey, lossNotice, type RescuePhase, rescueStop } from './rescueGuide.ts';

const glass = '#041019eb';
const centre = () => 384 + (edge.l + edge.r) / 2;
const use = () => (touchMode ? 'USE' : padMode ? 'A' : 'E');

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

function bearing(x: number, y: number, heading: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(6, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6, 6);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

export function reviveBar(name: string, age: number) {
  const key = holdKey(touchMode, padMode);
  const keyWidth = 16 + key.length * 7;
  const label = (age > 0 ? 'Reviving ' : 'Revive ') + name;
  ctx.save();
  ctx.font = '14px Space, sans-serif';
  const width = Math.max(216, Math.ceil(ctx.measureText(label).width) + keyWidth + 28);
  ctx.restore();
  const x = centre() - width / 2,
    y = 376 + edge.b;
  rect(x, y, width, 35, glass);
  rect(x + 8, y + 5, keyWidth, 20, ice);
  text(key, x + 8 + keyWidth / 2, y + 19, 11.5, ink, 'center');
  text(label, x + keyWidth + 18, y + 20, 14, white, 'left', 'Space');
  rect(x, y + 31, width, 4, '#275059');
  rect(x, y + 31, width * clamp(age / reviveSeconds), 4, ice);
}

function loss(age: number) {
  const x = centre(),
    y = 376 + edge.b;
  ctx.save();
  ctx.globalAlpha = clamp((lossNotice - age) / 0.55);
  rect(x - 79, y, 158, 31, glass);
  text('Hale  ·  No pulse', x, y + 20, 14, white, 'center', 'Space');
  ctx.restore();
}

export function rescueHud(phase: RescuePhase) {
  if (phase === 'loss') return loss(run.rescue!.age);
  if (phase === 'revive') return reviveBar(bay.name, run.rescue!.age);
  const target = rescueStop(phase, run.p);
  if (!target) return;
  if (phase === 'aid' && target.ready) return reviveBar(bay.name, 0);
  const color = phase === 'find' ? gold : ice;
  const { x, z, ready, distance } = target;
  if (!ready) {
    const point = phase === 'carry' ? g.project(x, 0.56, z) : g.project(x - 0.18, 1.07, z);
    const marker = rescueMarker(point, edge, touchMode, phase === 'carry' && !outsideView);
    if (marker) pin(marker.x, marker.y, color);
  }
  const key = ready ? use() : touchMode ? 'LEFT THUMB' : padMode ? 'LEFT STICK' : 'WASD';
  const label = ready ? target.action : target.approach;
  ctx.save();
  ctx.font = '14px Space, sans-serif';
  const keyWidth = Math.max(22, 12 + key.length * 7);
  const width = Math.ceil(ctx.measureText(label).width) + keyWidth + 32 + (ready ? 0 : 77);
  const left = Math.round(centre() - width / 2),
    top = 376 + edge.b;
  rect(left, top, width, 32, glass);
  rect(left, top, 2, 32, color);
  rect(left + 9, top + 6, keyWidth, 20, ready ? color : '#234050');
  text(key, left + 9 + keyWidth / 2, top + 20, 11, ready ? ink : white, 'center');
  text(label, left + keyWidth + 19, top + 21, 14, white, 'left', 'Space');
  if (!ready) {
    const right = left + width;
    rect(right - 76, top + 7, 1, 18, '#45616b');
    bearing(right - 61, top + 16, rescueBearing(run.p, target), color);
    text(distance.toFixed(1) + ' m', right - 10, top + 20, 11.5, color, 'right');
  }
  ctx.restore();
}
