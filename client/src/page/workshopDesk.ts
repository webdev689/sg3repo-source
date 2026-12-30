import { isMovingSkin, type Foundry } from '../../../shared/armory.ts';
import { paintFinish } from './finishPreview.ts';
import { activeControl } from './pageMotion.ts';
import {
  gridSize,
  hardware,
  isPart,
  isSkin,
  vessel,
  type Address,
  type Slot,
  type Stack,
} from '../../../shared/crew/cargo.ts';
import type { GearBoard } from '../../../shared/crew/gearDesk.ts';
import { compatible } from '../../../shared/crew/weaponKit.ts';
import { upgradePlan, type WorkshopAction, type WorkshopOrder } from '../../../shared/crew/workshop.ts';
import type { Catalog } from './fieldArmory.ts';
import { orderOut } from './envoyPanel.ts';
import { dismissInspection } from './inspect.ts';
import { atCell, matchesFilter, noRoom, roomFor, workshopPanel, type Bench } from './workshopPanel.ts';

// Follow the six-column pack or eight-column vessel without jumping between rows.
export function gridTarget({ hold, cell }: Address, key: string, whole = false, occupied = 0) {
  const columns = hold === vessel ? 8 : 6;
  const first = cell - (cell % columns);
  const last = first + columns - 1;
  switch (key) {
    case 'ArrowLeft':
      return Math.max(first, cell - 1);
    case 'ArrowRight':
      return Math.min(last, cell + 1);
    case 'ArrowUp':
      return cell < columns ? cell : cell - columns;
    case 'ArrowDown':
      return cell + columns >= gridSize(hold, occupied) ? cell : cell + columns;
    case 'Home':
      return whole ? 0 : first;
    case 'End':
      return whole ? gridSize(hold, occupied) - 1 : last;
  }
  return;
}

/** The weapon chosen, on the rack. */
const CHOSEN = '[data-serial][aria-pressed=true]';
const placeOf = ({ hold, cell }: Address) => `[data-hold="${hold}"] [data-cell="${cell}"]`;
/** Whose pack is shown: theirs, else the first there is. A Starfarer on loan has none here. */
const packOf = ({ crew }: GearBoard, id: string) => {
  const own = crew.filter((person) => !person.loan);
  return (own.find((person) => person.id === id) ?? own[0])?.id ?? '';
};
/** The stack in `hold` of the same as `was`. */
const likeOf = ({ cargo }: GearBoard, hold: string, was: Stack): Stack | undefined =>
  cargo.find(
    (stack) =>
      stack.hold === hold && stack.item === was.item && stack.tier === was.tier && !stack.locked === !was.locked,
  );

/** Opens the workshop over `initial`. `submit` gives the crew as an order leaves it, or throws why it was refused.
 *  `close` hears the weapon left chosen, and who the player turned to for their pack, if anyone. */
