import { arrive, depart, fadeLine, fadingControl, removeAfterClose } from './pageMotion.ts';
import { shopColors } from './marketArt.ts';
import { exchangeStyle } from './exchangeStyle.ts';
import { counters, districtMarket } from '../../../shared/crew/market.ts';
import { marketStyle } from './marketStyle.ts';
import { districts } from '../../../shared/crew/districts.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import type { Pad } from '../platform/input.ts';
import type { Choice } from '../platform/messages.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { inspectRecruitBoard, type RecruitBoard } from '../../../shared/crew/recruitDesk.ts';
import type { CrewOrder } from '../../../shared/crew/crewOrder.ts';
import type { PanelCue } from './panelSound.ts';
import { marketCounter } from './marketCounter.ts';
import { consoleDesk } from './consoleDesk.ts';
import { consoleStage, consoleStyle } from './consolePanel.ts';
import type { CrewBook } from './crewBook.ts';
import { drawStarfarer } from './starfarerArt.ts';
import { cardPad, inspect } from './inspect.ts';
import { identityCard } from './starfarerCard.ts';
import { envoyStyle } from './envoyStyle.ts';
import {
  atelierStage,
  applicants,
  confirmation,
  deskTime,
  envoyStage,
  greeting,
  orderOut,
  recruitmentLabel,
  refreshConfirmation,
} from './envoyPanel.ts';

type DeskAction = Extract<CrewOrder, { desk: 'recruit' }>['action'];
/** What the keys and the pad walk, on a desk and in a dialog over it. */
const STOPS = ':is(button:enabled:not([tabindex="-1"]),select:enabled,summary):not([inert] *)';

