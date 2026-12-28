// The player's input as the page hears it: keys, presses of the mouse, a pen or a finger, moves, the wheel, the
// pointer's lock and the pad, gathered into one stream of plain events and sent to the game's thread once a page
// frame. Only the page can keep the browser from an event's own work (a scroll, a menu, Back), so it decides here,
// as the event happens.
import type { InputEvent, Pad } from '../platform/input.ts';
import type { PointerLock } from './pointerLock.ts';

/** How long after the pointer is locked or let go a move is the browser's own, not the mouse's, milliseconds: the
 *  pointer jumps to or from the canvas's middle, which would turn a view at a stroke. */
const LOCK_GRACE_MS = 300;
/** CSS pixels a wheel's line spans, and its page where the canvas has no height. */
const LINE_PX = 16;
const PAGE_PX = 800;

/** The events since the last send, moves and wheel turns summed between other events: a frame sends one of each in a
 *  row, and nothing is reordered. */
export class InputQueue {
  private events: InputEvent[] = [];
  private lockedAt = Number.NEGATIVE_INFINITY;
  private readonly clock: () => number;
  private stopped = false;

  /** A queue whose time is `clock`, milliseconds. */
  constructor(clock: () => number = () => performance.now()) {
    this.clock = clock;
  }

  add(event: InputEvent): void {
    if (this.stopped) return;
    const last = this.events.at(-1);
    if (event.kind === 'lock') this.lockedAt = this.clock();
    if (event.kind === 'move') {
      const still = this.clock() - this.lockedAt < LOCK_GRACE_MS;
      const moved = still ? { ...event, dx: 0, dy: 0 } : event;
      if (last?.kind === 'move')
        this.events[this.events.length - 1] = { ...moved, dx: last.dx + moved.dx, dy: last.dy + moved.dy };
      else this.events.push(moved);
      return;
    }
    if (event.kind === 'wheel' && last?.kind === 'wheel') {
      this.events[this.events.length - 1] = { kind: 'wheel', dx: last.dx + event.dx, dy: last.dy + event.dy };
      return;
    }
    this.events.push(event);
  }

  /** The events since the last call, oldest first. */
  take(): InputEvent[] {
    const taken = this.events;
    this.events = [];
    return taken;
  }

  /** Lets go of what it holds, and keeps nothing more: no one takes it once the game has stopped. */
  stop(): void {
    [this.stopped, this.events] = [true, []];
  }
}

/** An event as the page's rules read it. */
export interface Heard {
  readonly type: string;
  readonly key?: string;
  readonly button?: number;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly altKey?: boolean;
}

/** Whether the page keeps `event`'s own work from the browser. A key is the game's unless it is the browser's own
 *  (a chord with Ctrl, Meta or Alt, or a function key), so no key scrolls the page or moves the focus. The wheel is
 *  the game's but with Ctrl or Meta held, the browser's zoom (a trackpad's pinch comes so too). The menu is the
 *  game's. A button is the game's while the pointer is locked, and the back and forward side buttons always are, so
 *  neither takes the page back or forward. */
export function keptFromBrowser(event: Heard, locked: boolean): boolean {
  switch (event.type) {
    case 'keydown':
      return !(event.ctrlKey || event.metaKey || event.altKey || /^F\d+$/.test(event.key ?? ''));
    case 'wheel':
      return !(event.ctrlKey || event.metaKey);
    case 'contextmenu':
      return true;
    case 'mousedown':
    case 'mouseup':
    case 'auxclick':
      return locked || event.button === 3 || event.button === 4;
    default:
      return false;
  }
}

/** Whether `key` pressed with focus on `target` is that control's own, as the reference leaves it: any key but Escape
 *  in a field, Enter and the space on a button. Such a key goes to the control, neither kept from the browser nor
 *  heard by the game; its keyup is still heard, so a key held as the focus moved is let go. */
export function controlsKey(target: EventTarget | null, key: string): boolean {
  const element = target as Partial<Element> | null;
  if (typeof element?.matches !== 'function') return false;
  if (element.matches('input, select, textarea')) return key !== 'Escape';
  return element.matches('button') && (key === 'Enter' || key === ' ');
}

/** A wheel's turn in CSS pixels, whatever unit the browser counted it in: pixels, lines or pages. */
export function wheelPixels(delta: number, mode: number, pageHeight: number): number {
  if (mode === 1) return delta * LINE_PX;
  if (mode === 2) return delta * (pageHeight > 0 ? pageHeight : PAGE_PX);
  return delta;
}

/** A pad as the Gamepad API gives it. */
export type PadSource = Pick<Gamepad, 'connected' | 'index' | 'mapping' | 'timestamp' | 'buttons' | 'axes'>;

/** The one of `pads` the player plays with, in the game and in its menus: the first in the standard layout, as a
 *  wheel or a stick may stand before it, or the first of any. */
export function padInUse<Source extends Pick<Gamepad, 'connected' | 'mapping'>>(
  pads: readonly (Source | null)[],
): Source | null {
  const connected = pads.filter((each) => each?.connected);
  return connected.find((each) => each?.mapping === 'standard') ?? connected[0] ?? null;
}

