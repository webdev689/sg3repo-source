// The player's input as the page hears it: keys, mouse buttons and moves, the wheel, the pointer's lock and the pad,
// gathered into one stream of plain events and sent to the game's thread once a page frame. Only the page can keep
// the browser from an event's own work (a scroll, a menu, Back), so it decides here, as the event happens.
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

/** Whether a key pressed with focus on `target` is a panel control's own: an arrow on a slider or a list, the space
 *  on a box or a button, Tab between them. Such a key goes to the control, neither kept from the browser nor heard by
 *  the game; its keyup is still heard, so a key held as the focus moved is let go. */
export const controlsKey = (target: EventTarget | null): boolean =>
  typeof (target as Partial<Element> | null)?.closest === 'function' &&
  (target as Element).closest('input, select, textarea, button, summary') !== null;

/** A wheel's turn in CSS pixels, whatever unit the browser counted it in: pixels, lines or pages. */
export function wheelPixels(delta: number, mode: number, pageHeight: number): number {
  if (mode === 1) return delta * LINE_PX;
  if (mode === 2) return delta * (pageHeight > 0 ? pageHeight : PAGE_PX);
  return delta;
}

/** A pad as the Gamepad API gives it. */
export type PadSource = Pick<Gamepad, 'index' | 'mapping' | 'timestamp' | 'buttons' | 'axes'>;

/** The pad read once a page frame: the first in the standard layout, or the first of any; read afresh only when the
 *  browser says it changed. */
export class PadReader {
  private last: { readonly index: number; readonly timestamp: number } | null = null;

  /** The pad as it is now, if it changed since the last read: null as the last one goes; undefined if unchanged. */
  read(pads: readonly (PadSource | null)[]): Pad | null | undefined {
    const pad = pads.find((each) => each?.mapping === 'standard') ?? pads.find((each) => each) ?? null;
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
    if (event.type === 'keydown' && controlsKey(event.target)) return gesture(event);
    kept(event);
    queue.add({ kind: 'key', code: event.code, key: event.key, down: event.type === 'keydown', repeat: event.repeat });
  };
  const button = (event: MouseEvent) => {
    kept(event);
    queue.add({ kind: 'button', button: event.button, down: event.type === 'mousedown' });
  };
  addEventListener('keydown', key);
  addEventListener('keyup', key);
  canvas.addEventListener('mousedown', button);
  // Let go anywhere, the button is up: a press begun on the canvas may end off it.
  addEventListener('mouseup', button);
  addEventListener('auxclick', kept);
  canvas.addEventListener('contextmenu', kept);
  canvas.addEventListener('mousemove', (event) =>
    queue.add({ kind: 'move', x: event.offsetX, y: event.offsetY, dx: event.movementX, dy: event.movementY }),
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