// The physical counter supplies the speaker. The commander's crew is read and changed through its book alone.
export function openDesk(
  data: EnvoyMenu,
  choose: (action: Choice) => void,
  sound: (cue: PanelCue) => void,
  crew: CrewBook,
  switchDesk: (menu: EnvoyMenu) => void,
  relay = false,
) {
  const faction = factions[data.index]!,
    ward = districts[data.index]!;
  const counter = data.market?.id;
  const district = counter && districtMarket(counter) ? counter : undefined;
  const colors = counter ? shopColors[counter] : ward;
  const root = document.createElement('section');
  root.id = 'envoy';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'envoyName');
  root.style.setProperty('--trim', colors.trim);
  root.style.setProperty('--light', colors.light);
  if (counter) root.dataset['market'] = counter;
  else root.dataset['faction'] = faction;
  root.toggleAttribute('data-steady', data.steady);
  root.toggleAttribute('data-large-captions', !!data.largeCaptions);
  root.toggleAttribute('data-console', !!data.console);
  if (relay) root.dataset['relay'] = '';
  root.innerHTML = relay ? atelierStage() : data.console ? consoleStage(data) : envoyStage(data);
  const style = document.createElement('style');
  style.textContent =
    envoyStyle + (counter || data.console ? marketStyle : '') + (data.console ? consoleStyle : '') + exchangeStyle;
  root.append(style);
  const stage = document.getElementById('stage') ?? document.body;
  const origin = document.activeElement;
  stage.append(root);
  arrive(root);
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const listing = get('#evBoard'),
    status = get('#evNotice'),
    access = get('#evAccess');
  let board: RecruitBoard | undefined,
    selected = 0,
    dialogue = data,
    line = 0,
    notice = 0,
    busy = false;
  const closed = new AbortController();
  const openModal = () => root.querySelector<HTMLDialogElement>('dialog[open]');
  /** Says `message` where the player is looking: in the dialog open over the desk, else on the desk. */
  function notify(message: string) {
    const modal = openModal();
    const own = modal?.querySelector<HTMLElement>('[role=status]:not(#evNotice, [inert] *)');
    if (own) {
      own.textContent = message;
      return message;
    }
    const place = modal ?? root;
    if (status.parentElement !== place) {
      place.append(status);
      modal?.addEventListener('close', () => root.append(status), { once: true });
    }
    status.textContent = message;
    arrive(status, true);
    clearTimeout(notice);
    notice = window.setTimeout(() => {
      fadeLine(status, () => {
        status.textContent = '';
      });
    }, 4200);
    return message;
  }
  let later: (() => void) | undefined;
  /** Draws the desk anew. An answer never closes what the player opened meanwhile: the desk waits until that closes,
   *  and leaves the focus where it was then. */
  function redraw(draw: () => void) {
    // A question is about the desk as it was, so its order would be refused.
    root.querySelector<HTMLDialogElement>('.evConfirm[open]')?.close();
    const modal = openModal();
    later = modal ? draw : undefined;
    if (!modal) return draw();
    modal.addEventListener(
      'close',
      () => {
        if (later !== draw || !root.isConnected) return;
        const focused = document.activeElement?.id;
        redraw(draw);
        if (focused) document.getElementById(focused)?.focus({ preventScroll: true });
      },
      { once: true },
    );
  }
  let leaveAfterSale = false;
  function leave() {
    const modal = openModal();
    if (modal) {
      if (modal.id === 'wk' && !modal.dispatchEvent(new Event('cancel', { cancelable: true }))) return;
      const cancel = modal.querySelector<HTMLButtonElement>('[data-do=cancel]');
      if (cancel) cancel.click();
      else modal.close();
      return;
    }
    // Preserve a confirmed handoff even if the player backs out before
    // the accounts reply. A second press can always leave a stalled desk.
    if (counter && busy && !leaveAfterSale) {
      leaveAfterSale = true;
      notify('Waiting for your order. Press back again to leave now.');
      return;
    }
    choose({ kind: 'envoy', action: 'leave' });
  }
  get('#evExit').onclick = leave;
  function switchService(trade: boolean) {
    if (busy) return void notify(orderOut);
    if (openModal()) return;
    const envoy = { ...data };
    delete envoy.market;
    const index = district ? factions.indexOf(district) : data.index;
    switchDesk({ ...envoy, index, ...(trade && { market: { id: factions[index]! } }) });
  }
  const trade = root.querySelector<HTMLButtonElement>('#evTrade');
  if (trade) trade.onclick = () => switchService(true);
  const talk = root.querySelector<HTMLButtonElement>('#evTalk');
  if (talk)
    talk.onclick = () => {
      if (!data.lines.length) return;
      line = (line + 1) % dialogue.lines.length;
      talk.innerHTML = greeting(dialogue, line);
      choose({ kind: 'envoy', action: 'next' });
    };
  function clock() {
    if (board) get('time').textContent = deskTime(board.resetsAt, crew.now());
  }
  function load() {
    return inspectRecruitBoard(crew.open, data.commander, faction, crew.now(), data.survivor);
  }
  /** Does an order, one at a time, then `done`. A refusal is said over the desk as it is then, and given back. */
  async function carry(order: CrewOrder, done: () => void) {
    if (busy) return notify(orderOut);
    busy = true;
    try {
      await crew.ask(order);
      if (!closed.signal.aborted && root.isConnected) done();
      return '';
    } catch (error) {
      if (closed.signal.aborted || !root.isConnected) return '';
      sync();
      sound('court.refuse');
      return notify(error instanceof Error ? error.message : 'Could not update your crew.');
    } finally {
      busy = false;
      leaveAfterSale = false;
    }
  }
  /** Shows the hall as it is now, with the recruit in view still in view, else the one at `other`. */
  function show(fresh: RecruitBoard, other: number) {
    const seen = board?.candidates[selected]?.id;
    const kept = fresh.candidates.findIndex(({ id }) => id === seen);
    board = fresh;
    selected = Math.max(0, kept < 0 ? other : kept);
    redraw(() => paint(selected));
  }
  function update(message = '') {
    try {
      const fresh = load();
      if (board?.revision === fresh.revision) return;
      show(
        fresh,
        fresh.candidates.findIndex(({ id }) => id === fresh.pinned),
      );
      if (message) notify(message);
    } catch (error) {
      board = undefined;
      fail(error);
    }
  }
  function fail(error: unknown) {
    later = undefined;
    if (closed.signal.aborted) return;
    access.textContent = '';
    openModal()?.close();
    listing.innerHTML = '<p class="evProblem" role="alert"></p><button type="button" id="evRetry">Retry</button>';
    get('.evProblem').textContent = error instanceof Error ? error.message : 'Crew records unavailable.';
    get('#evRetry').onclick = start;
    get('#evRetry').focus();
  }
  function commit(action: DeskAction) {
    if (board?.pledge !== faction) return;
    const current = board.candidates[selected];
    if (!current) return;
    void carry({ desk: 'recruit', faction, action }, () => {
      const fresh = load();
      show(fresh, Math.min(selected, fresh.candidates.length - 1));
      if (action.kind === 'pin') {
        notify(fresh.pinned ? current.call + ' will stay when the recruits refresh.' : 'Pin removed.');
        if (fresh.candidates[selected]?.id === current.id) get('#evPin').focus({ preventScroll: true });
      } else if (action.kind === 'refresh') {
        notify('New recruits have arrived.');
      } else {
        sound('court.buy');
        notify(current.call + ' joined your crew.');
      }
    });
  }
  function confirm() {
    if (board?.pledge !== faction || openModal()) return;
    const person = board.candidates[selected];
    if (!person) return;
    const revision = board.revision;
    const dialog = confirmation(board, person);
    if (!dialog) return;
    promptFor(dialog, (mode) => {
      if (mode === 'credits' || mode === 'replacement' || mode === 'offer')
        commit({ kind: 'hire', revision, id: person.id, mode });
    });
  }
  function promptFor(html: string, submit: (method: string | undefined) => void) {
    if (busy) return void notify(orderOut);
    // A quick cancel and reopen can happen before the browser dispatches the prior close event.
    root.querySelector('.evConfirm:not([open])')?.remove();
    root.insertAdjacentHTML('beforeend', html);
    const prompt = get<HTMLDialogElement>('.evConfirm');
    const former = document.activeElement;
    prompt.onclose = () => {
      if (closed.signal.aborted || !prompt.isConnected) return;
      removeAfterClose(prompt);
      if (former instanceof HTMLElement && former.isConnected) former.focus({ preventScroll: true });
    };
    get('#evCancel').onclick = () => prompt.close();
    for (const option of prompt.querySelectorAll<HTMLButtonElement>('[data-pay]'))
      option.onclick = () => {
        if (!prompt.open) return;
        const method = option.dataset['pay'];
        prompt.close();
        submit(method);
      };
    prompt.showModal();
  }
  let focusTrade = !!data.reviewTrade;
  function paint(index: number) {
    if (!board) return;
    selected = Math.max(0, index);
    access.innerHTML = recruitmentLabel(board);
    listing.innerHTML = applicants(board, selected);
    clock();
    const refresh = root.querySelector<HTMLButtonElement>('#evRefresh');
    if (refresh)
      refresh.onclick = () => {
        if (!board || openModal()) return;
        const dialog = refreshConfirmation(board);
        const revision = board.revision;
        if (dialog) promptFor(dialog, () => commit({ kind: 'refresh', revision }));
      };
    const person = board.candidates[selected];
    const first = focusTrade && trade;
    focusTrade = false;
    if (!person) {
      (first || (refresh && !refresh.disabled ? refresh : get('#evExit'))).focus();
      return;
    }
    const draw = (canvas: HTMLCanvasElement, who = person) => {
      void drawStarfarer(canvas, who, 'portrait').catch(() => {
        canvas.hidden = true;
      });
    };
    const tiles = Array.from(root.querySelectorAll<HTMLButtonElement>('.evTile'));
    for (const [i, tile] of tiles.entries()) {
      draw(tile.querySelector('canvas')!, board.candidates[i]);
      tile.onclick = () => {
        if (i !== selected) paint(i);
        else get('#sfOpen').click();
      };
    }
    draw(get<HTMLCanvasElement>('#sfCard canvas'));
    const applicant = inspect(root, '#sf');
    const member = board.returning;
    const opener = root.querySelector<HTMLButtonElement>('#evMember');
    if (opener && member)
      opener.onclick = () => {
        if (openModal() || !applicant.isConnected) return;
        // The manifest and applications share one ID dialog. Restore the selected applicant unchanged.
        applicant.remove();
        listing.insertAdjacentHTML('beforeend', identityCard(member));
        const service = inspect(root, '#sf', undefined, () => opener);
        service.addEventListener('close', () => service.replaceWith(applicant), { once: true });
        const photo = service.querySelector('canvas')!;
        void drawStarfarer(photo, member, 'portrait').catch(() => {
          photo.hidden = true;
        });
        service.showModal();
      };
    const pin = root.querySelector<HTMLButtonElement>('#evPin');
    if (pin) pin.onclick = () => commit({ kind: 'pin', revision: board!.revision, id: person.id });
    const main = root.querySelector<HTMLButtonElement>('#evHire');
    if (main) main.onclick = confirm;
    (first || tiles[selected]!).focus({ preventScroll: true });
  }
  function move(direction: number, across = false, tab = false) {
    const modal = openModal();
    const focused = document.activeElement;
    if (modal?.id === 'cgCard') {
      const key = across ? (direction < 0 ? 'ArrowLeft' : 'ArrowRight') : direction < 0 ? 'ArrowUp' : 'ArrowDown';
      (focused && modal.contains(focused) ? focused : modal).dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      );
      return;
    }
    if (modal?.id === 'wk' && across && focused instanceof HTMLSelectElement) {
      if (modal.hasAttribute('aria-busy')) return void notify(orderOut);
      const [count, was] = [focused.options.length, focused.selectedIndex];
      for (let step = 0; step < count; step++) {
        focused.selectedIndex = (focused.selectedIndex + direction + count) % count;
        if (!focused.options[focused.selectedIndex]?.disabled) break;
      }
      if (focused.selectedIndex !== was) focused.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if (
      modal?.id === 'wk' &&
      document.activeElement instanceof HTMLButtonElement &&
      document.activeElement.hasAttribute('data-cell')
    ) {
      const current = document.activeElement;
      const key = across ? (direction < 0 ? 'ArrowLeft' : 'ArrowRight') : direction < 0 ? 'ArrowUp' : 'ArrowDown';
      current.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      if (document.activeElement !== current) return;
    }
    // The controller scrolls a dossier vertically. Left and right must still
    // reach the close button and the console's Open workshop action.
    if (!across && modal?.querySelector('.sfTop') && modal.id !== 'cgCard') {
      modal.scrollTop += direction * modal.clientHeight * 0.55;
      return;
    }
    if (!modal && !tab && data.console && focused?.hasAttribute('data-who')) {
      // Follow the visible roster. At the ends keep moving to Leave or the storage controls.
      const roster = Array.from(listing.querySelectorAll('[data-who]'));
      const horizontal = !!(
        roster[1] && roster[1].getBoundingClientRect().left !== roster[0]!.getBoundingClientRect().left
      );
      if (across === horizontal && roster[roster.indexOf(focused) + direction] && shop?.cycle(direction)) return;
    } else if (!modal && across && shop?.cycle(direction)) return;
    if (
      !modal &&
      across &&
      board &&
      board.candidates.length &&
      focused instanceof HTMLElement &&
      focused.hasAttribute('data-candidate')
    ) {
      const count = board.candidates.length;
      paint((selected + direction + count) % count);
      return;
    }
    const items = Array.from((modal ?? root).querySelectorAll<HTMLElement>(STOPS)).filter(
      (button) => button.offsetWidth > 0 && !fadingControl(button),
    );
    const active = items.findIndex((button) => button === document.activeElement);
    // With the focus on none, the way back starts at the last.
    const focus = items.at(active < 0 && direction < 0 ? -1 : (active + direction) % items.length);
    focus?.focus({ preventScroll: true });
    focus?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  // Read the quote or focused task panel even if every action is unavailable.
  const scrollExchange = (direction: number) => {
    const panels = Array.from(
      listing.querySelectorAll<HTMLElement>('.fxRead, .fxTasks section, .cnSection:not([hidden])'),
    ).filter((part) => part.scrollHeight > part.clientHeight);
    const pane = panels.find((part) => part.contains(document.activeElement)) ?? panels[0];
    if (!pane) return false;
    pane.scrollTop += direction * pane.clientHeight * 0.72;
    return true;
  };
  // Heard on the page, before the game's window: a click on empty space, or on any button in Safari, leaves the focus
  // on nothing in the desk, whose keys they are all the same.
  const { signal } = closed;
  const keydown = (event: KeyboardEvent) => {
    event.stopPropagation();
    const key = event.key;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (key === 'Escape' || key === 'Backspace') {
      event.preventDefault();
      if (!event.repeat) leave();
    } else if (!openModal() && (key === 'PageDown' || key === 'PageUp')) {
      if (scrollExchange(key === 'PageUp' ? -1 : 1)) event.preventDefault();
    } else if (key === 'Tab' || key.startsWith('Arrow')) {
      event.preventDefault();
      move(
        key === 'ArrowUp' || key === 'ArrowLeft' || (key === 'Tab' && event.shiftKey) ? -1 : 1,
        key === 'ArrowLeft' || key === 'ArrowRight',
        key === 'Tab',
      );
    } else if (!openModal() && data.console && key.toLowerCase() === 's' && !event.repeat) {
      event.preventDefault();
      listing.querySelector<HTMLButtonElement>('#cgOpen')?.click();
    } else if (!openModal() && key.toLowerCase() === 'i' && !event.repeat)
      root.querySelector<HTMLButtonElement>('#sfOpen')?.click();
    else if (event.repeat && (key === 'Enter' || key === ' ')) event.preventDefault();
  };
  document.addEventListener('keydown', keydown, { signal });
  function pad(tap: (i: number) => boolean) {
    const modal = openModal();
    const back = tap(1) || tap(9);
    if (back) leave();
    else if (modal && (tap(4) || tap(5))) cardPad(modal, tap);
    else if (!modal && (tap(4) || tap(5))) scrollExchange(tap(4) ? -1 : 1);
    else if (tap(0)) {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && root.contains(focused) && focused.matches('button, summary'))
        focused.click();
    } else if (tap(12) || tap(13)) move(tap(12) ? -1 : 1);
    else if (tap(14) || tap(15)) move(tap(14) ? -1 : 1, true);
    else if (tap(3) && !modal && data.console) listing.querySelector<HTMLButtonElement>('#cgOpen')?.click();
    else if (tap(2) && !modal) root.querySelector<HTMLButtonElement>('#sfOpen')?.click();
  }
  const host = { root, listing, data, crew, sound, notify, redraw, carry, fail };
  const shop = counter
    ? marketCounter(counter, {
        ...host,
        choose,
        signal,
        openModal,
        promptFor,
        leave,
        shouldLeave: () => leaveAfterSale,
        recruits: () => switchService(false),
        describe: (intro) => {
          dialogue = { ...data, lines: [intro, ...data.lines.slice(1)] };
          if (talk && line === 0) talk.innerHTML = greeting(dialogue, 0);
        },
      })
    : data.console && consoleDesk(host);
  function refresh() {
    if (shop) return shop.refresh();
    if (!board) return;
    if (crew.now() >= board.resetsAt) update('New applications received.');
    else clock();
  }
  const sync = shop?.update ?? update;
  let known = false;
  // The desk opens as the page knows the crew, and again as the accounts say it now.
  function start() {
    try {
      crew.open();
      known = true;
      sync();
    } catch {
      listing.innerHTML = '<p class="evLoading" role="status">Checking the crew records…</p>';
      get('#evExit').focus();
    }
    const read = () => {
      if (!closed.signal.aborted && root.isConnected) sync();
    };
    crew.ask().then(read, read);
  }
  start();
  const timer = window.setInterval(refresh, 1000);
  const unwatch = crew.watch(() => {
    if (!busy) sync(known ? 'Crew records updated.' : '');
    known = true;
  });
  document.addEventListener('visibilitychange', refresh, { signal });
  return {
    pad,
    dispose() {
      clearInterval(timer);
      clearTimeout(notice);
      closed.abort();
      unwatch();
      openModal()?.close();
      depart(root);
      if (origin instanceof HTMLElement && origin.isConnected) origin.focus({ preventScroll: true });
    },
  };
}
/** The desks' screen, `crewOf` the book of the crew whose commander stands at one. */
export function envoyScreen(
  choose: (action: Choice) => void,
  sound: (cue: PanelCue) => void,
  crewOf: (data: EnvoyMenu) => CrewBook,
) {
  let live: ReturnType<typeof openDesk> | undefined;
  let buttons: readonly boolean[] = [];
  function show(data: EnvoyMenu | null) {
    const was = live;
    was?.dispose();
    live = undefined;
    if (data && (data.market ? counters.includes(data.market.id) : districts[data.index]))
      live = openDesk(data, choose, sound, crewOf(data), show);
    if (live) sound('menu.open');
    else if (was) sound('menu.close');
  }
  return {
    show,
    pad(sample: Pad | null) {
      const held = sample?.pressed ?? [];
      live?.pad((i) => !!held[i] && !buttons[i]);
      buttons = held;
    },
  };
}
