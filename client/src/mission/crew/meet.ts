// The cast of a film on the vessel's deck. Two actors use the same native kit with separate surfaces. Their feet stay
// on the deck as the camera changes position.
import type { Camera } from '../render/g.ts';
import { basis, project } from '../render/geometry.ts';
import { rig } from './atlas.ts';
import { actor } from './body.ts';
import { even } from './even.ts';
import type { Config } from './look.ts';
import { frameOf, pivot, width, height, type Clip } from './native.ts';
import { canvas, type Pen } from './pen.ts';
import { silhouette } from './silhouette.ts';

const metres = 0.031;
// Inner edge of the Keel's port ceiling strip beside the chart. This ray
// lands in the open aisle, clear of the table in the foreground.
const lamp = { x: -2.01, y: 4.67, z: -10.494 };

/** Where someone stands on the deck and what they do there. */
export interface Role {
  readonly x: number;
  readonly z: number;
  /** The way they face, radians round from aft, a quarter turn being to starboard; or as the player turned them. */
  readonly faces: number | { readonly turned: number };
  readonly clip: Clip;
  /** Seconds into the clip. */
  readonly t: number;
  readonly speaking?: boolean;
  /** How far they are in the dark, 0 to 1. */
  readonly shade?: number;
}

interface Figure {
  readonly sprite: OffscreenCanvas;
  readonly dark: OffscreenCanvas | undefined;
  readonly shade: OffscreenCanvas;
  /** Where each boot meets the deck, in cell pixels from the pivot, and how much weight it bears, 0 to 1. */
  readonly soles: readonly (readonly [number, number, number])[];
}

function cast() {
  const draw = actor();
  const shade = canvas(width, height).getContext('2d')!;
  let held = '';
  let figure: Figure;
  return (look: Config, { clip, t, speaking = false, shade: hidden = 0 }: Role, direction: number) => {
    const index = frameOf(rig, clip, t);
    const key = JSON.stringify([look, clip, index, direction, speaking, hidden > 0]);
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
      const dark = hidden > 0 ? silhouette(pose) : undefined;
      figure = { sprite: pose, dark, shade: shade.canvas, soles: soles(clip, index, direction) };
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

function place(ctx: Pen, cam: Camera, w: number, h: number, draw: typeof officer, look: Config, role: Role) {
  const { x: u, z: v, faces } = role;
  const lens = basis(cam);
  const deck = (x: number, z: number) => project(cam, lens, x, 0, z, w, h);
  const { x, y, k, depth } = deck(u, v);
  const scale = k * metres;
  // Behind the camera `k` is held at the nearest depth, so only the depth tells.
  if (depth <= 0.04 || x + (width - pivot[0]) * scale <= 0 || x - pivot[0] * scale >= w) return;
  const direction = typeof faces === 'number' ? Math.round(((faces + cam.yaw) * 4) / Math.PI) & 7 : faces.turned;
  const { sprite, dark, shade, soles } = draw(look, role, direction);
  // Fit the cast between the boot pivot and the ray through the top of the 60 px rig. Where that ray meets the deck
  // under half as far off as the boots, or behind the camera, fit it to a lower one that meets it at half.
  const cast = (reach: number) => deck(u + (u - lamp.x) * reach, v + (v - lamp.z) * reach);
  const top = (60 * metres) / (lamp.y - 60 * metres);
  const reach = top / Math.max(1, 2 - (2 * cast(top).depth) / depth);
  const end = cast(reach);
  const rows = (lamp.y * reach) / (1 + reach) / metres;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.save();
  ctx.transform(1, 0, (x - end.x) / (rows * scale), (y - end.y) / (rows * scale), 0, 0);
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
  // Whoever is wholly in the dark shows nothing of themselves through it.
  if (!dark || role.shade! < 1) even(ctx, sprite, -pivot[0], -pivot[1], width, height);
  if (dark) {
    ctx.globalAlpha *= role.shade!;
    even(ctx, dark, -pivot[0], -pivot[1], width, height);
  }
  ctx.restore();
}

/** Draws the commander and the recruit from `cam`, whoever is farther off first. */
export function meet(ctx: Pen, cam: Camera, w: number, h: number, looks: readonly [Config, Config], roles: Roles) {
  const far = ({ x, z }: Role) => Math.hypot(x - cam.x, z - cam.z);
  const cast = [() => place(ctx, cam, w, h, officer, looks[0], roles[0])];
  const recruit = () => place(ctx, cam, w, h, soldier, looks[1], roles[1]);
  if (far(roles[1]) > far(roles[0])) cast.unshift(recruit);
  else cast.push(recruit);
  for (const one of cast) one();
}

/** What the commander does, and what the recruit does. */
export type Roles = readonly [officer: Role, recruit: Role];
