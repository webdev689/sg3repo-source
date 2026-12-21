// The connected Iron Vow uses the same glass plane and camera basis as Conquest WebGPU 2.1.
// All distances stay in ship coordinates, including the ray from the third-person camera.
import type { Camera } from '../mission/keel/keel.ts';
import { gold, ice, ink, white } from '../mission/scene/draw.ts';
import type { Screen } from '../mission/scene/screen.ts';
import { angle, ease, mix } from '../mission/scene/shared.ts';
import type { InputEvent } from '../platform/input.ts';
import type { View } from '../platform/messages.ts';
import { BRIDGE_Z } from '../platform/vessel.ts';

const glassHeight = 1.03;
const halfWidth = 1.3;
const halfDepth = 0.8125;

/** The ship blocks walking through the plinth at radius 1.91. The approach is open on all sides. */
export function atTable(actor: { x: number; z: number }) {
  return Math.hypot(actor.x, actor.z - BRIDGE_Z) <= 3.55;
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

/** Settle vertically over the glass while turning by the shorter arc. This never steers the actor. */
export function chartLens(eye: Camera, progress: number): Camera {
  if (progress <= 0) return eye;
  const t = ease(progress);
  const x = mix(eye.x, 0, t),
    z = mix(eye.z, BRIDGE_Z, t);
  const y = mix(eye.y, 2.12, t) + 0.33 * Math.sin(Math.PI * t);
  const bearing = Math.atan2(-eye.x, eye.z - BRIDGE_Z);
  const yaw = eye.yaw + angle(bearing - eye.yaw) * ease(progress * 2.2);
  const pitch = Math.atan2(glassHeight - y, Math.hypot(x, z - BRIDGE_Z));
  return {
    x,
    y,
    z,
    yaw: yaw + angle(-yaw) * ease((progress - 0.48) / 0.52),
    pitch: mix(eye.pitch, pitch, ease(progress * 2.4)),
    fov: mix(eye.fov, 1.02, t),
  };
}

export function galaxyButton({ width, height, safe: [top, right, bottom, left] }: Screen) {
  const w = 172,
    h = 54;
  return { x: Math.round((width + left - right - w) / 2), y: Math.max(top, height - bottom - 130), w, h };
}

export function tablePrompt(
  ctx: OffscreenCanvasRenderingContext2D,
  screen: Screen,
  mode: 'pad' | 'touch' | 'keys',
  label: string,
) {
  const { x, y, w, h } = galaxyButton(screen);
  ctx.save();
  ctx.translate(x, y + h / 2);
  ctx.fillStyle = '#07131eed';
  ctx.fillRect(0, -19, w, 38);
  ctx.fillStyle = ice;
  ctx.fillRect(0, -19, 2, 38);
  ctx.fillStyle = '#34535b';
  ctx.fillRect(2, 18, w - 2, 1);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (mode === 'touch') {
    ctx.strokeStyle = ice;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(24, 0, 14, 5, -0.43, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.arc(24, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = ice;
    ctx.fillRect(11, -11, 24, 22);
    ctx.fillStyle = ink;
    ctx.font = '16px DM, monospace';
    ctx.fillText(mode === 'keys' ? 'E' : 'A', 23, 1);
  }
  ctx.fillStyle = white;
  ctx.font = '19px Barlow, sans-serif';
  ctx.fillText(label, 102, 1, 120);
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
    const box = galaxyButton(screen);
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
