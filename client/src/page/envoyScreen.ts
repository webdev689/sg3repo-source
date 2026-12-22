import { vendorGreeting } from '../platform/marketStock.ts';
import { shopColors } from './marketArt.ts';
import { marketKey, type MarketId, type MarketCollection } from '../platform/market.ts';
import { browseMarket, marketDesk, type MarketBoard, type MarketOrder } from '../platform/marketDesk.ts';
import { fetchCatalog, type Catalog } from './fieldArmory.ts';
import { destination, inspectorPrefix, orderSummary, shelves, vendorLabel } from './marketPanel.ts';
import { marketStyle } from './marketStyle.ts';
import { districts, type EnvoyMenu } from '../platform/envoys.ts';
import type { Pad } from '../platform/input.ts';
import type { Choice } from '../platform/messages.ts';
import { factions } from '../platform/portrait/config.ts';
import {
  browseRecruitBoard,
  inspectRecruitBoard,
  recruitDesk,
  type RecruitAction,
  type RecruitBoard,
} from '../platform/recruitDesk.ts';
import type { PanelCue } from './panelSound.ts';
import type { RecruitStore } from '../platform/recruitSave.ts';
import { drawStarfarer } from './starfarerArt.ts';
import { inspect } from './inspect.ts';
import { identityCard } from './starfarerCard.ts';
import { envoyStyle } from './envoyStyle.ts';
import { applicants, confirmation, deskTime, envoyStage, greeting, recruitmentLabel } from './envoyPanel.ts';

type CrewStorage = () => RecruitStore;
type DeskAction = Exclude<RecruitAction, { kind: 'pledge' }>;

