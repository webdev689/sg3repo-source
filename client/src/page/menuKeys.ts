// The keys and the pad in The Hollow Orbit's menus, as ChatGPT built them (`src/interface.js`): the arrows walk the
// record one stop per field, Tab stays inside it, Q and E (a pad's LB and RB) turn the pause menu's tabs, Home and End
// reach its first and last, and M mutes from it.

/** The open menu, as its keys and pad work it. */
export interface Panel {
  readonly panel: HTMLElement;
  /** The menu open: `account`, `policy`, `create`, `history`, `paused`, `clear`, `defeat` or `complete`. */
  readonly route: string;
  /** The pause menu's tab shown. */
  readonly pauseTab: number;
  /** Shows the pause menu's tab `index`, round from the last to the first, its button focused. */
  pauseSelect(index: number): void;
  /** The way back from the open menu: Escape, or a pad's B or Start. */
  back(): void;
  /** Closes the pause menu. */
  resume(): void;
  /** A setting's slider was moved by a key or the pad. */
  changed(control: HTMLInputElement): void;
}

/** The pause menu's tabs. */
export const TAB_COUNT = 4;

/** What the arrows, Tab and the pad stop at in `panel`, shown: with `simple`, one stop per field, as each selector's
 *  swatches and its back arrow are passed over, and the tabs' pages too. */
export function recordNodes(panel: HTMLElement, simple = false): HTMLElement[] {
  return [
    ...panel.querySelectorAll<HTMLElement>('button:not(:disabled),select,input,[role=tabpanel],.pScroll[tabindex]'),
  ].filter(
    (node) =>
      node.offsetWidth &&
      node.offsetHeight &&
      (!simple ||
        (node.tabIndex !== -1 &&
          node.getAttribute('role') !== 'tabpanel' &&
          !node.hasAttribute('data-pick') &&
          node.getAttribute('data-side') !== 'prev')),
  );
}

/** Focuses `node`, if any, scrolled into view where the menu scrolls. */
export function recordFocus(node: HTMLElement | undefined): void {
  if (node) {
    node.focus();
    node.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
}

/** The stop an arrow reaches among `count`, from `index` (-1 for none) a `step` along: Up and Down wrap and, from
 *  none, reach the end they point to; Left and Right (`across`), from none, reach the first. */
export function stopFrom(index: number, step: number, count: number, across: boolean): number {
  if (index < 0) return across || step === 1 ? 0 : count - 1;
  return (index + step + count) % count;
}

/** The stop Tab moves to from `index` among `count`, when it would leave them: back round to the other end. Null where
 *  the browser's own move stays among them. */
export function tabFrom(index: number, count: number, back: boolean): number | null {
  if (index === -1 || (index === 0 && back) || (index === count - 1 && !back)) return back ? count - 1 : 0;
  return null;
}

const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

/** An arrow, `key`, in the record: from the pad where `pad`. */
export function recordMove(menu: Panel, key: string, pad = false): void {
  const list = recordNodes(menu.panel, true);
  if (!list.length) return;
  let control = menu.panel.ownerDocument.activeElement as HTMLElement | null;
  const row = control?.closest?.('.choice');
  if (row) control = row.querySelector<HTMLElement>('[data-side=next]');
  const i = control ? list.indexOf(control) : -1;
  const step = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1;
  if (
    menu.route === 'paused' &&
    control?.getAttribute?.('role') === 'tab' &&
    (key === 'ArrowLeft' || key === 'ArrowRight')
  ) {
    menu.pauseSelect(menu.pauseTab + step);
    return;
  }
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    // Overlong transcripts and the control table also work without a pointer.
    if (control?.classList?.contains('pScroll')) {
      const before = control.scrollTop;
      control.scrollTop += step * control.clientHeight * 0.78;
      if (control.scrollTop !== before) return;
    }
    recordFocus(list[stopFrom(i, step, list.length, false)]);
    return;
  }
  if (row) {
    row.querySelector<HTMLElement>(step < 0 ? '[data-side=prev]' : '[data-side=next]')?.click();
    return;
  }
  const slider = control as HTMLInputElement | null;
  if (slider?.type === 'range') {
    if (pad) {
      const steps = slider.id === 'volume' ? 5 : 1;
      if (step === 1) slider.stepUp(steps);
      else slider.stepDown(steps);
      menu.changed(slider);
    }
    return;
  }
  // A choice of the desktop app's (Settings' graphics API): Left and Right, keys or pad, step through its options.
  const choice = control as HTMLSelectElement | null;
  if (choice?.tagName === 'SELECT') {
    const index = choice.selectedIndex + step;
    if (index >= 0 && index < choice.options.length) {
      choice.selectedIndex = index;
      choice.dispatchEvent(new Event('change'));
    }
    return;
  }
  recordFocus(list[stopFrom(i, step, list.length, true)]);
}

