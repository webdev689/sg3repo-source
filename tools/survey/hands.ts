// The survey's controls over the 3D field: the keys, the drag and the touch stick, turned into a camera's next place.
import type { Camera } from '../../client/src/mission/render/g.ts';

export interface Grip {
  /** A drag, a key or the stick moves the eye. */
  moved(): void;
  /** A press that did not drag, by its place in the picture. */
  tapped(x: number, y: number): void;
  turned(by: { yaw: number; pitch: number }): void;
  key(key: string): void;
}
const steer = 'wasdqe';

export class Hands {
  private readonly held = new Set<string>();
  private stick = { x: 0, y: 0 };

  constructor(canvas: HTMLElement, pad: HTMLElement, knob: HTMLElement, grip: Grip) {
    let drag: { x: number; y: number; id: number; far: boolean } | undefined;
    canvas.addEventListener('pointerdown', ({ clientX, clientY, pointerId }) => {
      canvas.setPointerCapture(pointerId);
      drag = { x: clientX, y: clientY, id: pointerId, far: false };
    });
    canvas.addEventListener('pointermove', ({ clientX, clientY, pointerId }) => {
      if (drag?.id !== pointerId) return;
      const [dx, dy] = [clientX - drag.x, clientY - drag.y];
      if (!drag.far && Math.hypot(dx, dy) < 5) return;
      drag = { x: clientX, y: clientY, id: pointerId, far: true };
      grip.turned({ yaw: -dx * 0.005, pitch: dy * 0.005 });
    });
    canvas.addEventListener('pointerup', ({ clientX, clientY, pointerId }) => {
      if (drag?.id === pointerId && !drag.far) grip.tapped(clientX / innerWidth, clientY / innerHeight);
      drag = undefined;
    });
    canvas.addEventListener('pointercancel', () => (drag = undefined));

    const push = (x: number, y: number) => {
      const reach = Math.max(36, Math.hypot(x, y));
      this.stick = { x: x / reach, y: y / reach };
      knob.style.translate = `${this.stick.x * 36}px ${this.stick.y * 36}px`;
      if (x || y) grip.moved();
    };
    const slide = (event: PointerEvent) => {
      if (event.type === 'pointerdown') pad.setPointerCapture(event.pointerId);
      if (!pad.hasPointerCapture(event.pointerId)) return;
      const box = pad.getBoundingClientRect();
      push(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
    };
    pad.addEventListener('pointerdown', slide);
    pad.addEventListener('pointermove', slide);
    for (const end of ['pointerup', 'pointercancel'] as const) pad.addEventListener(end, () => push(0, 0));

    addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      const key = event.key.toLowerCase();
      if (!event.repeat) grip.key(key);
      this.held.add(key);
      if (steer.includes(key)) grip.moved();
    });
    addEventListener('keyup', ({ key }) => this.held.delete(key.toLowerCase()));
    addEventListener('blur', () => this.release());
  }

  release() {
    this.held.clear();
    this.stick = { x: 0, y: 0 };
  }

  /** The keys and the stick as a soldier's steps, ahead and to the right, and whether to run. */
  steps() {
    const axis = (ahead: string, back: string) => Number(this.held.has(ahead)) - Number(this.held.has(back));
    return { ahead: axis('w', 's') - this.stick.y, right: axis('d', 'a') + this.stick.x, run: this.held.has('shift') };
  }

  /** Where the eye goes in `dt` seconds, at a walk or in flight. Shift hurries both. */
  move(cam: Camera, dt: number, walking: boolean): Camera {
    const [slow, fast] = walking ? [5, 10] : [48, 135],
      step = (this.held.has('shift') ? fast : slow) * dt;
    const by = this.steps(),
      right = by.right * step,
      ahead = by.ahead * step,
      level = ahead * Math.cos(cam.pitch),
      [cos, sin] = [Math.cos(cam.yaw), Math.sin(cam.yaw)];
    return {
      ...cam,
      x: cam.x + right * cos + level * sin,
      y: cam.y + ahead * Math.sin(cam.pitch) + (Number(this.held.has('e')) - Number(this.held.has('q'))) * step,
      z: cam.z + right * sin - level * cos,
    };
  }
}
