// A performance on the Keel. Two actors use the same native kit with separate
// surfaces. Their feet stay on the deck as the camera changes position.
import type { Camera } from '../render/g.ts';
import { basis, project } from '../render/geometry.ts';
import { rig } from './atlas.ts';
import { actor } from './body.ts';
import { commander, type Config } from './look.ts';
import { facing, frameOf, pivot, width, height, type Clip } from './native.ts';
import type { Pen } from './pen.ts';
import { silhouette } from './silhouette.ts';
import { delivery } from './speech.ts';

const metres = 0.031;
const mark = 1.16;
// The crew stands on the round bridge, clear of the chart table. Venn's older walk crosses nearer the passage.
const bridgeZ = -9.82;
const passageZ = -8.62;

function cast() {
  const draw = actor();
  let held = '';
  let sprite: OffscreenCanvas;
  return (look: Config, clip: Clip, t: number, direction: number, speaking = false, hidden = false) => {
    const index = frameOf(rig, clip, t);
    const key = JSON.stringify([look, clip, index, direction, speaking, hidden]);
    if (held !== key) {
      const pose = draw(look, clip, index, direction, undefined, speaking);
      sprite = hidden ? silhouette(pose) : pose;
      held = key;
    }
    return sprite;
  };
}

const officer = cast();
const soldier = cast();

function place(ctx: Pen, cam: Camera, w: number, h: number, sprite: OffscreenCanvas, at: number, z = bridgeZ) {
  const { x, y, k } = project(cam, basis(cam), at, 0, z, w, h);
  const scale = k * metres;
  if (x + (width - pivot[0]) * scale <= 0 || x - pivot[0] * scale >= w) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // The deck light is broad. Keep a dark contact patch at the boots while
  // letting the plates and seams show through at the edge of the shadow.
  ctx.save();
  ctx.scale(1, 0.19);
  const shade = ctx.createRadialGradient(0, 0, 2, 0, 0, 17);
  shade.addColorStop(0, '#01050acc');
  shade.addColorStop(0.47, '#01050a91');
  shade.addColorStop(1, '#01050a00');
  ctx.fillStyle = shade;
  ctx.fillRect(-17, -17, 34, 34);
  ctx.restore();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, -pivot[0], -pivot[1], width, height);
  ctx.restore();
}

/** One full walk cycle into position, then the recruit salutes. The officer turns to
 *  face the lens and holds that same mark for the entire character editor. */
export function aboard(
  ctx: Pen,
  cam: Camera,
  w: number,
  h: number,
  t: number,
  recruit: Config,
  look: Config,
  preview: boolean,
) {
  if (preview) {
    // Wide displays can still see the port side after the pan. Keep the
    // recruit on their mark in the salute's final (idle) pose through edits.
    place(ctx, cam, w, h, soldier(recruit, 'idle', 0, 1), -mark);
    place(ctx, cam, w, h, officer(look, 'idle', 0, facing), mark);
    return;
  }
  const step = rig.timing.walk;
  const stop = (step.frames * step.ms) / 1000;
  const travel = step.travelPx! * metres * Math.max(0, 1 - t / stop);
  const salute = t - stop - 0.27;
  const pilot =
    t < stop
      ? soldier(recruit, 'walk', t, 2)
      : salute < 0
        ? soldier(recruit, 'idle', 0, 1)
        : soldier(recruit, 'salute', salute, 1);
  place(ctx, cam, w, h, pilot, -mark - travel);
  place(ctx, cam, w, h, officer(look, 'idle', 0, t < 4.92 ? 7 : 0, false, true), mark);
}

export interface Meeting {
  readonly officer: Config;
  readonly recruit: Config;
  readonly speaking: boolean;
}

/** Legacy files keep Venn's walk from starboard. New crews stay in the marks established
 *  at boarding. The tag reader and salute are on the same film clock in both versions. */
export function meet(
  ctx: Pen,
  cam: Camera,
  t: number,
  mask: number,
  w: number,
  h: number,
  alias: string,
  pair?: Meeting,
) {
  const step = rig.timing.walk;
  const stop = pair ? 0 : (2 * step.frames * step.ms) / 1000;
  const salute = mask === 7 && t >= 8.48;
  const clip = t < stop ? 'walk' : salute ? 'salute' : 'talk';
  const clock = t - (t < stop ? 0 : salute ? 8.48 : stop);
  const speaking = pair?.speaking ?? delivery(t, mask, alias) > 0;
  const sprite = officer(pair ? pair.officer : commander, clip, clock, pair ? 7 : 0, speaking);
  if (pair) {
    const reply = salute && t >= 8.7;
    place(ctx, cam, w, h, soldier(pair.recruit, reply ? 'salute' : 'idle', t - 8.7, 1), -mark);
  }
  const at = pair ? mark : 2.43 - 2 * step.travelPx! * metres * Math.min(1, t / stop);
  place(ctx, cam, w, h, sprite, at, pair ? bridgeZ : passageZ);
}