// The physical counter supplies the speaker. Keep the local crew in the page's
// existing commander store. Opening a visitor's profile never creates a save.
function openDesk(
  data: EnvoyMenu,
  choose: (action: Choice) => void,
  sound: (cue: PanelCue) => void,
  storage: CrewStorage,
) {
  const faction = factions[data.index]!,
    ward = districts[data.index]!;
  const counter = data.market?.id;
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
  root.innerHTML = envoyStage(data);
  const style = document.createElement('style');
  style.textContent = envoyStyle + (counter ? marketStyle : '');
  root.append(style);
  const stage = document.getElementById('stage') ?? document.body;
  const origin = document.activeElement;
  stage.append(root);
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const listing = get('#evBoard'),
    status = get('#evNotice'),
    access = get('#evAccess');
  let board: RecruitBoard | undefined,
    selected = 0,
    dialogue = data,
    line = 0,
    notice = 0;
  const closed = new AbortController();
  const openModal = () => root.querySelector<HTMLDialogElement>('dialog[open]');
  function notify(message: string) {
    status.textContent = message;
    clearTimeout(notice);
    notice = window.setTimeout(() => {
      status.textContent = '';
    }, 4200);
  }
  function leave() {
    const modal = openModal();
    if (modal) {
      modal.close();
      return;
    }
    choose({ kind: 'envoy', action: 'leave' });
  }
  get('#evExit').onclick = leave;
  get('#evTalk').onclick = () => {
    if (!data.lines.length) return;
    line = (line + 1) % dialogue.lines.length;
    get('#evTalk').innerHTML = greeting(dialogue, line);
    choose({ kind: 'envoy', action: 'next' });
  };
  function clock() {
    if (board) get('time').textContent = deskTime(board.resetsAt, Date.now());
  }
  function load() {
    return data.localCrew
      ? inspectRecruitBoard(storage, data.commander, faction, Date.now(), data.survivor)
      : browseRecruitBoard(data.commander, faction);
  }
  function update(message = '') {
    const previous = board?.candidates[selected]?.id;
    try {
      const fresh = load();
      if (board?.revision === fresh.revision) return;
      openModal()?.close();
      board = fresh;
      const kept = fresh.candidates.findIndex((entry) => entry.id === previous);
      const pinned = fresh.candidates.findIndex((entry) => entry.id === fresh.pinned);
      paint(kept >= 0 ? kept : Math.max(0, pinned));
      if (message) notify(message);
    } catch (error) {
      board = undefined;
      access.textContent = '';
      openModal()?.close();
      listing.innerHTML = '<p class="evProblem" role="alert"></p><button type="button" id="evRetry">Retry</button>';
      get('.evProblem').textContent = error instanceof Error ? error.message : 'Crew records unavailable.';
      get('#evRetry').onclick = () => update();
      get('#evExit').focus();
    }
  }
  function commit(action: DeskAction) {
    if (!data.localCrew || board?.pledge !== faction) return;
    const current = board.candidates[selected];
    if (!current) return;
    try {
      board = recruitDesk(storage, data.commander, faction, Date.now(), action, data.survivor);
      const index = board.candidates.findIndex((entry) => entry.id === current.id);
      paint(index < 0 ? Math.min(selected, board.candidates.length - 1) : index);
      if (action.kind === 'pin') {
        notify(board.pinned ? current.call + ' will stay when the recruits refresh.' : 'Pin removed.');
        get('#evPin').focus({ preventScroll: true });
      } else {
        sound('court.buy');
        notify(current.call + ' joined your crew.');
      }
    } catch (error) {
      update();
      sound('court.refuse');
      notify(error instanceof Error ? error.message : 'Could not update your crew.');
    }
  }
  function confirm() {
    if (!data.localCrew || board?.pledge !== faction || openModal()) return;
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
    root.insertAdjacentHTML('beforeend', html);
    const prompt = get<HTMLDialogElement>('.evConfirm');
    const former = document.activeElement;
    prompt.onclose = () => {
      prompt.remove();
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
  function paint(index: number) {
    if (!board) return;
    selected = Math.max(0, index);
    access.innerHTML = recruitmentLabel(data, board);
    listing.innerHTML = applicants(data, board, selected);
    clock();
    const person = board.candidates[selected];
    if (!person) {
      get('#evExit').focus();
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
    tiles[selected]!.focus({ preventScroll: true });
  }
  function move(direction: number, across = false) {
    const modal = openModal();
    if (modal?.querySelector('.sfTop')) {
      modal.scrollTop += direction * modal.clientHeight * 0.55;
      return;
    }
    if (!modal && across && shop?.cycle(direction)) return;
    if (!modal && across && board && board.candidates.length) {
      const count = board.candidates.length;
      paint((selected + direction + count) % count);
      return;
    }
    const items = Array.from(
      (modal ?? root).querySelectorAll<HTMLButtonElement>('button:enabled:not([tabindex="-1"])'),
    ).filter((button) => button.offsetWidth > 0);
    const active = items.findIndex((button) => button === document.activeElement);
    // With the focus on none, the way back starts at the last.
    const focus = items.at(active < 0 && direction < 0 ? -1 : (active + direction) % items.length);
    focus?.focus({ preventScroll: true });
    focus?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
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
    } else if (key === 'Tab' || key.startsWith('Arrow')) {
      event.preventDefault();
      move(
        key === 'ArrowUp' || key === 'ArrowLeft' || (key === 'Tab' && event.shiftKey) ? -1 : 1,
        key === 'ArrowLeft' || key === 'ArrowRight',
      );
    } else if (!openModal() && key.toLowerCase() === 'i' && !event.repeat)
      root.querySelector<HTMLButtonElement>('#sfOpen')?.click();
    else if (event.repeat && (key === 'Enter' || key === ' ')) event.preventDefault();
  };
  document.addEventListener('keydown', keydown, { signal });
  document.addEventListener('keyup', (event) => event.stopPropagation(), { signal });
  function pad(tap: (i: number) => boolean) {
    if (tap(1) || tap(9)) leave();
    else if (tap(0) && document.activeElement instanceof HTMLButtonElement && root.contains(document.activeElement))
      document.activeElement.click();
    else if (tap(12) || tap(13)) move(tap(12) ? -1 : 1);
    else if (tap(14) || tap(15)) move(tap(14) ? -1 : 1, true);
    else if (tap(2) && !openModal()) root.querySelector<HTMLButtonElement>('#sfOpen')?.click();
  }
  // The two kinds of counter share a camera, input capture, clock, notice and confirmation dialog.
  // Catalog artwork is asynchronous. A late response must never repaint a different conversation.
  function marketCounter(id: MarketId) {
    let stock: MarketBoard | undefined;
    let book: Catalog | undefined;
    let models: MarketCollection['models'];
    const paired = id === 'armory';
    function read(order?: MarketOrder) {
      return data.localCrew
        ? marketDesk(storage, data.commander, id, models, Date.now(), order)
        : browseMarket(id, models);
    }
    function tickClock() {
      const timer = root.querySelector('time');
      if (timer && stock?.resetsAt) timer.textContent = deskTime(stock.resetsAt, Date.now());
    }
    function present(index: number, frame = false) {
      if (!stock) return;
      selected = index;
      const entry = stock.items[selected];
      access.innerHTML = vendorLabel(id, stock);
      listing.innerHTML = shelves(data, stock, index, book);
      tickClock();
      if (!entry) {
        get('#evExit').focus();
        return;
      }
      for (const canvas of listing.querySelectorAll<HTMLCanvasElement>('[data-fitting]')) {
        const outfit = data.market?.outfits?.[Number(canvas.dataset['fitting'])];
        if (outfit) canvas.getContext('2d')?.putImageData(outfit, 0, 0);
        else canvas.hidden = true;
      }
      for (const button of listing.querySelectorAll<HTMLButtonElement>('[data-item]')) {
        button.onclick = () => {
          if (button.getAttribute('aria-pressed') === 'true') get('#sfOpen').click();
          else present(Number(button.dataset['item']) + (paired ? selected % 2 : 0));
        };
      }
      for (const button of listing.querySelectorAll<HTMLButtonElement>('[data-frame]'))
        button.onclick = () => present(Number(button.dataset['frame']), true);
      inspect(root, '#' + inspectorPrefix(entry.item), '.mkProduct .mkBay');
      const buy = listing.querySelector<HTMLButtonElement>('#mkBuy');
      if (buy) {
        buy.disabled = stock.credits < entry.price;
        buy.onclick = () => purchase();
      }
      const start = listing.querySelector<HTMLButtonElement>(
        frame ? '[data-frame][aria-pressed=true]' : '[data-item][aria-pressed=true]',
      );
      (start ?? get('#sfOpen')).focus({ preventScroll: true });
    }
    function purchase() {
      if (!stock || !data.localCrew || openModal()) return;
      const offer = stock.items[selected];
      if (!offer) return;
      const key = marketKey(offer.item),
        revision = stock.revision;
      promptFor(orderSummary(id, offer, stock, book), () => {
        try {
          stock = read({ key, revision });
          present(selected);
          sound('court.buy');
          notify(offer.item.name + ' added to your ' + destination(offer.item, stock) + '.');
        } catch (error) {
          updateMarket();
          sound('court.refuse');
          notify(error instanceof Error ? error.message : 'Purchase unavailable.');
        }
      });
    }
    function updateMarket(message = '') {
      if (!root.isConnected) return;
      try {
        const fresh = read();
        if (!book && paired && fresh.pledge) {
          if (loading) return;
          loading = true;
          listing.innerHTML = '<p class="mkLoading" role="status">Checking the rack…</p>';
          openModal()?.close();
          get('#evExit').focus();
          void fetchCatalog()
            .then((catalog) => {
              if (!root.isConnected) return;
              book = catalog;
              models = Object.fromEntries(factions.map((maker) => [maker, catalog.founders[maker].arms]));
              loading = false;
              updateMarket();
            })
            .catch((error) => {
              loading = false;
              if (root.isConnected) fail(error);
            });
          return;
        }
        if (fresh.revision === stock?.revision) return;
        openModal()?.close();
        const current = stock?.items[selected];
        const prior = current ? fresh.items.findIndex((row) => marketKey(row.item) === marketKey(current.item)) : -1;
        stock = fresh;
        dialogue = {
          ...data,
          lines: [
            vendorGreeting(
              id,
              fresh.items.map(({ item }) => item),
            ),
            ...data.lines.slice(1),
          ],
        };
        if (line === 0) get('#evTalk').innerHTML = greeting(dialogue, 0);
        present(Math.max(0, prior));
        if (message) notify(message);
      } catch (error) {
        fail(error);
      }
    }
    function fail(error: unknown) {
      stock = undefined;
      access.textContent = '';
      openModal()?.close();
      listing.innerHTML = '<p class="evProblem" role="alert"></p><button id="evRetry" type="button">Retry</button>';
      get('.evProblem').textContent = error instanceof Error ? error.message : 'Stock unavailable.';
      get('#evRetry').onclick = () => updateMarket();
      get('#evRetry').focus();
    }
    let loading = false;
    return {
      update: updateMarket,
      refresh() {
        if (stock?.resetsAt && Date.now() >= stock.resetsAt) updateMarket('A new shipment has arrived.');
        else tickClock();
      },
      cycle(direction: number) {
        if (!stock?.items.length) return false;
        const count = stock.items.length;
        const frame = paired && document.activeElement?.hasAttribute('data-frame');
        present(frame ? selected ^ 1 : (selected + direction * (paired ? 2 : 1) + count) % count, frame);
        return true;
      },
    };
  }
  const shop = counter ? marketCounter(counter) : undefined;
  function refresh() {
    if (shop) return shop.refresh();
    if (!board) return;
    if (Date.now() >= board.resetsAt) update('New applications received.');
    else clock();
  }
  const sync = shop?.update ?? update;
  const changed = () => sync('Crew records updated.');
  sync();
  const timer = window.setInterval(refresh, 1000);
  window.addEventListener('storage', changed, { signal });
  document.addEventListener('visibilitychange', refresh, { signal });
  return {
    pad,
    dispose() {
      clearInterval(timer);
      clearTimeout(notice);
      closed.abort();
      openModal()?.close();
      root.remove();
      if (origin instanceof HTMLElement && origin.isConnected) origin.focus({ preventScroll: true });
    },
  };
}
/** The desks' screen, its crews kept in `storage`, the commander's own. */
export function envoyScreen(choose: (action: Choice) => void, sound: (cue: PanelCue) => void, storage: CrewStorage) {
  let live: ReturnType<typeof openDesk> | undefined;
  let buttons: readonly boolean[] = [];
  return {
    show(data: EnvoyMenu | null) {
      const was = live;
      was?.dispose();
      live = undefined;
      if (data && (data.market ? shopColors[data.market.id] : districts[data.index]))
        live = openDesk(data, choose, sound, storage);
      if (live) sound('menu.open');
      else if (was) sound('menu.close');
    },
    pad(sample: Pad | null) {
      const held = sample?.pressed ?? [];
      live?.pad((i) => !!held[i] && !buttons[i]);
      buttons = held;
    },
  };
}
