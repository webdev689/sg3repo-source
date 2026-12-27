// The keys and the pad in The Hollow Orbit's menus, as ChatGPT built them (`src/interface.js`): the arrows walk the
// record one stop per field, Tab stays inside it, Q and E (a pad's LB and RB) turn the pause menu's tabs, Home and End
// reach its first and last, and U (also M in pause) mutes.

import { dismissInspection, itemInspector, REACHED } from './inspect.ts';
import type { Paused } from '../platform/messages.ts';
import { pauseContext } from '../platform/missionAccess.ts';
import type { Menus } from './menu.ts';
import { padInUse } from './input.ts';
import type { PanelCue } from './panelSound.ts';
import { fieldInventory, inspectItem, type Item } from './pauseInventory.ts';
import { shortCount } from './recovery.ts';
import { flippedVolume } from '../platform/preferences.ts';

/** The open menu, as its keys and pad work it. */
export interface Panel {
  readonly panel: HTMLElement;
  /** The open form, panel or confirmation dialog. */
  readonly route: string;
  /** The pause menu's tab shown. */
  readonly pauseTab: number;
  readonly firstPauseTab: number;
  readonly prefs?: { readonly restoreVolume?: number };
  /** Shows the pause menu's tab `index`, round from the last to the first, its button focused. */
  pauseSelect(index: number): void;
  /** Turns to the next or the previous tab of the vessel's large screen. */
  turnOperations?(step: number): void;
  /** The way back from the open menu: Escape, or a pad's B or Start. */
  back(): void;
  /** Closes the pause menu. */
  resume(): void;
  /** A setting's slider was moved by a key or the pad, or by the mute key where `muting`. */
  changed(control: HTMLInputElement, muting?: boolean): void;
}

/** The pause menu's tabs. */
export const pauseTabs = ['Starfarer', 'Commander', 'Social', 'Settings'] as const;
export const TAB_COUNT = pauseTabs.length;
/** Whether the tab `index` shows the crew: the two others hold what a player types, which drawing them again loses. */
export const showsCrew = (index: number) => ['Starfarer', 'Commander'].includes(pauseTabs[index]!);

// The tabs retain stable IDs. Each context can access a contiguous suffix of the list.
export function pauseStart(run: Paused) {
  const context = pauseContext(run);
  return context === 'intro' ? TAB_COUNT - 1 : context === 'deployment' ? 0 : 1;
}
export function resumeKey(menu: Panel, key: string) {
  return key === 'escape' || key === 'p' || (key === 'i' && menu.firstPauseTab === 0);
}
/** The menus with tabs that Q and E, a pad's bumpers and the arrows on a tab turn through. */
const TABBED = ['paused', 'operations'];
function changeTab(menu: Panel, step: number) {
  if (menu.route === 'operations') menu.turnOperations?.(step);
  else if (menu.firstPauseTab !== TAB_COUNT - 1) menu.pauseSelect(menu.pauseTab + step);
}

const CONTROL = 'button:enabled, input:enabled, select:enabled';

/** What the arrows, Tab and the pad stop at in `panel`, shown: with `simple`, one stop per field, as each selector's
 *  swatches and its back arrow are passed over, and the tabs' pages too. */
