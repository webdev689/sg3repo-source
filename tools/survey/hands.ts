// The survey's controls over the 3D field: the keys, the drag and the touch stick, turned into a camera's next place.
import type { Camera } from '../../client/src/mission/render/g.ts';
import type { MotionInput, MotionAction } from './movement.ts';

export interface Grip {
  /** A drag, a key or the stick moves the eye. */
  moved(): void;
  /** A press that did not drag, by its place in the picture. */
  tapped(x: number, y: number): void;
  turned(by: { yaw: number; pitch: number }): void;
  key(key: string): void;
}
const steer = 'wasdqe';
const controls: Readonly<Record<string, MotionAction>> = { ' ': 'jump', c: 'slide', f: 'vehicle', r: 'recover' };

/** The soldier's unburdened pace in tick.rs. Looking up or down never tilts the ground plane. */
export function stride(cam: Camera, dt: number, right: number, ahead: number, sprint: boolean): Camera {
  const step = ((sprint && ahead > 0.35 ? 6.25 : 3.95) * dt) / Math.max(1, Math.hypot(right, ahead)),
    [cos, sin] = [Math.cos(cam.yaw), Math.sin(cam.yaw)];
  return {
    ...cam,
    x: cam.x + (right * cos + ahead * sin) * step,
    z: cam.z + (right * sin - ahead * cos) * step,
  };
}

export class Hands {
  private readonly held = new Set<string>();
  private stick = { x: 0, y: 0 };
  private readonly centre: () => void;
  private readonly pending = new Set<MotionAction>();
  private dashing = false;
  private braking = false;

  constructor(canvas: HTMLElement, pad: HTMLElement, knob: HTMLElement, grip: Grip) {
    let drag: { x: number; y: number; id: number; far: boolean; tap: boolean } | undefined;
    canvas.addEventListener('pointerdown', ({ clientX, clientY, pointerId, button }) => {
      if ((button !== 0 && button !== 2) || drag) return;
      canvas.setPointerCapture(pointerId);
      drag = { x: clientX, y: clientY, id: pointerId, far: false, tap: button === 0 };
    });
    canvas.addEventListener('pointermove', ({ clientX, clientY, pointerId }) => {
      if (drag?.id !== pointerId) return;
      const [dx, dy] = [clientX - drag.x, clientY - drag.y];
      if (!drag.far && Math.hypot(dx, dy) < 5) return;
      grip.turned({ yaw: -dx * 0.005, pitch: dy * 0.005 });
      drag = { x: clientX, y: clientY, id: pointerId, far: true, tap: false };
    });
    canvas.addEventListener('pointerup', ({ clientX, clientY, pointerId, button }) => {
      if (drag?.id !== pointerId) return;
      if (button === 0 && drag.tap) grip.tapped(clientX / innerWidth, clientY / innerHeight);
      drag = undefined;
    });
    // While the right button is held for sights, the left button gets a mousedown but no new pointerdown.
    canvas.addEventListener('mousedown', ({ clientX, clientY, button, buttons }) => {
      if (buttons !== 3 || !drag) return;
      drag.tap = false;
      if (button === 0) grip.tapped(clientX / innerWidth, clientY / innerHeight);
    });
    const cancel = ({ pointerId }: PointerEvent) => {
      if (drag?.id === pointerId) drag = undefined;
    };
    canvas.addEventListener('pointercancel', cancel);
    canvas.addEventListener('lostpointercapture', cancel);

    let stickId: number | undefined;
    const push = (x: number, y: number) => {
      // The first movement interrupts a guided view and releases its controls. Apply this
      // input afterwards so the first key press or stationary thumb still moves the eye.
      if (x || y) grip.moved();
      const reach = Math.max(36, Math.hypot(x, y));
      this.stick = { x: x / reach, y: y / reach };
      knob.style.translate = `${this.stick.x * 36}px ${this.stick.y * 36}px`;
    };
    const centre = () => {
      stickId = undefined;
      push(0, 0);
    };
    this.centre = () => {
      drag = undefined;
      centre();
    };
    const slide = (event: PointerEvent) => {
      if (event.type === 'pointerdown') {
        if (stickId !== undefined || event.button !== 0) return;
        pad.setPointerCapture(event.pointerId);
      } else if (stickId !== event.pointerId) return;
      if (!pad.hasPointerCapture(event.pointerId)) return;
      const box = pad.getBoundingClientRect();
      push(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
      stickId = event.pointerId;
    };
    pad.addEventListener('pointerdown', slide);
    pad.addEventListener('pointermove', slide);
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      pad.addEventListener(end, (event) => {
        if (stickId === event.pointerId) centre();
      });

    addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      const key = event.key.toLowerCase();
      if (!event.repeat) {
        grip.key(key);
        const action = controls[key];
        if (action) this.action(action);
      }
      // The last button clicked can still hold focus when the player jumps or brakes.
      if (key === ' ') event.preventDefault();
      if (steer.includes(key)) grip.moved();
      this.held.add(key);
    });
    addEventListener('keyup', ({ key }) => this.held.delete(key.toLowerCase()));
    addEventListener('blur', () => this.release());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.release();
    });
  }

  release() {
    this.pending.clear();
    this.dashing = this.braking = false;
    this.held.clear();
    this.centre();
  }

  action(action: MotionAction) {
    this.pending.add(action);
  }
  sprint(active: boolean) {
    this.dashing = active;
  }
  brake(active: boolean) {
    this.braking = active;
  }
  /** Carry every press across a slow frame, even if the key is up again before the next draw. */
  motion(dt: number): MotionInput {
    const axis = (ahead: string, back: string) => Number(this.held.has(ahead)) - Number(this.held.has(back));
    const input = {
      dt,
      x: axis('d', 'a') + this.stick.x,
      z: axis('w', 's') - this.stick.y,
      sprint: this.dashing || this.held.has('shift'),
      brake: this.braking || this.held.has(' ') || this.pending.has('jump'),
      actions: [...this.pending],
    };
    this.pending.clear();
    return input;
  }
  /** Where the eye goes in `dt` seconds, at a walk or in flight. Shift hurries both. */
  move(cam: Camera, dt: number, walking: boolean): Camera {
    const axis = (ahead: string, back: string) => Number(this.held.has(ahead)) - Number(this.held.has(back));
    const strafe = axis('d', 'a') + this.stick.x,
      forward = axis('w', 's') - this.stick.y,
      hurry = this.held.has('shift');
    if (walking) return stride(cam, dt, strafe, forward, hurry);
    const step = (hurry ? 135 : 48) * dt,
      right = strafe * step,
      ahead = forward * step,
      level = ahead * Math.cos(cam.pitch),
      [cos, sin] = [Math.cos(cam.yaw), Math.sin(cam.yaw)];
    return {
      ...cam,
      x: cam.x + right * cos + level * sin,
      y: cam.y + ahead * Math.sin(cam.pitch) + axis('e', 'q') * step,
      z: cam.z + right * sin - level * cos,
    };
  }
}
