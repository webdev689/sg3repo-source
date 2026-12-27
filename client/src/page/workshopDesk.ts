import { gridSize, hardware, isPart, isSkin, vessel, type Address, type Slot } from '../../../shared/crew/cargo.ts';
import type { GearBoard } from '../../../shared/crew/gearDesk.ts';
import { compatible } from '../../../shared/crew/weaponKit.ts';
import { upgradePlan, type WorkshopAction, type WorkshopOrder } from '../../../shared/crew/workshop.ts';
import type { Catalog } from './fieldArmory.ts';
import { dismissInspection } from './inspect.ts';
import { atCell, workshopPanel, matchesFilter, type Bench } from './workshopPanel.ts';

// Follow the six-column pack or eight-column vessel without jumping between rows.
export function gridTarget({ hold, cell }: Address, key: string, whole = false) {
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
      return cell + columns >= gridSize(hold) ? cell : cell + columns;
    case 'Home':
      return whole ? 0 : first;
    case 'End':
      return whole ? gridSize(hold) - 1 : last;
  }
  return;
}

export function openWorkshop(
  dialog: HTMLDialogElement,
  initial: GearBoard,
  book: Catalog,
  gun: string,
  who: string,
  submit: (order: WorkshopOrder) => Promise<GearBoard>,
  close: (gun: string, pack: string) => void,
) {
  let board = initial,
    waiting = false,
    drag: Address | undefined;
  const state: Bench = {
    gun,
    pack:
      board.crew.find((person) => !person.loan && person.id === who)?.id ??
      board.crew.find((person) => !person.loan)?.id ??
      '',
  };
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
    const horizontal = dialog.querySelector('.wkList')?.scrollLeft ?? 0;
    const past = areas.map(scroll);
    const same = dialog.querySelector('[data-serial][aria-pressed=true]')?.getAttribute('data-serial') === state.gun;
    const expanded = new Set(
      Array.from(dialog.querySelectorAll<HTMLDetailsElement>('details[open]'), (element) => element.dataset['trait']),
    );
    dialog.innerHTML = workshopPanel(board, book, state);
    if (same)
      for (const trait of dialog.querySelectorAll<HTMLDetailsElement>('details[data-trait]'))
        trait.open = expanded.has(trait.dataset['trait']);
    for (const [i, selector] of areas.entries()) dialog.querySelector(selector)!.scrollTop = past[i]!;
    dialog.querySelector('.wkList')!.scrollLeft = horizontal;
    const selector = state.confirm ? '[data-wk=cancel]' : focus || '[data-wk=close]';
    const control = Array.from(dialog.querySelectorAll<HTMLElement>(selector)).find(
      (node) => node.offsetWidth && !node.matches(':disabled'),
    );
    focusControl(control ?? dialog.querySelector<HTMLElement>('[data-wk=close]')!);
    if ((!same || !focus || focus === '[data-wk="weapon"]') && !state.confirm) {
      const pane = dialog.querySelector('main');
      if (pane) pane.scrollTop = 0;
      dialog.querySelector('[data-serial][aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  function report(message: string) {
    state.message = message;
    const footer = dialog.querySelector('footer');
    if (footer) footer.textContent = message;
  }
  const current = () => board.guns.find((copy) => copy.id === state.gun)?.weapon;
  async function send(change: WorkshopAction) {
    if (waiting) return;
    waiting = true;
    const last = current();
    const moving = change.kind === 'move' && atCell(board, change.from);
    const destination =
      change.kind === 'move' && moving
        ? (board.cargo?.find(
            (stack) =>
              moving.hold !== change.to.hold &&
              stack.hold === change.to.hold &&
              stack.item === moving.item &&
              stack.tier === moving.tier,
          ) ?? change.to)
        : undefined;
    const focus = destination
      ? '[data-hold="' + destination.hold + '"] [data-cell="' + destination.cell + '"]'
      : change.kind === 'fit' || change.kind === 'remove'
        ? '[data-mount="' + (change.kind === 'fit' ? hardware[change.item][1] : change.slot) + '"]'
        : '[data-serial][aria-pressed=true]';
    const msg = {
      move: 'Cargo transferred.',
      fit: 'Part fitted. Replaced parts return to vessel storage.',
      remove: 'Part returned to vessel storage.',
      skin: 'Finish applied.',
      upgrade: 'Weapon upgraded.',
      push: 'Overcharge successful.',
      dismantle: 'Weapon dismantled. Materials and parts recovered.',
    };
    try {
      dialog.setAttribute('aria-busy', 'true');
      board = await submit({ ...change, revision: board.revision });
      clear();
      if (!board.guns.some((gun) => gun.id === state.gun)) {
        const next = board.guns.find((copy) => matchesFilter(copy, state.filter));
        if (!next) delete state.filter;
        state.gun = next?.id ?? board.guns[0]?.id ?? '';
      }
      if (small() && change.kind !== 'move') state.pane = 'weapon';
      state.message =
        change.kind === 'push' && (last?.plus ?? 0) === (current()?.plus ?? 0)
          ? 'Attempt failed. Rank protected. Next chance ' + upgradePlan(current()!)!.chance + '%.'
          : change.kind === 'push'
            ? 'Overcharge successful · +' + current()?.plus
            : msg[change.kind];
    } catch (error) {
      delete state.confirm;
      state.message = error instanceof Error ? error.message : 'Change refused. Review storage.';
    } finally {
      waiting = false;
      dialog.removeAttribute('aria-busy');
      if (dialog.isConnected && dialog.open) {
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
  function move(to: Address, from = state.picked) {
    const units = from && atCell(board, from) === atCell(board, state.picked) ? state.units : undefined;
    if (from && atCell(board, from)) void send({ kind: 'move', from, to, ...(units !== undefined && { units }) });
  }
  function transfer(hold: string) {
    const stack = atCell(board, state.picked);
    if (!stack || !hold) return;
    const matching = board.cargo?.find(
      (other) => other.item === stack.item && other.hold === hold && other.tier === stack.tier,
    );
    let cell = matching?.cell ?? 0;
    if (!matching) while (cell < gridSize(hold) && atCell(board, { hold, cell })) cell++;
    if (cell >= gridSize(hold))
      return report((hold === vessel ? 'Vessel storage' : 'Pack') + ' full. Choose an occupied cell to swap.');
    move({ hold, cell });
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
    if (id === 'store' || id === 'pack') return transfer(id === 'store' ? vessel : state.pack);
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
    if (waiting || !(event.target instanceof Element)) return;
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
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
      paint('[data-serial][aria-pressed=true]');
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
    if (picked && (!dest || picked.hold !== address.hold)) return move(address);
    clear();
    if (dest && picked !== dest) state.picked = address;
    paint('[data-hold="' + address.hold + '"] [data-cell="' + address.cell + '"]');
  };
  dialog.onchange = (event) => {
    if (waiting || !(event.target instanceof HTMLSelectElement)) return;
    const field = event.target;
    if (field.hasAttribute('data-filter')) {
      const filter = field.value;
      const first = board.guns.find((copy) => matchesFilter(copy, filter));
      if (filter && !first) {
        field.value = state.filter ?? '';
        report('No weapons match this filter.');
        return;
      }
      state.filter = filter;
      if (filter && first && !board.guns.some((copy) => copy.id === state.gun && matchesFilter(copy, filter)))
        state.gun = first.id;
      clear();
      paint('[data-filter]');
      return;
    }
    state.pack = field.value;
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
    if (!drag || waiting || !(event.target instanceof Element)) return;
    event.preventDefault();
    const to = cellOf(event.target),
      part = atCell(board, drag);
    const mount = event.target.closest<HTMLElement>('[data-mount]')?.dataset['mount'];
    if (to && part !== atCell(board, to)) move(to, drag);
    if (mount && part?.hold !== vessel) report('Store the part in vessel storage before fitting it.');
    if (mount && part && part.hold === vessel && isPart(part.item)) {
      const slot = hardware[part.item][1];
      const fitted = current()?.attachments?.[slot];
      if (mount !== slot || !compatible(current()?.variant ?? 0, part.item))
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
      return;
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
    const next = gridTarget(a, event.key, event.ctrlKey || event.metaKey);
    if (next === undefined) return;
    event.preventDefault();
    const cell = dialog.querySelector<HTMLButtonElement>('[data-hold="' + a.hold + '"] [data-cell="' + next + '"]');
    if (cell) focusControl(cell);
  };
  dialog.oncancel = (event) => {
    if (waiting || state.confirm) {
      event.preventDefault();
      if (!waiting) action('cancel');
    }
  };
  dialog.onclose = () => {
    if (dialog.isConnected && !dialog.open) close(state.gun, state.pack);
  };
  dialog.showModal();
  paint();
}
