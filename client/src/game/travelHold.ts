// One transmat press belongs to one input on one side of the crossing.
import type { InputEvent, Pad } from '../platform/input.ts';
import { BoardHold } from './boardHold.ts';

type Owner = 'key' | 'pad' | { id: number; type: string; touchLayout: boolean; x: number; y: number };
type Hit = (x: number, y: number) => boolean;

export class TravelHold {
  private readonly hold = new BoardHold();
  private readonly sound: (voice: 'court.hold' | 'holdCut') => void;
  private owner: Owner | null = null;
  private keyCode: string | null = null;
  private waitForY = false;
  private hadPad = false;
  private seconds = 0;
  private allowed = false;
  private inside: Hit = () => false;

  constructor(sound: (voice: 'court.hold' | 'holdCut') => void) {
    this.sound = sound;
  }

  layout(touch: boolean): boolean {
    return this.owner && typeof this.owner === 'object' ? this.owner.touchLayout : touch;
  }

  private cancel(): void {
    if (this.hold.active) this.sound('holdCut');
    this.owner = null;
    this.hold.cancel();
  }

  reset(pad: Pad | null): void {
    this.cancel();
    this.keyCode = null;
    this.allowed = false;
    this.latch(pad);
  }

  private latch(pad: Pad | null): void {
    // A disconnected pad hasn't necessarily released Y.
    if (pad) this.waitForY = !pad.standard || !!pad.pressed[3];
    else if (this.hadPad) this.waitForY = true;
    this.hadPad = !!pad;
  }

  frame(seconds: number, allowed: boolean, inside: Hit): void {
    this.seconds = seconds;
    this.allowed = allowed;
    this.inside = inside;
    // Rotation and safe-area changes can move the button out from under a stationary finger.
    if (!allowed) this.cancel();
    else if (this.owner && typeof this.owner === 'object') this.track(this.owner.x, this.owner.y);
  }

  private begin(source: Owner): void {
    if (!this.allowed || this.hold.active) return;
    this.owner = source;
    this.hold.begin();
    this.sound('court.hold');
    this.seconds = 0; // Never count time before the down event.
  }

  private track(x: number, y: number): void {
    if (!this.owner || typeof this.owner !== 'object') return;
    if (!this.inside(x, y)) this.cancel();
    else {
      this.owner.x = x;
      this.owner.y = y;
    }
  }

  /** Consume only the dedicated key and direct presses on the drawn control. */
  read(event: InputEvent, locked: boolean, touchLayout: boolean): boolean {
    if (event.kind === 'lock' || event.kind === 'blur') {
      this.allowed = false;
      this.cancel();
      if (event.kind === 'blur') this.keyCode = null;
    } else if (event.kind === 'key') {
      const key = event.key.toLowerCase();
      if (key === 'meta' || key === 'control' || key === 'alt') {
        if (this.owner === 'key') this.cancel();
        if (!event.down) this.keyCode = null;
      }
      if (key === 'n' || event.code === 'KeyN' || (event.code && event.code === this.keyCode)) {
        if (!event.down) {
          if (this.owner === 'key') this.cancel();
          this.keyCode = null;
        } else if (!event.repeat && this.keyCode === null) {
          this.keyCode = event.code;
          this.begin('key');
        }
        return true;
      }
    } else if (event.kind === 'pointer') {
      const { id, type, phase, x, y } = event;
      if (this.owner && typeof this.owner === 'object' && this.owner.id === id) {
        if (phase === 'move') this.track(x, y);
        else this.cancel();
        return true;
      }
      if (
        this.allowed &&
        phase === 'down' &&
        event.button === 0 &&
        (!locked || type !== 'mouse') &&
        this.inside(x, y)
      ) {
        this.begin({ id, type, touchLayout, x, y });
        return true;
      }
    } else if (
      event.kind === 'move' &&
      !locked &&
      this.owner &&
      typeof this.owner === 'object' &&
      this.owner.type !== 'touch'
    ) {
      this.track(event.x, event.y);
    }
    return false;
  }

  finish(pad: Pad | null, interrupted: boolean): boolean {
    const down = pad?.standard && pad.pressed[3];
    if (this.owner === 'pad' && !down) this.cancel();
    if (down && !this.waitForY) this.begin('pad');
    this.latch(pad);
    if (interrupted) this.cancel();
    if (!this.hold.advance(this.seconds, this.allowed)) return false;
    this.owner = null;
    return true;
  }

  get progress() {
    return this.hold.progress;
  }

  binding(touch: boolean, pad: boolean) {
    const source = this.owner ?? (touch ? null : pad ? 'pad' : 'key');
    return source === 'key' ? 'N' : source === 'pad' ? 'Y' : '';
  }

  paint(
    ctx: OffscreenCanvasRenderingContext2D,
    box: { x: number; y: number; w: number; h: number },
    size: number,
    touch: boolean,
    pad: boolean,
    destination: 'VESSEL' | 'SOL COURT',
  ): void {
    const { x, y, w, h } = box;
    const binding = this.binding(touch, pad);
    const key = binding ? ' ' + binding : '';
    ctx.fillStyle = '#07131ee8';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#80ded0';
    ctx.fillRect(x, y, 2 * size, h);
    ctx.fillStyle = '#e6f6f0';
    ctx.fillText('HOLD' + key + '  /  ' + destination, x + w / 2, y + h / 2 + 4 * size);
    ctx.fillStyle = '#31505a';
    ctx.fillRect(x, y + h - 3 * size, w, 3 * size);
    ctx.fillStyle = '#8bf6e1';
    ctx.fillRect(x, y + h - 3 * size, w * this.hold.progress, 3 * size);
  }
}
