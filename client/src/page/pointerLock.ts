// The pointer's lock as the game asks for it: taken when asked, and let go when the game no longer wants it, even where
// the browser grants a lock asked for before the game changed its mind. A lock is never taken while Escape is down:
// Chrome lets go of one taken under it as the key comes up, as if the player pressed Escape, so the Escape that shut
// a screen would hand the player the pointer; it is taken as the key comes up instead. A browser refuses a lock for a
// moment after the player's own Escape, and until a press; one refused is asked for again at the next key.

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

export class PointerLock {
  private readonly canvas: Lockable;
  private readonly page: LockPage;
  private wanted = false;
  /** Whether Escape is down on the page, the lock's taking held back until it comes up. */
  private escaping = false;
  /** Whether the browser refused the lock last asked for. */
  private refused = false;

  /** The lock on `canvas`, on `page`, whose keys are heard on `keys`. */
  constructor(canvas: Lockable, page: LockPage, keys: KeysHeard) {
    [this.canvas, this.page] = [canvas, page];
    const heard = (event: Event) => this.heard(event.type, (event as Partial<KeyboardEvent>).key);
    for (const type of ['keydown', 'keyup', 'mousedown', 'blur']) keys.addEventListener(type, heard, { capture: true });
  }

  /** Whether the canvas holds the lock. */
  get held(): boolean {
    return this.page.pointerLockElement === this.canvas;
  }

  /** The game asks for the lock, or to let it go. */
  want(locked: boolean): void {
    this.wanted = locked;
    if (locked) this.take();
    else if (this.held) this.page.exitPointerLock();
  }

  /** The lock changed; answers whether the canvas holds it, letting go at once one granted after the game let go. One
   *  let go that the game did not let go of (the player's Escape, the window left) is not asked for again: the game
   *  hears it go, and asks again if it wants it. */
  changed(): boolean {
    if (this.held && !this.wanted) {
      this.page.exitPointerLock();
      return false;
    }
    if (!this.held) this.wanted = false;
    return this.held;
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
    if ((freed || again) && this.wanted && !this.held) this.take();
  }

  /** Asks the page for the lock, unless Escape is down: then it is asked as the key comes up (`heard`). A refusal
   *  leaves the lock untaken until the next key, or the game's next asking. */
  private take(): void {
    if (this.escaping) return;
    this.refused = false;
    void Promise.resolve()
      .then(() => takeLock(this.canvas))
      .catch(() => (this.refused = true));
  }
}
