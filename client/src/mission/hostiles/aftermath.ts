// Deaths v2 uses a 256 × 128 full cell at pivot 128,96. The rifle, travelling body, fragments
// and deposits are already in the cell. The same 60 native pixels as the standing Dorset equal 1.85 m.
import type { G, Picture, Point } from '../render/g.ts';
import type { Host } from '../run.ts';
import { bloodCel } from './blood.ts';
import { pose, type Dorset, type Pose } from './aftermathPack.ts';
import { interrupt } from './aftermathFinish.ts';
import { FallSet } from './aftermathSet.ts';

const scale = 1.85 / 60;
interface Cell {
  ink: Picture;
  drift: number;
}
const cache = new Map<string, Cell>();
const falls = new FallSet();
let scratch: ImageData | undefined;
// The 68-strong detachment can never reference more than 68 cells in a draw.
// Recycle only older slots. Discarding the canvas itself would make the GPU
// keep a new texture per exposure for ten seconds, even after cache eviction.
const capacity = 72;

/** Loads the soldiers' falls as the player's blood setting has them. */
export const loadAftermath = (blood: boolean) => falls.load(blood);
/** Follows the setting, each frame a soldier is drawn. */
export const followBlood = (blood: boolean) => falls.follow(blood);

// Project the contact under the travelled boots, knees or torso. A detached
// weapon or a blood trail should never drag the shadow across the landing.
function contact(rgba: Uint32Array) {
  let weight = 0,
    sum = 0;
  for (let i = 80 * 256; i < 101 * 256; i++) {
    const c = rgba[i]!;
    if (!c || (c & 255) > ((c >>> 16) & 255) * 1.3) continue;
    const x = (i % 256) - 128;
    if (Math.abs(x) > 68) continue;
    weight++;
    sum += x;
  }
  return weight ? sum / weight : 0;
}

function cell(g: G, data: Dorset, set: boolean, e: Host, p: Pose, blood: boolean): Cell {
  const key =
    p.elapsed < 0
      ? `${p.index}/${set}`
      : [p.index, p.background, p.elapsed, e.finishZone, e.finishSide, set, blood].join('/');
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  let canvas: OffscreenCanvas;
  if (cache.size === capacity) {
    const oldest = cache.keys().next().value!;
    canvas = cache.get(oldest)!.ink;
    cache.delete(oldest);
    g.dirty(canvas);
  } else canvas = new OffscreenCanvas(256, 128);
  const ctx = canvas.getContext('2d')!;
  const image = (scratch ??= ctx.createImageData(256, 128));
  const rgba = new Uint32Array(image.data.buffer);
  rgba.fill(0);
  if (p.elapsed < 0) data.copy(p.index, rgba);
  else interrupt(data, p, e, rgba, blood);
  ctx.putImageData(image, 0, 0);
  if (blood && p.elapsed >= 0 && p.elapsed < 16) {
    const side = e.finishSide === 1 ? 0 : 1;
    const site =
      e.finishZone === 'head'
        ? 0
        : e.finishZone === 'arm'
          ? 3 + 2 * side
          : e.finishZone === 'leg'
            ? 7 + 2 * side
            : e.finishZone === 'gut'
              ? 2
              : 1;
    const target = data.anchors(p)[site]!;
    const spray = bloodCel('spray', (e.finishZone === 'blast' ? 6 : 4) + side, p.elapsed, 96);
    ctx.drawImage(spray, Math.round(target.x) - 128, Math.round(target.y) - 50);
  }
  const entry = { ink: canvas, drift: p.index >= 3840 && p.elapsed < 0 ? data.anchors(p)[2]!.x - 128 : contact(rgba) };
  cache.set(key, entry);
  return entry;
}

let shade: OffscreenCanvas | undefined;
function shadow(): OffscreenCanvas {
  if (shade) return shade;
  const stamp = new OffscreenCanvas(48, 24);
  const brush = stamp.getContext('2d')!;
  brush.fillStyle = '#0c1017';
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 48; x++) {
      const d = ((x - 23.5) / 24) ** 2 + ((y - 11.5) / 12) ** 2;
      if (d < 1 && ((x * 47 + y * 31 + x * y * 5) % 17) / 17 > d * 0.97) brush.fillRect(x, y, 1, 1);
    }
  return (shade = stamp);
}

/** A single pose sample per frame, independent of client render rate and player position; the shot's spray
 * and any limb it takes off with it where `blood` is shown. */
export function drawAftermath(g: G, e: Host, y: number, dir: number, blood: boolean) {
  if (!falls.shown) throw Error('Dorset reactions are still loading');
  const p = pose(e, dir);
  const floor = y + 0.018;
  const { ink, drift } = cell(g, falls.shown.pack, falls.shown.blood, e, p, blood);
  const cx = e.x + drift * scale * Math.cos(g.cam.yaw);
  const cz = e.z + drift * scale * Math.sin(g.cam.yaw);
  const w = e.fall === 'gib' ? 0.32 : 0.35 + Math.min(1, e.age * 1.45) * 0.32;
  const d = w * 0.68;
  g.tile(shadow(), [cx - w, floor, cz - d], [cx + w, floor, cz - d], [cx + w, floor, cz + d], [cx - w, floor, cz + d]);
  g.sprite(ink, e.x, floor - 32 * scale, e.z, 256 * scale, 128 * scale, floor + 0.004);
}

/** Each drop continues from its world-space release point even if the shooter turns. The
 * simulation retires it at terrain contact and leaves a permanent seep mark there. */
export function drawBleeding(g: G, e: Host, time: number) {
  for (const b of e.drops ?? []) {
    const age = time - b.born;
    if (age < 0) continue;
    const at = (f: number): Point => [b.x + b.vx * f, b.y + b.vy * f - 6.6 * f * f, b.z + b.vz * f];
    const neck = at(Math.max(0, age - 0.021));
    g.rod(at(Math.max(0, age - 0.056)), neck, 0.011, '#73142a', 4);
    g.rod(neck, at(age), 0.021, '#ad2637', 4);
  }
}
