import { isMovingSkin } from '../../../shared/armory.ts';
import { vendorGreeting } from '../../../shared/crew/marketStock.ts';
import { marketDay } from '../../../shared/crew/marketLimits.ts';
import { isGoods } from '../../../shared/crew/cargo.ts';
import { exchange, saleQuote, servicePrompt, standing, type Department } from './exchangePanel.ts';
import { districtMarket, marketKey, type MarketId, type MarketItem } from '../../../shared/crew/market.ts';
import { marketDesk, type MarketBoard } from '../../../shared/crew/marketDesk.ts';
import { fetchCatalog, type Catalog } from './fieldArmory.ts';
import { bought, orderSummary, shelves, vendorLabel } from './marketPanel.ts';
import { bindStock, cycleStock, inspect, sampleFinish } from './inspect.ts';
import type { Desk } from './consoleDesk.ts';
import { drawStarfarer } from './starfarerArt.ts';
import { deskTime } from './envoyPanel.ts';
import type { Choice } from '../platform/messages.ts';

interface MarketHost extends Desk {
  readonly choose: (choice: Choice) => void;
  readonly signal: AbortSignal;
  readonly openModal: () => HTMLDialogElement | null;
  readonly promptFor: (html: string, submit: () => void) => void;
  readonly leave: () => void;
  readonly shouldLeave: () => boolean;
  readonly recruits: () => void;
  readonly describe: (intro: string) => void;
}
// The two kinds of counter share a camera, input capture, clock, notice and confirmation dialog.
// Catalog artwork is asynchronous. A late response must never repaint a different conversation.
export function marketCounter(id: MarketId, host: MarketHost) {
  const {
    root,
    listing,
    crew,
    data,
    sound,
    notify,
    redraw,
    carry,
    fail,
    choose,
    signal,
    openModal,
    promptFor,
    leave,
    shouldLeave,
  } = host;
  const get = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const access = get('#evAccess');
  const district = districtMarket(id) ? id : undefined;
  let selected = 0;
  let viewing: string | undefined;

  let stock: MarketBoard | undefined;
  let quantity: number | undefined;
  let showShop = !!data.reviewTrade;
  let tab: Department = 'trade',
    group = 0;
  let book: Catalog | undefined;
  let ahead: number | undefined;
  function syncClock(prepared?: MarketItem['kind']) {
    const offset = crew.now() - Date.now();
    if (!prepared && ahead !== undefined && Math.abs(ahead - offset) <= 1) return;
    ahead = offset;
    choose({ kind: 'envoy', action: 'stock', id, ahead, ...(prepared && { prepared }) });
  }
  const read = () => marketDesk(crew.open, data.commander, id, crew.now());
  function tickClock() {
    const timer = root.querySelector('time');
    if (timer && stock?.resetsAt) timer.textContent = deskTime(stock.resetsAt, crew.now());
  }
  function present(index: number, vesselId?: string) {
    if (!stock) return;
    const kept = vesselId ? stock.vessel?.items.find((slot) => slot.id === vesselId) : undefined;
    if (index !== selected || kept || viewing) quantity = undefined;
    viewing = kept?.id;
    selected = index;
    const entry = stock.items[selected];
    const former = document.activeElement;
    const priorRecipient = former instanceof HTMLElement ? former.getAttribute('data-person') : null;
    const priorSide = listing.querySelector('.fxRewards [data-recipient]')?.parentElement?.scrollTop ?? 0;
    const rackTop = listing.querySelector('.fxGrid')?.scrollTop ?? 0;
    const holdTop = listing.querySelector('.cgScroll')?.scrollTop ?? 0;
    const holdLeft = listing.querySelector('.cgScroll')?.scrollLeft ?? 0;
    access.innerHTML = district ? standing(stock) : vendorLabel(id);
    listing.innerHTML = district
      ? exchange(district, stock, index, tab, group, book, quantity, kept, data.reviewTrade)
      : shelves(data, stock, index, book);
    tickClock();
    if (!entry || listing.querySelector('.evProblem')) {
      get('#evExit').focus();
      return;
    }
    if (district) {
      if (showShop && tab === 'trade') {
        showShop = false;
        choose({ kind: 'envoy', action: 'browse' });
      }
      for (const button of listing.querySelectorAll<HTMLButtonElement>('[data-tab],[data-visit]')) {
        button.onclick = () => {
          const view = button.dataset['tab'] ?? button.dataset['visit'];
          if (view === 'recruits') return host.recruits();
          if (view === 'trade' || view === 'requests' || view === 'rewards') {
            tab = view;
            get('#evNotice').textContent = '';
            present(selected, viewing);
          }
        };
      }
      if (tab !== 'trade') {
        for (const control of listing.querySelectorAll<HTMLButtonElement>('[data-lot]')) {
          control.onclick = () => {
            tab = 'trade';
            group = 0;
            present(Number(control.dataset['lot']));
          };
        }

        for (const face of listing.querySelectorAll<HTMLCanvasElement>('[data-honor]')) {
          const person = stock.recipients![Number(face.dataset['honor'])]!;
          void drawStarfarer(face, person, 'portrait').catch(() => {
            face.hidden = true;
          });
        }
        for (const control of listing.querySelectorAll<HTMLButtonElement>(
          '[data-unseal],[data-job],[data-recipient]',
        )) {
          control.onclick = () => {
            if (!stock || !control.isConnected || control.disabled || openModal()) return;
            const { revision } = stock;
            const { key, message, html } = servicePrompt(
              district,
              stock,
              Number(control.dataset['job']),
              Number(control.dataset['recipient']),
            );
            const previous = stock.standing!.level;
            promptFor(
              html,
              () =>
                void carry({ desk: 'market', id, order: { key, revision } }, () => {
                  const fresh = read();
                  restock(fresh);
                  sound('court.buy');
                  if (shouldLeave() && !openModal()) return leave();
                  notify(
                    message +
                      (fresh.standing!.level > previous
                        ? ' Faction level ' + fresh.standing!.level + ' unlocked.'
                        : ''),
                  );
                }),
            );
          };
        }
        const recipients = listing.querySelector('.fxRewards [data-recipient]')?.parentElement;
        if (recipients) recipients.scrollTop = priorSide;
        const honor =
          priorRecipient &&
          Array.from(listing.querySelectorAll<HTMLButtonElement>('[data-recipient]:enabled')).find(
            (button) => button.dataset['person'] === priorRecipient,
          );
        if (honor) {
          honor.focus({ preventScroll: true });
          honor.scrollIntoView({ block: 'nearest' });
        } else get('[data-tab="' + tab + '"]').focus({ preventScroll: true });
        return;
      }
    }
    bindStock(listing, data, present);
    if (!district && entry.item.kind === 'skin') {
      // Stock and checkout remain usable if the optional gun art is offline.
      const bays = [...listing.querySelectorAll<HTMLElement>('[data-sample]')];
      const { id: finish } = entry.item;
      const maker = stock.pledge ?? 'Dorset';
      void fetchCatalog()
        .then((catalog) => {
          return signal.aborted ? undefined : sampleFinish(bays, catalog, maker, finish);
        })
        .catch(() => {});
    }
    if (district) {
      const rack = get('.fxGrid'),
        hold = get('.cgScroll');
      rack.scrollTop = rackTop;
      hold.scrollTop = holdTop;
      hold.scrollLeft = holdLeft;
      for (const btn of listing.querySelectorAll<HTMLButtonElement>('[data-group]')) {
        btn.onclick = () => {
          group = Number(btn.dataset['group']);
          present(Number(btn.dataset['section']));
        };
      }
      for (const part of listing.querySelectorAll<HTMLButtonElement>('[data-quantity]')) {
        part.onclick = () => {
          quantity = Number(part.dataset['quantity']);
          present(index);
          const same =
            listing.querySelector<HTMLButtonElement>('[data-key="' + part.dataset['key'] + '"]:enabled') ??
            listing.querySelector<HTMLButtonElement>('[data-quantity]:enabled');
          same?.focus({ preventScroll: true });
        };
      }
      const bids = new Map(
        stock.items.flatMap(({ item }, i) => (item.kind === 'sale' && item.serial ? [[item.serial, i] as const] : [])),
      );
      for (const cell of listing.querySelectorAll<HTMLButtonElement>('.cgSlot')) {
        const slot = stock.vessel!.items[Number(cell.dataset['n'])]!;
        const sale = bids.get(slot.id);
        const active = kept ? slot.id === kept.id : sale === index;
        cell.setAttribute('aria-pressed', String(active));
        const needed = isGoods(slot.kind) && stock.needed?.[slot.kind];
        if (needed) {
          cell.setAttribute('data-needed', '');
          cell.setAttribute('title', cell.getAttribute('title') + ' · ' + needed + ' request');
          cell.setAttribute('aria-label', cell.getAttribute('aria-label') + ' · ' + needed + ' request');
        }
        if (sale === undefined) cell.setAttribute('data-kept', '');
        cell.onclick = () => {
          if (active) get('#sfOpen').click();
          else if (sale === undefined) present(index, slot.id);
          else present(sale);
        };
      }
      const first = listing.querySelector<HTMLButtonElement>('[data-item]');
      if (first && !listing.querySelector('[data-item][aria-pressed=true]')) first.setAttribute('tabindex', '0');
    }
    // Match the actual dossier. A weapon for sale and an unsellable serial
    // both use the owned weapon inspector, even when the last offer was a part.
    const inspectorId = get('#sfOpen').getAttribute('aria-controls')!;
    inspect(root, '#' + inspectorId.replace(/Card$/, ''), '.mkProduct .mkBay');
    const buy = listing.querySelector<HTMLButtonElement>('#mkBuy');
    if (buy)
      buy.onclick = () => {
        if (buy.isConnected && !buy.disabled) purchase();
      };
    const start = listing.querySelector<HTMLButtonElement>('[data-item][aria-pressed=true],.cgSlot[aria-pressed=true]');
    (start ?? get('#sfOpen')).focus({ preventScroll: true });
    start?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  /** Keep the exact serial if available. Never silently replace a departed
   *  stack's quote with a bid for another piece of the commander's property. */
  function restock(fresh: MarketBoard) {
    const seen = stock?.items[selected]?.item;
    const oldSerial = viewing ?? (seen?.kind === 'sale' ? seen.serial : undefined);
    const kept = fresh.items.findIndex(({ item }) =>
      oldSerial ? item.kind === 'sale' && item.serial === oldSerial : seen && marketKey(item) === marketKey(seen),
    );
    const inspectOnly =
      oldSerial && kept < 0 && fresh.vessel?.items.some((slot) => slot.id === oldSerial) ? oldSerial : undefined;
    const fallback =
      seen && seen.kind !== 'sale' && !oldSerial
        ? fresh.items.findIndex(
            ({ item }) =>
              item.kind === seen.kind &&
              (seen.kind !== 'skin' || item.kind !== 'skin' || isMovingSkin(item.id) === isMovingSkin(seen.id)),
          )
        : 0;
    // A daily rotation can start with a locked offer. Show an unlocked example
    // on the first guided visit, then keep the player's own selection.
    const first =
      !stock && showShop
        ? fresh.items.findIndex(
            ({ item, level, owned, remaining }) =>
              item.kind !== 'sale' &&
              item.kind !== 'exchange' &&
              (level ?? 1) <= (fresh.standing?.level ?? 1) &&
              !owned &&
              remaining !== 0,
          )
        : -1;
    selected = first >= 0 ? first : Math.max(0, kept < 0 ? fallback : kept);
    if (oldSerial && kept < 0) group = 0;
    const remaining = fresh.items[selected]?.item;
    quantity =
      quantity !== undefined && oldSerial && remaining?.kind === 'sale' && oldSerial === remaining.serial
        ? Math.min(quantity, remaining.count)
        : undefined;
    stock = fresh;
    redraw(() => present(selected, inspectOnly));
  }
  function purchase() {
    if (!stock || openModal() || viewing) return;
    const original = stock.items[selected];
    if (!original) return;
    const offer = saleQuote(original, quantity);
    if (
      !offer ||
      (offer.level ?? 1) > (stock.standing?.level ?? 1) ||
      offer.owned ||
      offer.remaining === 0 ||
      (stock.armoryFull && offer.item.kind === 'weapon')
    )
      return;
    const key = marketKey(offer.item),
      revision = stock.revision;
    const summary = orderSummary(id, offer, stock);
    if (!summary) return;
    promptFor(summary, () => {
      void carry(
        {
          desk: 'market',
          id,
          order: { key, revision, ...(offer.item.kind === 'sale' && { quantity: offer.item.count }) },
        },
        () => {
          syncClock(offer.item.kind);
          if (shouldLeave() && !openModal()) {
            sound('court.buy');
            leave();
            return;
          }
          restock(read());
          sound('court.buy');
          notify(bought(offer.item, offer.held));
        },
      );
    });
  }
  function updateMarket(message = '') {
    if (signal.aborted || !root.isConnected) return;
    try {
      const fresh = read();
      // The accounts may correct our clock without changing a single
      // holding. Forward that correction even while the catalog loads.
      syncClock();
      if (
        !book &&
        (fresh.items.some((row) => row.item.kind === 'weapon') ||
          fresh.vessel?.items.some((slot) => slot.kind === 'weapon'))
      ) {
        if (loading) return;
        loading = true;
        redraw(() => {
          listing.innerHTML = '<p class="evLoading" role="status">Checking the rack…</p>';
          get('#evExit').focus();
        });
        void fetchCatalog()
          .then((catalog) => {
            if (signal.aborted || !root.isConnected) return;
            book = catalog;
            loading = false;
            updateMarket();
          })
          .catch((error) => {
            loading = false;
            stock = undefined;
            if (!signal.aborted && root.isConnected) fail(error);
          });
        return;
      }
      if (fresh.revision === stock?.revision) return;
      if (!district)
        host.describe(
          vendorGreeting(
            id,
            fresh.items.map((row) => row.item),
          ),
        );
      restock(fresh);
      if (message) notify(message);
    } catch (error) {
      stock = undefined;
      fail(error);
    }
  }
  let loading = false;
  return {
    update: updateMarket,
    refresh() {
      const now = crew.now();
      if (stock) syncClock();
      if (stock?.resetsAt && (now >= stock.resetsAt || now < stock.resetsAt - marketDay))
        updateMarket('Shipment updated.');
      else tickClock();
    },
    cycle(direction: number) {
      if (!stock?.items.length) return false;
      if (district && tab === 'trade') {
        const active = document.activeElement;
        // Jump between the quoted slot and its actions without walking the entire hold.
        const slot = listing.querySelector<HTMLButtonElement>('.cgSlot[aria-pressed=true]');
        if (direction < 0 && slot && slot === active) {
          (
            listing.querySelector<HTMLButtonElement>('[data-quantity]:enabled,[data-visit],#mkBuy:enabled') ??
            get('#sfOpen')
          ).focus();
          return true;
        }
        if (direction > 0 && (active?.id === 'mkBuy' || active?.hasAttribute('data-visit')) && slot) {
          slot.focus();
          return true;
        }
        if (active?.hasAttribute('data-item') && !listing.querySelector('[data-item][aria-pressed=true]')) {
          const rack = Array.from(listing.querySelectorAll<HTMLButtonElement>('[data-item]'));
          const from = rack.findIndex((button) => button === active);
          present(Number(rack[(from + direction + rack.length) % rack.length]!.dataset['item']));
          return true;
        }
      }
      return cycleStock(listing, direction, present);
    },
  };
}
