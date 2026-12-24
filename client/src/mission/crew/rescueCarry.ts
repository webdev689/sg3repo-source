// Two bodies share one depth pass in the original lift and walk. A second plane in
// the atlas maps only the visible texels of the carrier's head and bare arms.
import { artPicture } from '../fetch.ts';
import { basis } from '../render/geometry.ts';
import { facing } from '../field/fronts.ts';
import { bay, pairedAction, releaseWeight, takeWeight, type CarryAction, type Point } from '../recovery.ts';
import type { G, Picture } from '../render/g.ts';
import type { Look, Run } from '../run.ts';
import { clamp, cos, ease, hypot, mix, sin } from '../scene/shared.ts';
import { deckLevel } from '../wreck/incline.ts';
import { load, rig, skins } from './atlas.ts';
import { style, type Ramp } from './look.ts';
import { height, nativeHead, pivot, wardrobe, width } from './native.ts';
import { canvas } from './pen.ts';

const pitch = width * 8;
const unit = 1.85 / 60;
const prone = 136;
const idle = 128;
const stride = 32;
const plane = 18 * height * pitch;

export const pickupFrame = (age: number, lower: boolean) =>
  lower ? 31 - Math.floor(31 * clamp((age - 0.28) / 1.54)) : Math.floor(31 * clamp((age - 0.06) / 1.68));
export const loadedStep = (bob: number) => Math.floor(bob / (2.35 * 3 * unit)) % 12;

// The casualty lying alone, drawn close enough for the pilot's own eyes: the cradle's first two resting cells.
const floor = { width: 96, height: 71 };
const bodies: OffscreenCanvas[] = [];
async function loadBody() {
  const page = await artPicture('mission/crew/cradle');
  if (page.width !== 2304 || page.height !== 1440) throw Error('Incomplete cradle sprites');
  for (const [i, cell] of [0, 45].entries()) {
    const sheet = canvas(3 * floor.width, 3 * floor.height);
    sheet.getContext('2d')!.drawImage(page, 288 * (cell % 8), 240 * Math.floor(cell / 8), 288, 213, 0, 0, 288, 213);
    bodies[i] = sheet;
  }
  page.close();
}

type Carrier = Pick<Run['p'], 'x' | 'z' | 'yaw' | 'vx' | 'vz' | 'bob'>;
type State = Pick<Run, 'rescue' | 'step' | 't'> & { p: Carrier };
type Pose = Point & { cell: number; grounded: number };

// A held breath near the start, a small release, then a longer pause.
// Only the ribcage moves. His wrist, head and heels never leave the deck.
export function pronePose({ x, z }: Point, t = 0): Pose {
  const beat = t % 5.6;
  const breath = (beat > 0.24 && beat < 1.06) || (beat > 1.36 && beat < 1.65) || (beat > 3.55 && beat < 4.13);
  return { x, z, cell: prone + Number(breath), grounded: 1 };
}

function pickup(cell: number) {
  // Fingers arrive at 11. Take his weight on 13, then take the last pressure off the deck.
  return { cell, grounded: 1 - ease((cell - 13) / 6) };
}

export function rescuePose({ step, p, t, rescue }: State, yaw: number, paired = true): Pose | undefined {
  if (step === 'wake' || step === 'eyes' || step === 'radio') return pronePose(bay.fallen, t);
  if (step !== 'search' || !rescue) return;
  const { phase, age } = rescue;
  if (pairedAction(phase)) return carryPose({ phase, age }, p, phase === 'lift' ? bay.fallen : bay.safe, yaw, paired);
  if (phase === 'find') return pronePose(bay.fallen, t);
  return pronePose(bay.safe, phase === 'blast' && age < 2 ? t : 0);
}

// Anchor the paired rig at the casualty on pickup and the selected landing point
// on set-down. During the walk only the carrier's position and stride matter.
export function carryPose(
  { phase, age }: CarryAction,
  p: Carrier,
  anchor: Point,
  yaw: number,
  paired = true,
): Pose | undefined {
  if (!paired) {
    if ((phase === 'lift' && age < takeWeight) || (phase === 'lower' && age >= releaseWeight)) return pronePose(anchor);
    return;
  }
  if (phase === 'lift') {
    // Briefly hold the load against the chest, then turn as the camera rises.
    const { x, z } = anchor;
    if (age < 1.83) return { x, z, ...pickup(pickupFrame(age, false)) };
    return { x, z, cell: idle + Math.round(4 * ease((age - 1.83) / 0.27)), grounded: 0 };
  }
  if (phase === 'carry') {
    const moving = hypot(p.vx, p.vz) > 0.09;
    const dir = moving ? facing(p.vx, p.vz, yaw) : facing(sin(p.yaw), -cos(p.yaw), yaw);
    // The room advances bob 2.35 radians per metre. A complete loaded
    // stride is 36 native pixels with foot contacts on frames zero and six.
    const frame = loadedStep(p.bob);
    return { x: p.x, z: p.z, cell: (moving ? stride + 8 * frame : idle) + dir, grounded: 0 };
  }
  if (age < 0.28) {
    const arrive = ease(age / 0.28);
    const x = mix(p.x, anchor.x, arrive),
      z = mix(p.z, anchor.z, arrive);
    const dir = facing(anchor.x - p.x, anchor.z - p.z, yaw);
    const turn = Math.round((dir > 4 ? dir - 8 : dir) * (1 - arrive));
    return { x, z, cell: idle + ((turn + 8) % 8), grounded: 0 };
  }
  return { x: anchor.x, z: anchor.z, ...pickup(pickupFrame(age, true)) };
}

