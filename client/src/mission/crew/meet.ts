// Venn walks off the Keel's command deck in two strides. Sound and subtitles run on film time,
// independently of the walk and talk clocks, including the eight responses to recovered tags.
import type { Camera } from '../render/g.ts';
import { basis, project } from '../render/geometry.ts';
import { rig } from './atlas.ts';
import { actor } from './body.ts';
import { commander } from './look.ts';
import { frameOf, pivot, width, height } from './native.ts';
import type { Pen } from './pen.ts';
import { delivery } from './speech.ts';

const officer = actor();
let held = '';
let sprite: OffscreenCanvas;

export function meet(ctx: Pen, cam: Camera, t: number, mask: number, w: number, h: number, alias: string) {
  const step = rig.timing.walk;
  const stop = (2 * step.frames * step.ms) / 1000;
  const salute = mask === 7 && t >= 8.48;
  const clip = t < stop ? 'walk' : salute ? 'salute' : 'talk';
  const index = frameOf(rig, clip, t - (t < stop ? 0 : salute ? 8.48 : stop));
  const speaking = delivery(t, mask, alias) > 0;
  const key = [clip, index, speaking].join('/');
  if (held !== key) {
    sprite = officer(commander, clip, index, 0, undefined, speaking);
    held = key;
  }
  const metres = 0.031;
  const travel = 2 * step.travelPx! * metres * Math.min(1, t / stop);
  const { x, y, k } = project(cam, basis(cam), 2.43 - travel, 0, -8.62, w, h);
  const scale = k * metres;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#01050a9e';
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 2.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, -pivot[0], -pivot[1], width, height);
  ctx.restore();
}
