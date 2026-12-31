// The pointer's lock as the game asks for it: asked for until it is held, and let go when the game no longer wants it,
// even where the browser grants one asked for before the game changed its mind. A browser says a lock is gone some time
// after the page let it go, and refuses one for a moment after the player's own Escape. Chrome also lets go of a lock
// taken while Escape is down as the key comes up, so the Escape that shuts a screen holds the lock back until then.

/** An element that can take the lock. Some browsers answer the ask with nothing, not a promise. */
export interface Lockable {
  requestPointerLock(options?: PointerLockOptions): Promise<void> | undefined;
}

/** The page's side of the lock: the element holding it, and the way to let it go. */
export interface LockPage {
  readonly pointerLockElement: Element | null;
  exitPointerLock(): void;
}

/** Whether the browser may give the mouse's own moves: until it once says it cannot. */
let raw = true;

/** Asks `element` for the lock with the mouse's own moves, unsped and unsmoothed by the system: Chrome's plain lock
 *  sets the pointer back in the middle after each move and now and then counts that as a move hundreds of pixels long,
 *  turning the view at a stroke. A browser that cannot give them (Chrome on Linux) is asked for the plain lock at once
 *  and, from then on, first: a lock asked again after the refusal may have lost the press that let it be asked. */
export function takeLock(element: Lockable): Promise<void> {
  if (!raw) return Promise.resolve(element.requestPointerLock());
  return Promise.resolve(element.requestPointerLock({ unadjustedMovement: true })).catch((error: unknown) => {
    if (!(error instanceof DOMException && error.name === 'NotSupportedError')) throw error;
    raw = false;
    return element.requestPointerLock();
  });
}

/** Where the page's keys and presses are heard first, before the game hears any. */
export type KeysHeard = Pick<EventTarget, 'addEventListener'>;

/** How long after a refusal the lock is asked for again, ms, and how many times: past the 1.25 s that Chrome refuses
 *  one for after the player's own Escape. */
const AGAIN_MS = 250;
const AGAIN_TIMES = 8;

export class PointerLock {
  private readonly canvas: Lockable;
  private readonly page: LockPage;
  private wanted = false;
  /** Whether chat keeps the pointer for now, whatever the game wants. */
  private kept = false;
  /** Whether the canvas held the lock as the browser last told of it, and whether the page has let it go since. */
  private had = false;
  private leaving = false;
  /** Whether Escape is down on the page, the lock's taking held back until it comes up. */
  private escaping = false;
  /** Whether the browser refused the lock last asked for, and the asks left before it waits for a key. */
  private refused = false;
  private asks = 0;
  private again: ReturnType<typeof setTimeout> | undefined;

  /** The lock on `canvas`, on `page`, whose keys are heard on `keys`. */
  constructor(canvas: Lockable, page: LockPage, keys: KeysHeard) {
    [this.canvas, this.page] = [canvas, page];
    const heard = (event: Event) => {
      // The window hears, too, the focus leaving a button or a field of a screen as it shuts.
      if (event.type === 'blur' && event.target !== keys) return;
      this.heard(event.type, (event as Partial<KeyboardEvent>).key);
    };
    for (const type of ['keydown', 'keyup', 'mousedown', 'blur']) keys.addEventListener(type, heard, { capture: true });
  }

  /** Whether the canvas holds the lock. */
  get held(): boolean {
    return this.page.pointerLockElement === this.canvas;
  }

  /** The game asks for the lock, or to let it go. */
  want(locked: boolean): void {
    this.wanted = locked;
    this.settle();
  }

  /** Chat opened or closed over the view: the pointer is its own meanwhile, then the view's if the game wants it. */
  hold(kept: boolean): void {
    this.kept = kept;
    this.settle();
  }

  /** The lock changed; answers whether the canvas holds it, letting go at once one granted after the game let go. One
   *  let go that the page did not let go of (the player's Escape, the window left) is not asked for again: the game
   *  hears it go, and asks again if it wants it. */
  changed(): boolean {
    const { held } = this;
    if (!held && this.had && !this.leaving) this.wanted = false;
    this.had = held;
    if (!held) this.leaving = false;
    if (held !== (this.wanted && !this.kept)) this.settle();
    return held && !this.leaving;
  }

  /** A key or a button went down or up on the page, or the page lost them (`blur`). Escape down holds the lock's
   *  taking back; its coming up takes a lock wanted meanwhile. Anything else pressed, or the page's keys lost, lets
   *  the hold go too, so an Escape whose coming up the page never heard holds nothing back for good. Any other key
   *  asks again for a lock refused, which the game still wants. */
  private heard(type: string, key: string | undefined): void {
    const [was, escape] = [this.escaping, key === 'Escape'];
    this.escaping = type === 'keydown' ? escape : type === 'keyup' && !escape ? was : false;
    // A page that lost its keys takes no lock: it is taken at the press that brings them back.
    const freed = was && !this.escaping && type !== 'blur';
    const again = this.refused && type === 'keydown' && !escape;
    if ((freed || again) && this.wanted && !this.held) this.settle();
  }

  /** Has the browser do as the game and chat want: lets the lock go, or asks for it afresh. */
  private settle(): void {
    clearTimeout(this.again);
    this.asks = AGAIN_TIMES;
    if (this.wanted && !this.kept) return this.take();
    if (!this.held || this.leaving) return;
    this.leaving = true;
    this.page.exitPointerLock();
  }

  /** Asks the page for the lock, unless Escape is down: then it is asked as the key comes up (`heard`); or the lock is
   *  still going: then as it is gone (`changed`). */
  private take(): void {
    if (this.escaping || this.leaving || this.held) return;
    this.refused = false;
    void Promise.resolve()
      .then(() => takeLock(this.canvas))
      .catch(() => {
        this.refused = true;
        clearTimeout(this.again);
        if (this.wanted && !this.kept && this.asks-- > 0) this.again = setTimeout(() => this.take(), AGAIN_MS);
      });
  }
}