function skinRamp(tones: Ramp) {
  return tones.map((tone) => {
    const rgb = parseInt(tone.slice(1), 16);
    return (0xff000000 | ((rgb & 255) << 16) | (rgb & 65280) | (rgb >> 16)) >>> 0;
  });
}

/** Copy exactly one 96×80 cell. The passenger is already shaded by the shared rig.
 * A bare temple or a short haircut reveals the underlying kit instead of an empty hole. */
export function rescueCell(sheet: Uint32Array, cell: number, dst: Uint32Array, head: Uint32Array, skin: Ramp) {
  const start = Math.floor(cell / 8) * height * pitch + (cell % 8) * width;
  const tones = skinRamp(skin);
  for (let y = 0; y < height; ++y) {
    const row = start + y * pitch;
    for (let x = 0; x < width; ++x) {
      const pixel = sheet[row + x]!;
      const mask = cell < prone ? sheet[row + x + plane]! : 0;
      const replacement = !mask
        ? 0
        : mask & 0xff0000
          ? head[(mask & 255) + width * ((mask >> 8) & 255)]
          : tones[mask & 255];
      dst[y * width + x] = replacement || pixel;
    }
  }
}

function contactShadow() {
  const canvas = new OffscreenCanvas(64, 24);
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#0c1017';
  for (let y = 0; y < 24; ++y)
    for (let x = 0; x < 64; ++x) {
      const r = ((x - 31.5) / 32) ** 2 + ((y - 11.5) / 12) ** 2;
      if (r < 1 && ((x * 47 + y * 31 + x * y * 5) % 17) / 17 >= r * 0.94) pen.fillRect(x, y, 1, 1);
    }
  return canvas;
}

function actor(sheet: Uint32Array) {
  const picture = new OffscreenCanvas(width, height);
  const ctx = picture.getContext('2d')!;
  const pixels = ctx.createImageData(width, height);
  const dst = new Uint32Array(pixels.data.buffer);
  const shade = contactShadow();
  let last = -1,
    dressed = '';
  let heads: Uint32Array[] = [];
  return (g: G, pose: Pose, look: Look, base: number, groundOffset: number) => {
    const { x, z, cell, grounded } = pose;
    const ground = base + 0.012 + groundOffset;
    if (cell >= prone) {
      drawShadow(g, shade, x, ground, z, 1);
      // The close sprite lies back with the lens. The sole stays on the deck.
      const { R, U } = basis(g.cam);
      const corner = (side: number, up: number) => {
        const across = (side * floor.width * unit) / 2;
        const rise = up * floor.height * unit;
        return [x + R[0] * across + U[0] * rise, ground + U[1] * rise, z + R[2] * across + U[2] * rise] as const;
      };
      g.tile(bodies[Number(cell !== prone)]!, corner(-1, 1), corner(1, 1), corner(1, 0), corner(-1, 0));
      return;
    }
    const kit = wardrobe(style(look));
    const key = JSON.stringify(kit);
    if (key !== dressed) {
      heads = Array.from({ length: 8 }, (_, d) => nativeHead(rig, kit, d));
      dressed = key;
      last = -1;
    }
    if (cell !== last) {
      rescueCell(sheet, cell, dst, heads[cell < stride ? 0 : cell % 8]!, skins[kit.tone]!);
      ctx.putImageData(pixels, 0, 0);
      g.dirty(picture);
      last = cell;
    }
    if (cell >= stride && cell < prone) g.contact(x, ground, z, 21 * unit, 0.29, 1, [picture, ...pivot]);
    else g.contact(x, ground, z, mix(0.53, 1.14, grounded), mix(0.29, 0.43, grounded), 0.68);
    // The passenger in a front-facing paired cell lies two pixels below the boot pivot.
    // Compensate until the lift begins so the free and paired poses agree on contact.
    const y = base + (pivot[1] - height + 1 + (cell < stride ? 2 * grounded : 0)) * unit;
    // Draw the paired alpha once. As Hale rises the passenger travels
    // with the arms instead of leaving a second body on the deck.
    g.cast(picture, x, y, z, unit * width, unit * height);
    g.sprite(picture, x, y, z, unit * width, unit * height, ground + 0.004);
  };
}

function drawShadow(g: G, stamp: Picture, x: number, y: number, z: number, grounded: number) {
  const w = mix(0.49, 1.01, grounded),
    d = mix(0.25, 0.37, grounded);
  const a = cos(g.cam.yaw),
    b = sin(g.cam.yaw);
  const corner = (side: number, depth: number) => [x + side * a - depth * b, y, z + side * b + depth * a] as const;
  g.tile(stamp, corner(-w, -d), corner(w, -d), corner(w, d), corner(-w, d));
}

let paint: ReturnType<typeof actor> | undefined;

export async function loadRescueCarry(): Promise<void> {
  const [image] = await Promise.all([artPicture('mission/crew/carry'), load(), loadBody()]);
  try {
    if (image.width !== pitch || image.height !== 35 * height) throw Error('Incomplete rescue atlas');
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    paint = actor(new Uint32Array(ctx.getImageData(0, 0, image.width, image.height).data.buffer));
  } finally {
    image.close();
  }
}

export function drawRescueCarry(g: G, run: Run, look: Look, paired = true) {
  const pose = rescuePose(run, g.cam.yaw, paired);
  if (!pose) return;
  // Keep the soles and contact shadow on the raised light strips even after the cross switches off.
  const strip = 0.033 * ease((1.35 - hypot(pose.x - bay.safe.x, pose.z - bay.safe.z)) / 0.6);
  paint?.(g, pose, look, deckLevel(run.ramps, pose.x, pose.z), strip);
}