/** The pad read once a page frame: read afresh only when the browser says it changed. */
export class PadReader {
  private last: { readonly index: number; readonly timestamp: number } | null = null;

  /** The pad as it is now, if it changed since the last read: null as the last one goes; undefined if unchanged. */
  read(pads: readonly (PadSource | null)[]): Pad | null | undefined {
    const pad = padInUse(pads);
    if (!pad) {
      const gone = this.last !== null;
      this.last = null;
      return gone ? null : undefined;
    }
    if (this.last?.index === pad.index && this.last.timestamp === pad.timestamp) return undefined;
    this.last = { index: pad.index, timestamp: pad.timestamp };
    return {
      standard: pad.mapping === 'standard',
      buttons: pad.buttons.map((button) => button.value),
      pressed: pad.buttons.map((button) => button.pressed),
      axes: [...pad.axes],
    };
  }
}

/** The pads the browser has now: none where it has no Gamepad API, or its policy refuses the page one. */
export function padsNow(): readonly (Gamepad | null)[] {
  try {
    return typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
  } catch {
    return [];
  }
}

/** Hears the player's input on `canvas` and the page's window into `queue`, keeping from the browser what is the
 *  game's; `gesture` hears each event as it comes, for what a browser lets start only then (sound). */
export function hearInput(
  canvas: HTMLCanvasElement,
  queue: InputQueue,
  lock: PointerLock,
  gesture: (event: Event) => void,
): void {
  const kept = (event: Event & Heard) => {
    gesture(event);
    if (keptFromBrowser(event, lock.held)) event.preventDefault();
  };
  const key = (event: KeyboardEvent) => {
    // A chord is the browser's, and a control's own key the control's: the game hears neither.
    const chord = event.ctrlKey || event.metaKey || event.altKey;
    if (event.type === 'keydown' && (chord || controlsKey(event.target, event.key))) return gesture(event);
    kept(event);
    queue.add({ kind: 'key', code: event.code, key: event.key, down: event.type === 'keydown', repeat: event.repeat });
  };
  /** Where `event` is from the canvas's top left, CSS pixels. */
  const placed = (event: MouseEvent) => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const pointer = (phase: 'down' | 'move' | 'up' | 'cancel' | 'lost', event: PointerEvent) =>
    queue.add({
      kind: 'pointer',
      phase,
      id: event.pointerId,
      type: event.pointerType,
      button: event.button,
      ...placed(event),
    });
  addEventListener('keydown', key);
  addEventListener('keyup', key);
  let mouseId = 1;
  canvas.addEventListener('pointerdown', (event) => {
    gesture(event);
    if (event.pointerType === 'mouse') mouseId = event.pointerId;
    // A finger's moves stay the canvas's until it lifts, and make no mouse events.
    if (event.pointerType === 'touch') {
      event.preventDefault();
      // A locked mouse forbids explicit capture, even for an independent touch pointer.
      // Touch screens already grant implicit capture. The game releases its mouse on this press.
      if (!lock.held && !canvas.hasPointerCapture?.(event.pointerId)) canvas.setPointerCapture(event.pointerId);
    }
    pointer('down', event);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') pointer('move', event);
  });
  canvas.addEventListener('lostpointercapture', (event) => pointer('lost', event));
  // Let go anywhere, the pointer is up: a press begun on the canvas may end off it.
  addEventListener('pointerup', (event) => {
    gesture(event);
    pointer('up', event);
  });
  addEventListener('pointercancel', (event) => pointer('cancel', event));
  // Mouse pointerdown/up cover only the first press and final release in a chord. Native mouse
  // events fill the edges in between, including releasing FIRE with AIM still held off the canvas.
  const chord = (event: MouseEvent) => {
    kept(event);
    const down = event.type === 'mousedown';
    const buttons = event.buttons;
    if (!buttons || (down && !(buttons & (buttons - 1)))) return;
    queue.add({
      kind: 'pointer',
      phase: down ? 'down' : 'up',
      id: mouseId,
      type: 'mouse',
      button: event.button,
      ...placed(event),
    });
  };
  canvas.addEventListener('mousedown', chord);
  addEventListener('mouseup', chord);
  addEventListener('auxclick', kept);
  canvas.addEventListener('contextmenu', kept);
  addEventListener('mousemove', (event) =>
    queue.add({ kind: 'move', ...placed(event), dx: event.movementX, dy: event.movementY }),
  );
  canvas.addEventListener(
    'wheel',
    (event) => {
      kept(event);
      const pixels = (delta: number) => wheelPixels(delta, event.deltaMode, canvas.clientHeight);
      queue.add({ kind: 'wheel', dx: pixels(event.deltaX), dy: pixels(event.deltaY) });
    },
    // A wheel heard passively could not be kept from scrolling the page.
    { passive: false },
  );
  addEventListener('blur', () => queue.add({ kind: 'blur' }));
  document.addEventListener('pointerlockchange', () => queue.add({ kind: 'lock', held: lock.changed() }));
}
