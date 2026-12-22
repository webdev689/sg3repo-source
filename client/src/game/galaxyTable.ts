// The connected Iron Vow uses the same glass plane and camera basis as Conquest WebGPU 2.1.
// All distances stay in ship coordinates, including the ray from the third-person camera.
import type { Camera } from '../mission/keel/keel.ts';
import { basis, project } from '../mission/render/geometry.ts';
import { C, type Signal } from '../mission/arms/painter.ts';
import { drawFieldStrip, fieldCell, gearPlate, stripWidth } from '../mission/scene/gear.ts';
import { locationLabel } from './courtHud.ts';
import { citySymbol } from './courtIcons.ts';
import type { Screen } from '../mission/scene/screen.ts';
import { angle, ease, mix } from '../mission/scene/shared.ts';
import type { InputEvent } from '../platform/input.ts';
import type { View } from '../platform/messages.ts';
import { BRIDGE_Z } from '../platform/vessel.ts';
import type { MissionState } from '../rules/mission.ts';

const glassHeight = 1.03;
const halfWidth = 1.3;
const halfDepth = 0.8125;

const reach = 2;
type Commander = Pick<MissionState['p'], 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'motion'>;

/** Only the long edge facing the passage (+Z) accepts input. Test the commander,
 * never the chase camera. The deck collision already keeps feet outside the plinth. */
export function atTable(actor: Commander, facing: Pick<Commander, 'yaw' | 'pitch'> = actor) {
  const { x, y, z, motion } = actor;
  if (motion && (motion.kind !== 'ground' || motion.low)) return false;
  const depth = z - BRIDGE_Z;
  if (Math.abs(x) > halfWidth || depth < halfDepth || depth > halfDepth + reach) return false;

  // Allow a relaxed 45-degree view of the glass without requiring a reticle hit.
  const { yaw, pitch } = facing;
  const along = depth * Math.cos(yaw) - x * Math.sin(yaw);
  const rise = glassHeight - y;
  return along * Math.cos(pitch) + rise * Math.sin(pitch) >= Math.SQRT1_2 * Math.hypot(x, depth, rise);
}

export function hitsGlass(eye: Camera, screen: Screen, x: number, y: number) {
  const { width: w, height: h } = screen;
  if (x < 0 || x >= w || y < 0 || y >= h || eye.y <= glassHeight) return false;
  const scale = (Math.tan(eye.fov / 2) * Math.max(16 / 9, w / h)) / w;
  const right = (2 * x - w) * scale;
  const up = (h - 2 * y) * scale;
  const vertical = Math.sin(eye.pitch) + up * Math.cos(eye.pitch);
  if (vertical >= 0) return false;
  const depth = (glassHeight - eye.y) / vertical;
  const forward = Math.cos(eye.pitch) - up * Math.sin(eye.pitch);
  const hitX = eye.x + depth * (Math.sin(eye.yaw) * forward + Math.cos(eye.yaw) * right);
  const hitZ = eye.z + depth * (-Math.cos(eye.yaw) * forward + Math.sin(eye.yaw) * right);
  return Math.abs(hitX) <= halfWidth && Math.abs(hitZ - BRIDGE_Z) <= halfDepth;
}

const quarterTurn = Math.PI / 2;
const approach = (eye: Camera) => Math.atan2(-eye.x, eye.z - BRIDGE_Z);
const side = (bearing: number) => Math.round(bearing / quarterTurn);

/** First aim at the table, then rise over the nearest edge. Even from the far
 * side the camera never has to roll the room through half a turn to read the chart. */
export function chartLens(eye: Camera, progress: number): Camera {
  if (progress <= 0) return eye;
  const bearing = approach(eye);
  const edge = side(bearing);
  const t = ease(progress / 0.94);
  const offset = edge * quarterTurn - bearing;
  const turn = offset * ease((progress - 0.17) / 0.53);
  const radius = Math.hypot(eye.x, eye.z - BRIDGE_Z) * (1 - t);
  const x = -radius * Math.sin(bearing + turn);
  const z = BRIDGE_Z + radius * Math.cos(bearing + turn);
  // Leave room for the long edge underneath a lateral or diagonal approach.
  const height = glassHeight + (edge % 2 ? 2.4 : 1.72);
  const lift = (edge % 2 ? 0.52 : 0.19) + 0.48 * Math.abs(offset);
  const y = mix(eye.y, height, ease(progress / 0.79)) + lift * Math.sin(Math.PI * t);
  const aim = ease(progress / 0.37);
  const yaw = eye.yaw + angle(bearing - eye.yaw) * aim;
  const pitch = Math.atan2(glassHeight - y, radius);
  return {
    x,
    y,
    z,
    yaw: yaw + turn,
    pitch: mix(eye.pitch, pitch, aim),
    fov: mix(eye.fov, 1.02, t),
  };
}

/** Match the baked glass first, then open its four corners to the viewport. Keep
 * depth in clip space so the two halves share a single perspective projection.
 * The spare Z component carries the reveal, identical at every corner. */
