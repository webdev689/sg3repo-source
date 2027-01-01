import { fadingControl } from './pageMotion.ts';

// The way about the briefing's controls by Tab and by the arrows of a keyboard or a controller, and the focus kept as
// its parts are written again.

/** How far from the way an arrow points the next control may lie, for each pixel toward it. */
const ASIDE = 2.4;

/** The nearest of `controls` to `from` the way an arrow points. */
export function nearest(controls: readonly HTMLElement[], from: HTMLElement, [x, y]: readonly [number, number]) {
  const mid = (one: HTMLElement) => {
      const { left, top, width, height } = one.getBoundingClientRect();
      return [left + width / 2, top + height / 2] as const;
    },
    [fromX, fromY] = mid(from);
  let [best, least] = [undefined as HTMLElement | undefined, Infinity];
  for (const one of controls) {
    const [toX, toY] = mid(one),
      ahead = (toX - fromX) * x + (toY - fromY) * y,
      aside = Math.abs((toX - fromX) * y) + Math.abs((toY - fromY) * x);
    if (one !== from && ahead > 4 && ahead + aside * ASIDE < least) [best, least] = [one, ahead + aside * ASIDE];
  }
  return best;
}

/** Moves the focus among the controls of `root` in view, but for the one `skipped` says. */
export function focusAmong(root: HTMLElement, skipped: (one: HTMLElement) => boolean) {
  const controls = () =>
    [...root.querySelectorAll<HTMLElement>('button:enabled, #brMap')].filter(
      (one) => one.offsetWidth > 0 && !fadingControl(one) && !skipped(one),
    );
  function focus(one: HTMLElement | undefined) {
    one?.focus({ preventScroll: true });
    one?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  /** The next control by the page's order, for Tab. */
  function along(way: number) {
    const all = controls(),
      now = all.indexOf(document.activeElement as HTMLElement);
    focus(all.at(now < 0 ? (way < 0 ? -1 : 0) : (now + way) % all.length));
  }
  /** The nearest control the way an arrow points. */
  function toward(way: readonly [number, number]) {
    const from = document.activeElement;
    if (!(from instanceof HTMLElement) || !root.contains(from)) return along(1);
    focus(nearest(controls(), from, way));
  }
  return { along, toward };
}

/** Puts `html` in a part, with the focus and the scroll as they were. What is there already is left alone, as a press
 *  on a part that is replaced under it is lost. */
export function refills() {
  const shown = new WeakMap<HTMLElement, string>();
  return (part: HTMLElement, html: string) => {
    if (shown.get(part) === html) return;
    shown.set(part, html);
    const act = document.activeElement,
      held = part.contains(act) && (act as HTMLElement).dataset['do'],
      { scrollTop } = part;
    part.innerHTML = html;
    part.scrollTop = scrollTop;
    if (held) part.querySelector<HTMLElement>(`[data-do="${held}"]`)?.focus({ preventScroll: true });
  };
}

/** Keep the highlighted field marker in sync with the button pointed at or reached from the keys. */
export function watchOrders(orders: HTMLElement, signal: AbortSignal, highlight: (index: number | undefined) => void) {
  for (const [came, over] of [
    ['pointerover', true],
    ['pointerout', false],
    ['focusin', true],
    ['focusout', false],
  ] as const)
    orders.addEventListener(
      came,
      ({ target }) => {
        const act = target instanceof Element && target.closest<HTMLElement>('[data-do]')?.dataset['do'];
        highlight(over && act && /^(job|post):/.test(act) ? Number(act.split(':')[1]) : undefined);
      },
      { signal },
    );
}

/** Keycaps follow the last input used, even with a controller attached to a touch screen. */
export function inputMethod(root: HTMLElement, signal: AbortSignal) {
  const set = (source: 'touch' | 'pad' | 'keys') => {
    root.toggleAttribute('data-pad', source === 'pad');
    root.toggleAttribute('data-touch', source === 'touch');
  };
  root.addEventListener('pointerdown', (event) => set(event.pointerType === 'touch' ? 'touch' : 'keys'), { signal });
  return set;
}