export function recordNodes(panel: HTMLElement, simple = false): HTMLElement[] {
  return [...panel.querySelectorAll<HTMLElement>(`${CONTROL},[role=tabpanel],.pScroll[tabindex]`)].filter(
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
export const PACK_COLUMNS = 6;

/** Keep the column when moving between rows. An incomplete row ends at its last
 *  carried item. Above or below the pack, continue to the adjacent menu control. */
function moveInPack(list: HTMLElement[], index: number, grid: HTMLElement, step: number): void {
  const parents = list.map((node) => node.parentElement);
  const first = parents.indexOf(grid);
  const last = parents.lastIndexOf(grid);
  const row = Math.floor((index - first) / PACK_COLUMNS) + step;
  if (row >= 0 && first + row * PACK_COLUMNS <= last) {
    recordFocus(list[Math.min(index + step * PACK_COLUMNS, last)]);
    return;
  }
  recordFocus(list[stopFrom(step < 0 ? first : last, step, list.length, false)]);
}

/** Where the large screen's list is entered: the row picked, or the vessel's name. */
const PICKED = '.opRow[aria-pressed=true],#hullName';

/** An arrow, `key`, in the record: from the pad where `pad`. */
export function recordMove(menu: Panel, key: string, pad = false): void {
  const list = recordNodes(menu.panel, true);
  if (!list.length) return;
  let control = menu.panel.ownerDocument.activeElement as HTMLElement | null;
  if (menu.route === 'operations' && control?.closest?.('.opFilm:modal')) {
    const seek = list.find((node) => node.id === 'opSeek') as HTMLInputElement | undefined;
    const across = key === 'ArrowLeft' || key === 'ArrowRight';
    // Native keys step the range. The pad emits a single input at each press.
    if (control === seek && across) {
      if (pad) {
        if (key === 'ArrowRight') seek.stepUp();
        else seek.stepDown();
        seek.dispatchEvent(new Event('input'));
      }
      return;
    }
    if (seek && control !== seek && !across) return recordFocus(seek);
    const other = control.id === 'opZoom' || (control === seek && key === 'ArrowUp') ? 'opPlayback' : 'opZoom';
    return recordFocus(menu.panel.ownerDocument.getElementById(other) ?? undefined);
  }
  // The label is selected on focus. Up from the first preview control must not
  // silently switch to the last piece in the catalogue.
  if (menu.route === 'operations' && key === 'ArrowUp' && control?.id === 'opPlayback') {
    return recordFocus(menu.panel.querySelector<HTMLElement>(PICKED) ?? undefined);
  }
  const row = control?.closest?.('.choice');
  if (row) control = row.querySelector<HTMLElement>('[data-side=next]');
  const i = control ? list.indexOf(control) : -1;
  const step = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1;
  if (
    TABBED.includes(menu.route) &&
    control?.getAttribute?.('role') === 'tab' &&
    (key === 'ArrowLeft' || key === 'ArrowRight')
  ) {
    changeTab(menu, step);
    return;
  }
  if (menu.route === 'operations' && key === 'ArrowDown' && control?.getAttribute?.('role') === 'tab') {
    return recordFocus(menu.panel.querySelector<HTMLElement>(PICKED) ?? undefined);
  }
  // Enter a group's first setting directly from the rail. Returning from its
  // first control must land on the same group, even after the table scrolls.
  if (menu.route === 'paused' && control) {
    const category = () =>
      menu.panel.querySelector<HTMLElement>('button[data-category][aria-pressed=true]') ?? undefined;
    if (key === 'ArrowDown' && control.id === 'pauseTab3') return recordFocus(category());
    if (key === 'ArrowRight' && control.hasAttribute?.('data-category')) {
      control.click();
      const group = menu.panel.querySelector<HTMLElement>('[data-settings]:not([hidden])');
      recordFocus(
        group?.querySelector<HTMLElement>(CONTROL) ?? group?.querySelector<HTMLElement>('.stRows') ?? undefined,
      );
      return;
    }
    const group = control.closest?.('[data-settings]');
    if (
      group &&
      ((key === 'ArrowUp' &&
        (group.querySelector(CONTROL) === control ||
          (control.classList?.contains('stRows') && control.scrollTop <= 0))) ||
        (key === 'ArrowLeft' && control.tagName !== 'SELECT' && (control as HTMLInputElement).type !== 'range'))
    ) {
      recordFocus(category());
      return;
    }
  }
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    if (menu.route === 'policy') {
      const card = menu.panel.querySelector<HTMLElement>('.policy');
      if (card) card.scrollTop += step * card.clientHeight * 0.78;
      return;
    }
    const grid = control?.parentElement;
    if (menu.route === 'paused' && grid?.id === 'packGrid' && i >= 0) return moveInPack(list, i, grid, step);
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
  // Every piece has a preview, even after the last rank removes its buy button.
  if (menu.route === 'operations' && control) {
    const play = list.find((node) => node.id === 'opPlayback');
    const zoom = list.find((node) => node.id === 'opZoom');
    if (step === 1 && play && control.hasAttribute('data-ordnance')) return recordFocus(play);
    if (step === 1 && control === play && zoom) return recordFocus(zoom);
    if (step === -1 && control === zoom) return recordFocus(play);
  }
  // Across the large screen, to the button that buys what is picked and back.
  if (menu.route === 'operations') {
    return recordFocus(menu.panel.querySelector<HTMLElement>(step > 0 ? '#opBuy,#opSave' : PICKED) ?? undefined);
  }
  const slider = control as HTMLInputElement | null;
  if (slider?.type === 'range') {
    if (pad) {
      const steps =
        slider.id === 'volume' ||
        (menu.route === 'paused' && ['speech', 'music', 'effects', 'ambience'].includes(slider.id))
          ? 5
          : 1;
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

/** The pad's buttons on a `card` open over a menu or a desk: B or Start answers its question with the cancel, else
 *  closes it; LB and RB scroll what is read there; a card of choices walks its buttons and what opens to be read, and
 *  presses the one in focus, and any other scrolls. */
export function cardPad(card: HTMLDialogElement, tap: (button: number) => boolean): void {
  if (tap(1) || tap(9)) {
    const cancel = card.querySelector<HTMLElement>('[data-do=cancel]');
    if (cancel) cancel.click();
    else card.close();
  } else if (tap(4) || tap(5)) {
    const parts = Array.from(card.querySelectorAll<HTMLElement>('.cgReading, .wkMain main, .wkStock, .wkVeil section'));
    const read = parts.find((part) => part.offsetWidth && !part.closest('[inert]')) ?? card;
    read.scrollTop += read.clientHeight * (tap(4) ? -0.65 : 0.65);
  } else if (['cgCard', 'ccCard', 'soCard'].includes(card.id) || card.querySelector('.sfFitting')) {
    const stops = Array.from(card.querySelectorAll<HTMLElement>(REACHED + ', summary'));
    const focused = card.ownerDocument.activeElement;
    const index = Math.max(0, stops.indexOf(focused as HTMLElement));
    if (tap(0)) stops[index]?.click();
    else if (tap(12) || tap(13) || tap(14) || tap(15)) {
      const step = tap(12) || tap(14) ? -1 : 1;
      stops[(index + step + stops.length) % stops.length]?.focus();
    }
  } else if (tap(0)) card.close();
  else if (tap(12) || tap(13)) card.scrollTop += card.clientHeight * (tap(12) ? -0.65 : 0.65);
}

const BRIEFINGS = ['weapons', 'lore', 'vessel'];

/** Measure on a direction press only. The same four cards form one or two rows, and the
 * weapon variants move below the rack on narrow screens. DOM order need not be spatial. */
function foundryMove(panel: HTMLElement, key: string): void {
  const nodes = recordNodes(panel).filter(
    (node) =>
      node.dataset.fo &&
      !node.closest('[hidden], [inert], [aria-hidden=true]') &&
      node.getAttribute('aria-disabled') !== 'true',
  );
  if (!nodes.length) return;
  const active = panel.ownerDocument.activeElement as HTMLElement | null;
  const index = active ? nodes.indexOf(active) : -1;
  const step = key === 'ArrowLeft' || key === 'ArrowUp' || key === 'q' || key === 'ShiftTab' ? -1 : 1;
  if (key === 'q' || key === 'e') {
    const tabs = nodes.filter((node) => BRIEFINGS.includes(node.dataset.fo!));
    const selected = tabs.findIndex(
      (node) => node.getAttribute('aria-pressed') === 'true' || node.getAttribute('aria-selected') === 'true',
    );
    if (tabs.length > 1) tabs[stopFrom(selected, step, tabs.length, false)]?.click();
    return;
  }
  if (key === 'Tab' || key === 'ShiftTab') {
    recordFocus(nodes[stopFrom(index, step, nodes.length, false)]);
    return;
  }
  if (index < 0) {
    // Restoring a lost focus must never confirm a permanent oath.
    recordFocus(nodes.find((node) => node.dataset.fo !== 'sign'));
    return;
  }
  if (key === 'Enter') return nodes[index]!.click();
  const vertical = key === 'ArrowUp' || key === 'ArrowDown';
  if (vertical) {
    // Keep long archive text and the final terms readable even with only a D-pad.
    const copy = panel.querySelector<HTMLElement>('.foCopy');
    if (copy && copy.scrollHeight > copy.clientHeight + 1) {
      const before = copy.scrollTop;
      copy.scrollTop += step * copy.clientHeight * 0.78;
      if (copy.scrollTop !== before) return;
    }
  }
  const stops = nodes.map((node) => {
    const { left, top, width, height } = node.getBoundingClientRect();
    return { node, x: left + width / 2, y: top + height / 2, height };
  });
  const here = stops[index]!;
  const rows: (typeof stops)[] = [];
  for (const stop of stops.sort((a, b) => a.y - b.y)) {
    const last = rows.at(-1);
    if (last && stop.y - last[0]!.y < Math.min(stop.height, last[0]!.height) / 2) last.push(stop);
    else rows.push([stop]);
  }
  const current = rows.findIndex((row) => row.includes(here));
  if (vertical) {
    // In landscape the variants sit above the film controls on the opposite side.
    // A short move down into the film should beat a diagonal jump across that gap.
    const ahead = step < 0 ? rows.slice(0, current) : rows.slice(current + 1);
    const options = ahead.length ? ahead.flat() : rows[stopFrom(current, step, rows.length, false)]!;
    const distance = (stop: typeof here) => Math.hypot(stop.y - here.y, 0.75 * (stop.x - here.x));
    recordFocus(options.reduce((a, b) => (distance(a) <= distance(b) ? a : b)).node);
    return;
  }
  const row = rows[current]!.sort((a, b) => a.x - b.x);
  const column =
    key === 'Home' ? 0 : key === 'End' ? row.length - 1 : stopFrom(row.indexOf(here), step, row.length, true);
  recordFocus(row[column]?.node);
}

/** The pad's buttons on a menu, each heard as it goes down, never as it is held: `tap(i)` whether button `i` went down
 *  this frame. One stop per field. Whether the pad was used, which shows the record's focus as a pad's. */
export function menuPad(menu: Panel, tap: (button: number) => boolean): void {
  const { panel } = menu;
  if (tap(1) || tap(9)) {
    menu.back();
    return;
  }
  if (menu.route === 'foundry') {
    const key = tap(4) ? 'q' : tap(5) ? 'e' : (ARROWS.find((_arrow, i) => tap(12 + i)) ?? (tap(0) ? 'Enter' : ''));
    if (key) {
      panel.setAttribute('data-pad', '');
      foundryMove(panel, key);
    }
    return;
  }
  if (TABBED.includes(menu.route) && (tap(4) || tap(5))) {
    panel.setAttribute('data-pad', '');
    changeTab(menu, tap(4) ? -1 : 1);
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
    if (active?.getAttribute?.('aria-busy') === 'true') return;
    if (!active || !recordNodes(panel).includes(active)) recordFocus(recordNodes(panel, true)[0]);
    else active.click();
  }
}

/** Mutes or restores through the pause menu's Settings slider, so it follows and the level is kept. False when the
 *  panel has no slider. */
export function flipMute(menu: Panel): boolean {
  const volume = menu.panel.querySelector<HTMLInputElement>('#volume');
  if (!volume) return false;
  volume.value = String(flippedVolume(Number(volume.value), menu.prefs?.restoreVolume));
  menu.changed(volume, true);
  return true;
}

/** A key pressed in the record. */
export function recordKeys(menu: Panel, event: KeyboardEvent): void {
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
  // Chrome's autofill sends a keydown with no key.
  const key = event.key ?? '';
  const target = event.target as HTMLElement;
  const paused = menu.route === 'paused';
  const stop = () => {
    event.preventDefault();
    event.stopPropagation();
  };
  if (menu.route === 'foundry') {
    if (key === 'Enter' || key === ' ') {
      // Preserve native button activation, but never carry a held press onto the next sheet.
      if (event.repeat) stop();
      return;
    }
    const turn = ['q', 'e'].includes(key.toLowerCase());
    if (key === 'Escape' || (dismissInspection(key) && menu.panel.querySelector('[data-fo="close"]'))) {
      stop();
      if (!event.repeat) menu.back();
    } else if (turn || ARROWS.includes(key) || ['Tab', 'Home', 'End'].includes(key)) {
      stop();
      if (turn && event.repeat) return;
      foundryMove(menu.panel, turn ? key.toLowerCase() : key === 'Tab' && event.shiftKey ? 'ShiftTab' : key);
    }
    return;
  }
  // A press held as the commander screen changes under it never presses what comes next.
  if (menu.route === 'commanders' && event.repeat && (key === 'Enter' || key === ' ')) return stop();
  if (menu.route === 'operations' && event.repeat && (key === 'Enter' || key === ' ') && target.closest?.('.opFilm'))
    return stop();
  const { type: typed } = target as HTMLInputElement;
  const typing = typed === 'text' || typed === 'password';
  // A letter typed in Settings' password is the password's, never a shortcut.
  if (paused && typing && key.length === 1) return;
  if (paused && ['u', 'm'].includes(key.toLowerCase())) {
    stop();
    if (!event.repeat) flipMute(menu);
    return;
  }
  if (TABBED.includes(menu.route) && !typing && ['q', 'Q', 'e', 'E'].includes(key)) {
    stop();
    if (!event.repeat) changeTab(menu, key.toLowerCase() === 'q' ? -1 : 1);
    return;
  }
  if (paused && target.getAttribute?.('role') === 'tab' && (key === 'Home' || key === 'End')) {
    stop();
    menu.pauseSelect(key === 'Home' ? menu.firstPauseTab : TAB_COUNT - 1);
    return;
  }
  if (paused && resumeKey(menu, key.toLowerCase())) {
    stop();
    if (!event.repeat) menu.resume();
    return;
  }
  // Up and Down traverse the registry and Settings even when a field has focus. Keep
  // horizontal arrows for editing and composition keys with the keyboard.
  if (typing && (paused || target.id === 'hullName') && (key === 'ArrowUp' || key === 'ArrowDown')) {
    stop();
    recordMove(menu, key);
  } else if (key === 'Tab') {
    if (menu.route === 'operations' && target.closest?.('.opFilm:modal')) return;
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
  } else if (key.startsWith('Arrow') && !typing) {
    if (typed === 'range' && (key === 'ArrowLeft' || key === 'ArrowRight')) return;
    stop();
    recordMove(menu, key);
  }
}

/** The presses, frame by frame, of the pad that plays the game. */
export class PadEdges {
  private last: readonly boolean[] = [];

  /** Reads `pads` now: whether each button went down since the last read, or null with no pad connected. */
  read(
    pads: readonly (Pick<Gamepad, 'connected' | 'mapping' | 'buttons'> | null)[],
  ): ((button: number) => boolean) | null {
    const pad = padInUse(pads);
    if (!pad) {
      this.last = [];
      return null;
    }
    const now = pad.buttons.map((button) => button.pressed);
    const last = this.last;
    this.last = now;
    return (button) => !!now[button] && !last[button];
  }

  /** Whether `button` was down at the last read. */
  held(button: number): boolean {
    return !!this.last[button];
  }
}

/** The same equipment and field pack controls serve keys, pad, mouse and touch. */
export function bindInventory(menu: Menus, run: Paused): void {
  const { equipment, bag } = fieldInventory(run);
  const original = bag.slice();
  const details = menu.panel.querySelector<HTMLButtonElement>('#sfItemOpen');
  const openItem = details ? itemInspector(menu.part('pause')) : undefined;
  if (details)
    details.onclick = () => {
      if (selected.inspection) openItem?.(selected.inspection, details);
    };
  const action = menu.part<HTMLButtonElement>('packAction');
  const inspect = menu.panel.querySelector<HTMLButtonElement>('#inspectBuffs');
  function showBuffs(open: boolean) {
    if (!inspect) return;
    const heading = inspect.parentElement?.querySelector('h3');
    const held = run.support?.active ? run.support : run.primary;
    if (heading) heading.textContent = open && held ? held.name : 'Equipment';
    menu.part('packGrid').hidden = open;
    menu.part('packBuffs').hidden = !open;
    menu.part('sortPack').hidden = open;
    inspect.setAttribute('aria-expanded', String(open));
    inspect.textContent = open ? 'Close' : 'Buffs';
    if (open) menu.part('packBuffs').scrollTop = 0;
  }
  // Recovered supplies are in descending grade order when the pack first opens.
  const utility = run.focus === 'utility' ? bag.find((item) => item.label === 'Utility') : undefined;
  let selected =
    utility ??
    equipment.find((item) => item.available && item.id === 'Primary') ??
    bag[0] ??
    equipment.find((item) => item.available) ??
    equipment[0]!;
  function select(item: Item, reveal = true) {
    selected = item;
    showBuffs(false);
    menu.part('itemInfo').innerHTML = inspectItem(item);
    for (const element of menu.panel.querySelectorAll<HTMLElement>('[data-item]'))
      element.setAttribute('aria-pressed', String(element.dataset['item'] === item.id));
    if (details) details.hidden = !item.inspection;
    action.hidden = !item.action;
    action.textContent = item.action === 'reload' ? 'Reload' : 'Equip';
    if (reveal) action.parentElement?.scrollIntoView({ block: 'nearest' });
  }
  function bindSlot(id: string, item: Item) {
    const target = menu.part<HTMLButtonElement>(id);
    menu.click(id, () => {
      select(item, !item.inspection);
      if (item.inspection) openItem?.(item.inspection, target);
    });
  }
  function grid() {
    const rows = bag.map(
      (item) =>
        `<button id="slot${item.id}" class="pSlot" data-item="${item.id}" ${item.inspection ? 'aria-haspopup="dialog" aria-controls="sfItemCard" ' : ''}aria-label="Inspect ${item.name}${item.count ? `, ${item.count}` : ''}">${item.art}<span>${item.group ?? item.label}</span>${item.count ? `<b>${shortCount(item.count)}</b>` : ''}</button>`,
    );
    const visibleRows = Math.max(1, Math.ceil(rows.length / PACK_COLUMNS));
    const grid = menu.part('packGrid');
    grid.style.setProperty('--rows', String(visibleRows));
    grid.innerHTML =
      rows.join('') + '<span class="pSlot" aria-hidden="true"></span>'.repeat(visibleRows * PACK_COLUMNS - rows.length);
    for (const item of bag) bindSlot('slot' + item.id, item);
    select(selected, false);
  }
  for (const item of equipment) bindSlot('equip' + item.id, item);
  if (run.cargo) select(selected, false);
  else grid();
  if (inspect) {
    menu.click('inspectBuffs', () => showBuffs(menu.part('packBuffs').hidden === true));
    if (run.inspectBuffs) showBuffs(true);
  }
  let sorted = false;
  if (!run.cargo)
    menu.click('sortPack', () => {
      sorted = !sorted;
      bag.sort((a, b) =>
        sorted ? (a.group ?? a.name).localeCompare(b.group ?? b.name) : original.indexOf(a) - original.indexOf(b),
      );
      menu.part('sortPack').setAttribute('aria-pressed', String(sorted));
      menu.part('sortPack').textContent = sorted ? 'A–Z' : 'Sort';
      grid();
    });
  menu.click('packAction', () => {
    if (selected.action) menu.choose({ kind: 'packAction', action: selected.action });
  });
}

/** Hears the stage's menus: the mouse coming onto a control or the focus moving to it, a piece of the commander's
 *  look changed, and a purchase the player cannot pay for. */
export function hearPanels(stage: HTMLElement, play: (cue: PanelCue) => void): void {
  const from = (event: Event, controls: string) =>
    event.target instanceof Element ? event.target.closest(controls) : null;
  stage.addEventListener('pointerover', (event) => {
    const control = event.pointerType === 'mouse' && from(event, CONTROL);
    if (control && !control.contains(event.relatedTarget as Node | null)) play('menu.move');
  });
  stage.addEventListener('focusin', (event) => {
    const came = event.relatedTarget;
    if (!(came instanceof HTMLCanvasElement) && from(event, CONTROL)?.matches(':focus-visible')) play('menu.move');
  });
  // Before the button's own handler, which marks the choice it makes.
  stage.addEventListener(
    'click',
    (event) => {
      const changes = ':is([data-wear]:not([data-locked]), [data-title], [data-glyph])[aria-pressed="false"]';
      if (from(event, changes)?.matches(':enabled')) play('menu.wear');
    },
    true,
  );
  stage.addEventListener('pointerdown', (event) => {
    if (from(event, '#mkBuy:disabled, #evHire:disabled')) play('court.refuse');
  });
}
