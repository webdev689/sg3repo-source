// A performance on the Keel. Two actors use the same native kit with separate
// surfaces. Their feet stay on the deck as the camera changes position.
import type { Camera } from '../render/g.ts';
import { basis, project } from '../render/geometry.ts';
import { rig } from './atlas.ts';
import { actor } from './body.ts';
import { even } from './even.ts';
import { commander, type Config } from './look.ts';
import { facing, frameOf, pivot, width, height, type Clip } from './native.ts';
import { canvas, type Pen } from './pen.ts';
import { silhouette } from './silhouette.ts';
import { delivery } from './speech.ts';

const metres = 0.031;
const mark = 1.16;
// The crew stands on the round bridge, clear of the chart table. Venn's older walk crosses nearer the passage.
const bridgeZ = -9.82;
const passageZ = -8.62;
// Inner edge of the Keel's port ceiling strip beside the chart. This ray
// lands in the open aisle, clear of the table in the foreground.
const lamp = { x: -2.01, y: 4.67, z: -10.494 };

interface Figure {
  readonly sprite: OffscreenCanvas;
  readonly shade: OffscreenCanvas;
  /** Where each boot meets the deck, in cell pixels from the pivot, and how much weight it bears, 0 to 1. */
  readonly soles: readonly (readonly [number, number, number])[];
}

function cast() {
  const draw = actor();
  const shade = canvas(width, height).getContext('2d')!;
  let held = '';
  let figure: Figure;
  return (look: Config, clip: Clip, t: number, direction: number, speaking = false, hidden = false) => {
    const index = frameOf(rig, clip, t);
    const key = JSON.stringify([look, clip, index, direction, speaking, hidden]);
    if (held !== key) {
      const pose = draw(look, clip, index, direction, undefined, speaking);
      // Tint only the current cell's alpha. The separate mask leaves the uniform intact.
      shade.globalCompositeOperation = 'copy';
      shade.drawImage(pose, 0, 0);
      shade.globalCompositeOperation = 'source-in';
      const falloff = shade.createLinearGradient(0, pivot[1], 0, 12);
      falloff.addColorStop(0, '#01050a69');
      falloff.addColorStop(1, '#01050a29');
      shade.fillStyle = falloff;
      shade.fillRect(0, 0, width, height);
      figure = { sprite: hidden ? silhouette(pose) : pose, shade: shade.canvas, soles: soles(clip, index, direction) };
      held = key;
    }
    return figure;
  };
}

/** Walk soles rise independently. Talk and salute use the planted boot stencil. */
function soles(clip: Clip, index: number, direction: number) {
  const [c, s] = [Math.cos((direction * Math.PI) / 4), Math.sin((direction * Math.PI) / 4)];
  return rig.bones[clip][index]![direction]!.limbs.map(({ foot, side }) => {
    const [x, y, z] = foot?.reduce((a, b) => (a[0][1] >= b[0][1] ? a : b))[0] ?? [side * 7, height, 0];
    return [c * x + s * z, 0.175 * (c * z - s * x), Math.max(0, Math.min(1, (y - 67) / 3.8))] as const;
  });
}

const officer = cast();
const soldier = cast();

function place(ctx: Pen, cam: Camera, w: number, h: number, { sprite, shade, soles }: Figure, u: number, v = bridgeZ) {
  const lens = basis(cam);
  const deck = (x: number, z: number) => project(cam, lens, x, 0, z, w, h);
  const { x, y, k } = deck(u, v);
  const scale = k * metres;
  if (x + (width - pivot[0]) * scale <= 0 || x - pivot[0] * scale >= w) return;
  // Fit the cast between the boot pivot and the ray through the top of the 60 px rig.
  const rise = 60 * metres;
  const reach = rise / (lamp.y - rise);
  const end = deck(u + (u - lamp.x) * reach, v + (v - lamp.z) * reach);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.save();
  ctx.transform(1, 0, (x - end.x) / (60 * scale), (y - end.y) / (60 * scale), 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(shade, -pivot[0], -pivot[1]);
  ctx.restore();
  const contact = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  contact.addColorStop(0, '#01050ab3');
  contact.addColorStop(1, '#01050a00');
  ctx.fillStyle = contact;
  for (const [across, near, weight] of soles) {
    ctx.save();
    ctx.globalAlpha *= weight;
    ctx.translate(across, near);
    ctx.scale(6.5, 2.7);
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  even(ctx, sprite, -pivot[0], -pivot[1], width, height);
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

/** When the commander salutes, seconds into the debrief. */
const salutesAt = 16.9;

/** Legacy files keep Venn's walk from starboard. New crews stay in the marks established
 *  at boarding. Both salute as the commander's last line ends. */
export function meet(ctx: Pen, cam: Camera, t: number, w: number, h: number, alias: string, pair?: Meeting) {
  const step = rig.timing.walk;
  const stop = pair ? 0 : (2 * step.frames * step.ms) / 1000;
  const salute = t >= salutesAt;
  const clip = t < stop ? 'walk' : salute ? 'salute' : 'talk';
  const clock = t - (t < stop ? 0 : salute ? salutesAt : stop);
  const speaking = pair?.speaking ?? delivery(t, alias) > 0;
  const sprite = officer(pair ? pair.officer : commander, clip, clock, pair ? 7 : 0, speaking);
  if (pair) {
    const reply = t - salutesAt - 0.22;
    place(ctx, cam, w, h, soldier(pair.recruit, reply >= 0 ? 'salute' : 'idle', reply, 1), -mark);
  }
  const at = pair ? mark : 2.43 - 2 * step.travelPx! * metres * Math.min(1, t / stop);
  place(ctx, cam, w, h, sprite, at, pair ? bridgeZ : passageZ);
}