/** The pad's buttons on a menu, each heard as it goes down, never as it is held: `tap(i)` whether button `i` went down
 *  this frame. One stop per field. Whether the pad was used, which shows the record's focus as a pad's. */
export function menuPad(menu: Panel, tap: (button: number) => boolean): void {
  const { panel } = menu;
  if (tap(1) || tap(9)) {
    menu.back();
    return;
  }
  if (menu.route === 'paused' && (tap(4) || tap(5))) {
    panel.setAttribute('data-pad', '');
    menu.pauseSelect(menu.pauseTab + (tap(4) ? -1 : 1));
    return;
  }
  if (tap(0) || tap(12) || tap(13) || tap(14) || tap(15)) panel.setAttribute('data-pad', '');
  const key = ARROWS.find((_arrow, i) => tap(12 + i));
  if (key) {
    recordMove(menu, key, true);
    return;
  }
  if (tap(0)) {
    const active = panel.ownerDocument.activeElement as HTMLElement | null;
    if (!active || !recordNodes(panel).includes(active)) recordFocus(recordNodes(panel, true)[0]);
    else active.click();
  }
}

/** A key pressed in the record. */
export function recordKeys(menu: Panel, event: KeyboardEvent): void {
  if (event.ctrlKey || event.altKey || event.metaKey) return;
  const { key } = event;
  const target = event.target as HTMLElement;
  const paused = menu.route === 'paused';
  const stop = () => {
    event.preventDefault();
    event.stopPropagation();
  };
  if (paused && key.toLowerCase() === 'm') {
    stop();
    if (!event.repeat) {
      const volume = menu.panel.querySelector<HTMLInputElement>('#volume');
      if (volume) {
        volume.value = String(Number(volume.value) ? 0 : 0.78);
        menu.changed(volume);
      }
    }
    return;
  }
  if (paused && ['q', 'Q', 'e', 'E'].includes(key)) {
    stop();
    if (!event.repeat) menu.pauseSelect(menu.pauseTab + (key.toLowerCase() === 'q' ? -1 : 1));
    return;
  }
  if (paused && target.getAttribute?.('role') === 'tab' && (key === 'Home' || key === 'End')) {
    stop();
    menu.pauseSelect(key === 'Home' ? 0 : TAB_COUNT - 1);
    return;
  }
  if (paused && ['escape', 'p', 'i'].includes(key.toLowerCase())) {
    stop();
    if (!event.repeat) menu.resume();
    return;
  }
  const typed = (target as HTMLInputElement).type;
  if (key === 'Tab') {
    const list = recordNodes(menu.panel).filter((node) => node.tabIndex !== -1);
    if (list.length) {
      const to = tabFrom(list.indexOf(target), list.length, event.shiftKey);
      if (to !== null) {
        event.preventDefault();
        recordFocus(list[to]);
      }
    }
  } else if (key === 'Escape' && (menu.route === 'clear' || menu.route === 'history')) {
    stop();
    if (!event.repeat) menu.back();
  } else if (key.startsWith('Arrow') && typed !== 'text' && typed !== 'password') {
    if (typed === 'range' && (key === 'ArrowLeft' || key === 'ArrowRight')) return;
    stop();
    recordMove(menu, key);
  }
}

/** The pad's presses, frame by frame: of the first pad connected, as the reference reads it. */
export class PadEdges {
  private last: readonly boolean[] = [];

  /** Reads `pads` now: whether each button went down since the last read, or null with no pad connected. */
  read(pads: readonly (Pick<Gamepad, 'connected' | 'buttons'> | null)[]): ((button: number) => boolean) | null {
    const pad = pads.find((each) => each?.connected);
    if (!pad) {
      this.last = [];
      return null;
    }
    const now = pad.buttons.map((button) => button.pressed);
    const last = this.last;
    this.last = now;
    return (button) => !!now[button] && !last[button];
  }
}