export function chartPane(eye: Camera, lens: Camera, { width, height }: Screen, progress: number) {
  if (progress <= 0.37) return null;
  const expand = ease((progress - 0.54) / 0.46);
  const bearing = side(approach(eye)) * quarterTurn;
  const right = Math.round(Math.cos(bearing));
  const forward = Math.round(Math.sin(bearing));
  const axes = basis(lens);
  const center = project(lens, axes, 0, glassHeight, BRIDGE_Z, width, height);
  const points = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    const across = i % 2 ? 1 : -1;
    const down = i < 2 ? -1 : 1;
    const x = (right * across - forward * down) * halfWidth;
    const z = BRIDGE_Z + (forward * across + right * down) * halfDepth;
    const corner = project(lens, axes, x, glassHeight, z, width, height);
    if (corner.depth <= 0.04 || center.depth <= 0.04) return null;
    const depth = corner.depth / center.depth;
    points[4 * i] = mix(((2 * corner.x) / width - 1) * depth, across, expand);
    points[4 * i + 1] = mix((1 - (2 * corner.y) / height) * depth, -down, expand);
    points[4 * i + 2] = progress;
    points[4 * i + 3] = mix(depth, 1, expand);
  }
  return points;
}

export function galaxyButton({ width, height, safe: [top, right, bottom, left] }: Screen, view?: View) {
  // Match Sol Court's interaction width. Stack above the two corner strips on a narrow phone.
  const unit = view && view.width > 0 ? Math.max(1, (width * view.ratio) / view.width) : 1;
  const span = width - left - right;
  const w = Math.min(248 * unit, span - 16);
  const h = 48 * unit;
  return {
    x: Math.round((width + left - right - w) / 2),
    y: Math.max(top, height - bottom - (span < 732 * unit ? 124 : 66) * unit),
    w,
    h,
  };
}

export function tablePrompt(
  ctx: OffscreenCanvasRenderingContext2D,
  screen: Screen,
  mode: 'pad' | 'touch' | 'keys',
  label: string,
  signal: Signal,
  view?: View,
) {
  const { x, y, w, h } = galaxyButton(screen, view);
  const scale = h / 48;
  const touch = mode === 'touch';
  const cells = [fieldCell(touch ? '' : mode === 'pad' ? 'A' : 'E', touch ? 'TAP' : 'OPEN', C.ice)];
  const action = stripWidth(cells);
  const panel = Math.round(w / scale) - action - 3;
  ctx.save();
  ctx.translate(x, y + h / 2 - 18 * scale);
  ctx.scale(scale, scale);
  const pen = locationLabel(ctx, signal, panel, label, 'GALACTIC CONQUEST', C.teal);
  gearPlate(pen, 0, 0, 36, 36, C.teal);
  ctx.save();
  ctx.translate(6, 6);
  citySymbol(pen, -1);
  ctx.restore();
  ctx.translate(panel + 3, touch ? 4 : 6);
  drawFieldStrip(pen, { cells, width: action, height: touch ? 29 : 24 });
  ctx.restore();
}

type Press = Extract<InputEvent, { kind: 'pointer' }>;

/** Defer only a press over the glass. A drag still belongs to walking or looking and
 * an unlocked mouse click on the table must never request pointer lock. */
export class GlassTap {
  private held: Press | null = null;
  clear() {
    this.held = null;
  }
  read(input: readonly InputEvent[], view: View, screen: Screen, eye: Camera | null, locked: boolean) {
    const next: InputEvent[] = [];
    const box = galaxyButton(screen, view);
    let open: 'touch' | 'keys' | null = null;
    for (const event of input) {
      if (event.kind === 'blur' || event.kind === 'lock') this.clear();
      if (event.kind === 'pointer' && event.phase === 'down' && event.button === 0 && !this.held) {
        const fixed = locked && event.type === 'mouse';
        const x = fixed ? screen.width / 2 : (event.x * screen.width * view.ratio) / view.width;
        const y = fixed ? screen.height / 2 : (event.y * screen.height * view.ratio) / view.height;
        const prompt = !fixed && x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
        if (prompt || (eye && hitsGlass(eye, screen, x, y))) {
          this.held = event;
          continue;
        }
      }
      const press = this.held;
      if (
        press &&
        ((event.kind === 'pointer' && event.id === press.id) || (event.kind === 'move' && press.type === 'mouse'))
      ) {
        const moved = Math.hypot(event.x - press.x, event.y - press.y) > 8;
        if (event.kind === 'pointer' && (event.phase === 'lost' || event.phase === 'cancel')) {
          this.clear();
          continue;
        }
        if (moved || (locked && event.kind === 'move' && Math.hypot(event.dx, event.dy) > 3)) {
          this.clear();
          next.push(press);
        } else {
          if (event.kind === 'pointer' && event.phase === 'up') {
            if (event.button === 0) open = press.type === 'touch' ? 'touch' : 'keys';
            this.clear();
          }
          continue;
        }
      }
      next.push(event);
    }
    return { next, open };
  }
}