export function openWorkshop(
  dialog: HTMLDialogElement,
  initial: GearBoard,
  book: Catalog,
  gun: string,
  who: string,
  submit: (order: WorkshopOrder) => Promise<GearBoard>,
  close: (gun: string, person: string) => void,
) {
  let board = initial,
    waiting = false,
    turned = '',
    drag: Address | undefined;
  const state: Bench = { gun, pack: packOf(board, who) };
  const small = () => window.matchMedia('(max-width:760px)').matches;
  function clear() {
    delete state.units;
    delete state.confirm;
    delete state.slot;
    delete state.picked;
    delete state.message;
  }
  // Only the visible pane can own the roving tab stop, including after a stack merges.
  function focusControl(control: HTMLElement) {
    const grid = control.closest('[data-hold]');
    if (grid) {
      const prior = grid.querySelector<HTMLElement>('[data-cell][tabindex="0"]');
      if (prior) prior.tabIndex = -1;
      control.tabIndex = 0;
    }
    control.focus({ preventScroll: true });
    if (control.matches(':focus-visible') || grid) control.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function paint(focus = '') {
    const scroll = (selector: string) => dialog.querySelector(selector)?.scrollTop ?? 0;
    const areas = ['main', '.wkStock', '.wkList', '.wkShell'];
    const horizontal = new Map(
      Array.from(
        dialog.querySelectorAll<HTMLElement>('.wkList,.wkGrid'),
        (pane) => [pane.dataset['hold'] ?? '', pane.scrollLeft] as const,
      ),
    );
    const past = areas.map(scroll);
    const same = dialog.querySelector('[data-serial][aria-pressed=true]')?.getAttribute('data-serial') === state.gun;
    const expanded = new Set(
      Array.from(dialog.querySelectorAll<HTMLDetailsElement>('details[open]'), (element) => element.dataset['trait']),
    );
    dialog.innerHTML = workshopPanel(board, book, state);
    const rack = dialog.querySelector<HTMLElement>('[data-paint]');
    const skin = rack?.dataset['paint'];
    if (rack && isMovingSkin(skin)) {
      const [maker, index, key] = rack.dataset['fit']!.split('/');
      const model = book.founders[maker as Foundry].arms[Number(index)]!;
      const data = book.fits?.[model + '/' + key];
      if (data) void paintFinish([rack.querySelector<HTMLElement>('.mkGun')!], data, skin, model).catch(() => {});
    }
    if (same)
      for (const trait of dialog.querySelectorAll<HTMLDetailsElement>('details[data-trait]'))
        trait.open = expanded.has(trait.dataset['trait']);
    for (const [i, selector] of areas.entries()) dialog.querySelector(selector)!.scrollTop = past[i]!;
    for (const pane of dialog.querySelectorAll<HTMLElement>('.wkList,.wkGrid'))
      pane.scrollLeft = horizontal.get(pane.dataset['hold'] ?? '') ?? 0;
    const reached = (selector: string) =>
      Array.from(dialog.querySelectorAll<HTMLElement>(selector)).find(
        (node) => node.offsetWidth && !node.matches(':disabled'),
      );
    const control = reached(state.confirm ? '[data-wk=cancel]' : focus || '[data-wk=close]');
    focusControl(control ?? reached(CHOSEN) ?? dialog.querySelector<HTMLElement>('[data-wk=close]')!);
    if ((!same || !focus || focus === '[data-wk="weapon"]') && !state.confirm) {
      const pane = dialog.querySelector('main');
      if (pane) pane.scrollTop = 0;
      dialog.querySelector('[data-serial][aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  function report(message: string) {
    state.message = message;
    const line = dialog.querySelector('[role=status]:not([inert] *)');
    if (line) line.textContent = message;
  }
  const copyOf = () => board.guns.find((copy) => copy.id === state.gun);
  const current = () => copyOf()?.weapon;
  /** Goes on with the crew as it is now: what was chosen stays chosen while it is there, and a question while what it
   *  is about is as it was. */
  function follow(next: GearBoard) {
    const [copy, was] = [JSON.stringify(copyOf()), atCell(board, state.picked)];
    board = next;
    drag = undefined;
    const kept = was && likeOf(board, was.hold, was);
    if (kept?.count !== was?.count) delete state.units;
    if (kept) state.picked = { hold: kept.hold, cell: kept.cell };
    else delete state.picked;
    if (JSON.stringify(copyOf()) !== copy || (state.confirm === 'skin' && !kept)) delete state.confirm;
    delete state.message;
    state.pack = packOf(board, state.pack);
    if (copyOf()) return;
    clear();
    const other = board.guns.find((each) => matchesFilter(each, state.filter));
    if (!other) delete state.filter;
    state.gun = other?.id ?? board.guns[0]?.id ?? '';
  }
  /** What finds the control in focus again once the workshop is drawn anew. */
  function inFocus() {
    const focused = document.activeElement;
    const cell = cellOf(focused);
    if (cell) return placeOf(cell);
    const trait = focused?.closest<HTMLElement>('[data-trait]')?.dataset['trait'];
    if (trait) return `[data-trait="${trait}"] summary`;
    const [mark] = focused instanceof HTMLElement ? Object.entries(focused.dataset) : [];
    return mark ? `[data-${mark[0]}="${mark[1]}"]` : CHOSEN;
  }
  async function send(change: WorkshopAction) {
    if (waiting) return;
    waiting = true;
    const last = current();
    const moving = change.kind === 'move' && atCell(board, change.from);
    let focus =
      change.kind === 'move'
        ? placeOf(change.from)
        : change.kind === 'fit' || change.kind === 'remove'
          ? '[data-mount="' + (change.kind === 'fit' ? hardware[change.item][1] : change.slot) + '"]'
          : CHOSEN;
    const msg = {
      move: 'Cargo transferred.',
      fit: 'Part fitted. Replaced parts return to vessel storage.',
      remove: 'Part moved to storage.',
      skin: 'Finish applied.',
      upgrade: 'Weapon upgraded.',
      push: 'Overcharge successful.',
      dismantle: 'Weapon dismantled. Materials and parts recovered.',
    };
    try {
      dialog.setAttribute('aria-busy', 'true');
      follow(await submit({ ...change, revision: board.revision }));
      const moved = change.kind === 'move' && moving && likeOf(board, change.to, moving);
      if (moved) focus = placeOf(moved);
      clear();
      if (small() && change.kind !== 'move') state.pane = 'weapon';
      state.message =
        change.kind === 'push' && (last?.plus ?? 0) === (current()?.plus ?? 0)
          ? 'Attempt failed. No rank lost. Next chance ' + upgradePlan(current()!)!.chance + '%.'
          : change.kind === 'push'
            ? 'Overcharge successful · +' + current()?.plus
            : msg[change.kind];
    } catch (error) {
      delete state.confirm;
      state.message = error instanceof Error ? error.message : 'Change refused. Review storage.';
    } finally {
      waiting = false;
      dialog.removeAttribute('aria-busy');
      if (activeControl(dialog) && dialog.open) {
        const progress = change.kind === 'push' || change.kind === 'upgrade';
        paint(progress ? '[data-wk=push]:enabled, [data-wk=upgrade]:enabled, [data-trait=context] summary' : focus);
      }
    }
  }
  function cellOf(target: EventTarget | null): Address | undefined {
    const cell = target instanceof Element && target.closest<HTMLElement>('[data-cell]');
    const hold = cell && cell.closest<HTMLElement>('[data-hold]')?.dataset['hold'];
    if (cell && hold) return { hold, cell: Number(cell.dataset['cell']) };
    return;
  }
  function move(to: string, from = state.picked) {
    const stack = atCell(board, from);
    if (!to || !from || !stack || from.hold === to) return;
    const units = stack === atCell(board, state.picked) ? state.units : undefined;
    if (!roomFor(board, to, stack, units)) return report(noRoom);
    void send({ kind: 'move', from, to, ...(units !== undefined && { units }) });
  }
  function action(id: string) {
    const picked = atCell(board, state.picked);
    const gun = state.gun;
    if (id === 'close') return dialog.close();
    if (id === 'storage' || id === 'weapon') {
      state.pane = id;
      paint('[data-wk="' + id + '"]');
      const pane = dialog.querySelector(id === 'storage' ? '.wkStock' : 'main');
      if (pane) pane.scrollTop = 0;
      return;
    }
    if (id === 'store' || id === 'pack') return move(id === 'store' ? vessel : state.pack);
    if (id === 'skin' || id === 'push' || id === 'dismantle') {
      state.confirm = id;
      return paint();
    }
    if (id === 'confirm') {
      if (state.confirm === 'skin' && picked && isSkin(picked.item))
        return void send({ gun, kind: 'skin', skin: picked.item });
      if (state.confirm === 'push' || state.confirm === 'dismantle') return void send({ gun, kind: state.confirm });
    }
    if (id === 'cancel') {
      const opener = state.confirm;
      delete state.confirm;
      return paint('[data-wk="' + opener + '"]');
    }
    if (id === 'upgrade') return void send({ gun, kind: 'upgrade' });
    if (id === 'remove' && state.slot) return void send({ gun, kind: 'remove', slot: state.slot });
    if (id === 'fit' && picked?.hold === vessel && isPart(picked.item))
      void send({ gun, kind: 'fit', item: picked.item, tier: picked.tier });
  }
  dialog.onclick = (event) => {
    const button = event.target instanceof Element && event.target.closest('button');
    if (!button || button.disabled) return;
    if (waiting) return report(orderOut);
    const { wk, serial, mount } = button.dataset;
    if (wk) return action(wk);
    const quantity = Number(button.dataset['quantity']);
    if (quantity) {
      state.units = quantity;
      paint('[data-quantity="' + quantity + '"]');
      return;
    }
    if (serial) {
      clear();
      state.gun = serial;
      paint(CHOSEN);
      return;
    }
    if (mount) {
      const slot = state.slot;
      clear();
      if (slot !== mount) state.slot = mount as Slot;
      if (state.slot && small()) state.pane = 'storage';
      const mobile = state.slot && small();
      paint(mobile ? '[data-hold=vessel] [data-cell][tabindex="0"]' : '[data-mount="' + mount + '"]');
      const inventory = dialog.querySelector('.wkStock');
      if (inventory) {
        inventory.scrollTop = 0;
        if (mobile && document.activeElement instanceof HTMLElement)
          document.activeElement.scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    const address = cellOf(button);
    if (!address) return;
    const picked = atCell(board, state.picked),
      dest = atCell(board, address);
    if (picked && picked.hold !== address.hold) return move(address.hold);
    clear();
    if (dest && picked !== dest) state.picked = address;
    paint(placeOf(address));
  };
  dialog.onchange = (event) => {
    if (!(event.target instanceof HTMLSelectElement)) return;
    if (waiting) return report(orderOut);
    const field = event.target;
    if (field.hasAttribute('data-filter')) {
      const filter = field.value;
      const first = board.guns.find((copy) => matchesFilter(copy, filter));
      if (filter && !first) {
        field.value = state.filter ?? '';
        return;
      }
      state.filter = filter;
      if (filter && first && !board.guns.some((copy) => copy.id === state.gun && matchesFilter(copy, filter)))
        state.gun = first.id;
      clear();
      paint('[data-filter]');
      return;
    }
    state.pack = turned = field.value;
    clear();
    paint('[data-pack]');
  };
  dialog.ondragstart = (event) => {
    drag = cellOf(event.target);
    if (drag) event.dataTransfer?.setData('text/plain', 'cargo');
  };
  dialog.ondragover = (event) => {
    if (drag && event.target instanceof Element && event.target.closest('[data-mount],[data-cell]'))
      event.preventDefault();
  };
  dialog.ondrop = (event) => {
    if (!drag || !(event.target instanceof Element)) return;
    event.preventDefault();
    if (waiting) return report(orderOut);
    const to = cellOf(event.target),
      part = atCell(board, drag);
    const mount = event.target.closest<HTMLElement>('[data-mount]')?.dataset['mount'];
    if (to) move(to.hold, drag);
    if (mount && part?.hold !== vessel) report('Store the part in vessel storage before fitting it.');
    if (mount && part && part.hold === vessel && isPart(part.item)) {
      const slot = hardware[part.item][1];
      const fitted = current()?.attachments?.[slot];
      if (part.locked) report('Unlock this part in storage before fitting it.');
      else if (mount !== slot || !compatible(current()?.variant ?? 0, part.item))
        report('This part does not fit that mount.');
      else if (fitted?.item === part.item && fitted.tier === part.tier) report('This part is already fitted.');
      else void send({ gun: state.gun, kind: 'fit', item: part.item, tier: part.tier });
    }
    drag = undefined;
  };
  dialog.ondragend = () => {
    drag = undefined;
  };
  dialog.onkeydown = (event) => {
    event.stopPropagation();
    if (event.repeat && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      return;
    }
    if (waiting) {
      event.preventDefault();
      return report(orderOut);
    }
    const select = event.target instanceof HTMLSelectElement;
    if (
      event.key === 'Escape' ||
      (!select &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        (dismissInspection(event.key) || event.key === 'Backspace'))
    ) {
      event.preventDefault();
      if (!event.repeat) action(state.confirm ? 'cancel' : 'close');
      return;
    }
    const a = cellOf(event.target);
    if (!a) return;
    const occupied = board.cargo.filter(({ hold }) => hold === a.hold).length;
    const next = gridTarget(a, event.key, event.ctrlKey || event.metaKey, occupied);
    if (next === undefined) return;
    event.preventDefault();
    const cell = dialog.querySelector<HTMLButtonElement>(placeOf({ hold: a.hold, cell: next }));
    if (cell) focusControl(cell);
  };
  dialog.oncancel = (event) => {
    if (!waiting && !state.confirm) return;
    event.preventDefault();
    if (waiting) report(orderOut);
    else action('cancel');
  };
  dialog.onclose = () => {
    if (activeControl(dialog) && !dialog.open) close(state.gun, turned);
  };
  dialog.showModal();
  paint();
  return {
    get openNow() {
      return dialog.open;
    },
    /** Shows the crew as it is now. While an order is out, its answer does. */
    update(next: GearBoard) {
      const focus = inFocus();
      follow(next);
      if (!waiting) paint(focus);
    },
  };
}
