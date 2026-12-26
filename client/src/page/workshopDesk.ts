import { gridSize, hardware, isPart, isSkin, vessel, type Address, type Slot } from '../../../shared/crew/cargo.ts';
import type { GearBoard } from '../../../shared/crew/gearDesk.ts';
import { compatible } from '../../../shared/crew/weaponKit.ts';
import { upgradePlan, type WorkshopAction, type WorkshopOrder } from '../../../shared/crew/workshop.ts';
import type { Catalog } from './fieldArmory.ts';
import { dismissInspection } from './inspect.ts';
import { atCell, workshopPanel, matchesFilter, type Bench } from './workshopPanel.ts';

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
    const control = dialog.querySelector<HTMLButtonElement>(
      state.confirm ? '[data-wk=cancel]' : focus || '[data-wk=close]',
    );
    const fallback = dialog.querySelector<HTMLButtonElement>('[data-wk=close]');
    (control && control.offsetWidth ? control : fallback)?.focus({ preventScroll: true });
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
    const destination = change.kind === 'move' ? change.to : undefined;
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
      if (!current()) {
        state.gun = board.guns[0]?.id ?? '';
        delete state.filter;
      }
      if (small() && change.kind !== 'move') state.pane = 'weapon';
      state.message =
        change.kind === 'push' && last?.plus === current()?.plus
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
      if (dialog.isConnected && dialog.open) paint(focus);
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
    if (cell >= gridSize(hold)) return report('Pack full. Choose an occupied cell to swap.');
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
      delete state.confirm;
      return paint();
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
      paint('[data-mount="' + mount + '"]');
      const inventory = dialog.querySelector('.wkStock');
      if (inventory) inventory.scrollTop = 0;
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
      if (filter && first) state.gun = first.id;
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
    if (mount && part && part.hold === vessel && isPart(part.item)) {
      if (mount === hardware[part.item][1] && compatible(current()?.variant ?? 0, part.item))
        void send({ gun: state.gun, kind: 'fit', item: part.item, tier: part.tier });
      else report('This part does not fit that mount.');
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
    if (dismissInspection(event.key) || event.key === 'Backspace') {
      event.preventDefault();
      if (!waiting && !event.repeat) action(state.confirm ? 'cancel' : 'close');
    }
    if (event.target instanceof HTMLSelectElement) return;
    const a = cellOf(event.target);
    if (a && event.key.startsWith('Arrow')) {
      event.preventDefault();
      const step = a.hold === vessel ? 8 : 6;
      const diff =
        ({ ArrowRight: 1, ArrowLeft: -1, ArrowUp: -step, ArrowDown: step } as Record<string, number>)[event.key] ?? 0;
      const next = a.cell + diff;
      if (Math.abs(diff) === 1 && Math.floor(next / step) !== Math.floor(a.cell / step)) return;
      const grid = dialog.querySelector('[data-hold="' + a.hold + '"]');
      const cell = grid?.querySelector<HTMLButtonElement>('[data-cell="' + next + '"]');
      if (grid && cell) {
        for (const button of grid.querySelectorAll<HTMLButtonElement>('[data-cell][tabindex="0"]'))
          button.tabIndex = -1;
        cell.tabIndex = 0;
        cell.focus();
      }
    }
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
