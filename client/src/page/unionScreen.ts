import type { UnionChoice, UnionSaid, HullPortrait } from '../platform/union.ts';
import { updateUnionTags } from '../platform/unionTags.ts';
import type { Pad } from '../platform/input.ts';
import type { PanelCue } from './panelSound.ts';
import { arrive } from './pageMotion.ts';
import { marketMark } from './marketArt.ts';
import { ChatPad } from './chatPad.ts';
import { Desk, type Tab, text, metric } from './unionDesk.ts';
import { printHull, badge } from './unionArt.ts';
import { charter, orders, directory, archive, invitations, members, recruit } from './unionSocial.ts';
import { drawStarfarer } from './starfarerArt.ts';
import { fetchCatalog } from './fieldArmory.ts';
import { mountedPicture } from './fittedArt.ts';
import { dressFor, uniform } from '../../../shared/union/uniform.ts';
import type { Gear } from '../../../shared/union/types.ts';
import { reforge } from './unionGear.ts';
import { market, equipment } from './unionMarket.ts';
import { frigate, chart, builder } from './unionFrigate.ts';
import { arrange, arrangeStyle, draftAt, adjust } from './unionArrange.ts';
import { unionStyle } from './unionStyle.ts';

const sheets: Record<Tab, (desk: Desk) => string> = {
  Invites: invitations,
  Directory: directory,
  Charter: charter,
  Orders: orders,
  Members: members,
  Recruit: recruit,
  Archive: archive,
  Frigate: frigate,
  Chart: chart,
  Build: builder,
  Market: market,
  Equipment: equipment,
};
const firstTab = {
  layout: 'Build',
  map: 'Chart',
  exit: 'Frigate',
  social: 'Orders',
  vendor: 'Market',
  equipment: 'Equipment',
} as const;
const notices: Record<NonNullable<UnionSaid['done']>, string> = {
  apply: 'Your charter is approved, so you can reserve a name and tag.',
  found: 'Charter registered.',
  invite: 'Invitation sent.',
  accept: 'Welcome to the Union.',
  decline: 'Invitation declined.',
  request: 'Membership requested.',
  admit: 'Application accepted.',
  reject: 'Application rejected.',
  leave: 'You left the Union.',
  promote: 'Officer appointed.',
  demote: 'Rank updated.',
  remove: 'Member removed.',
  transfer: 'Command transferred.',
  pledge: 'Credits deposited in the Union fund.',
  frigate: 'Frigate commissioned.',
  furnish: 'Deck furnished.',
  upgrade: 'Frigate upgraded.',
  purchase: 'Added to your inventory.',
  donate: 'Added to Union stores.',
  equip: 'Equipment updated.',
  dress: 'Wardrobe updated.',
  sigil: 'Sigil raised.',
  style: 'Hull and cabin updated.',
  jump: 'Frigate in orbit.',
  rally: 'Rally sent.',
  home: 'Home port set.',
  move: 'Fitting moved.',
  place: 'Fitting installed.',
  undo: 'Edit undone.',
  store: 'Returned to stores.',
  ally: 'Alliance records updated.',
  rival: 'Rivalry declared.',
  truce: 'Neutral terms restored.',
  recruitment: 'Recruitment preference saved.',
  board: 'Welcome aboard.',
  exit: 'Disembarked.',
  visit: 'Visiting an allied frigate.',
};
function body(desk: Desk, close: () => void, retry: () => void) {
  const { view } = desk;
  desk.keys = [];
  const exit = desk.button('Close', close, { css: 'uhQuit' });
  if (!view)
    return `<section class="uhLoading" role="status"><h2>Unionmaster</h2><p>${text(desk.notice || 'Checking Union records…')}</p>${desk.failed ? desk.button('Retry', retry) : ''}${exit}</section>`;
  const { union, me } = view;
  const tabs = desk.tabs;
  if (!tabs.includes(desk.tab)) desk.select(tabs[0]!);
  const { confirm } = desk;
  const draft = draftAt(desk);
  const title = union ? text(union.name) : desk.counter ? 'Unionmaster' : 'Union hall';
  const status = desk.busy ? 'Sending order…' : desk.notice;
  const location =
    desk.place === 'equipment'
      ? 'Personal equipment'
      : me.aboard
        ? 'Frigate · ' + text(me.aboard)
        : desk.counter
          ? 'Sol Court · City district'
          : 'Social';
  const nav = tabs.map((tab) => desk.button(tab, () => desk.select(tab), { selected: desk.tab === tab })).join('');
  const sheet = draft ? arrange(desk, draft, close) : '';
  if (sheet && !confirm) return sheet;
  return `<div class="uhFrame" ${confirm ? ' inert' : ''}>
 <header>${union ? badge(union.sigil) : marketMark(me.foundry)}
 <div class="uhTitle"><small>${location}</small><h1>${title}</h1></div>
 <div class="uhAccount"><small>${me.rank === 'Member' && !union ? 'Commander' : me.rank}</small><b>${desk.who(me.id)}</b></div>
 <div><small>Credits</small><b>${metric(me.credits)}</b></div>
 <div><small>Writs</small><em>${metric(me.writs)}</em></div>${exit}</header>
 <nav data-scroll="nav" aria-label="Union services">${nav}</nav>
 <div class="uhPage" data-scroll="page">${sheets[desk.tab](desk)}</div>
 <footer><span role="status" class="${desk.failed ? 'uhAlert' : ''}">${text(status) || 'Union registry · ' + location}</span>
 ${desk.failed ? desk.button('Refresh', retry) : ''}${me.aboard && desk.place !== 'equipment' ? desk.action('Disembark', { type: 'exit' }) : ''}</footer></div>
 ${
   confirm
     ? `<div class="uhCurtain"><section role="alertdialog" aria-labelledby="uhPrompt"><small>Unionmaster</small>
 <h2 id="uhPrompt">${text(confirm.message)}</h2><div class="uhActions">
 ${desk.button('Cancel', () => (desk.confirm = undefined), { css: 'uhCancel' })}
 ${desk.button('Confirm', () => desk.send(confirm.action), { css: 'primary' })}</div></section></div>`
     : ''
 }`;
}

// Keep the live text field in place. Detaching it dismisses mobile keyboards and breaks composition.
function patch(section: HTMLElement, fresh: HTMLElement, field: HTMLInputElement) {
  const nodes = [...section.children];
  const index = nodes.findIndex((child) => child.contains(field));
  const matching = fresh.children[index];
  if (index < 0 || !(matching instanceof HTMLElement)) {
    section.replaceChildren(...fresh.childNodes);
    return;
  }
  const keep = nodes[index] as HTMLElement;
  if (field !== keep) patch(keep, matching, field);
  while (keep.previousSibling) keep.previousSibling.remove();
  while (keep.nextSibling) keep.nextSibling.remove();
  while (matching.previousSibling) keep.before(matching.parentNode!.firstChild!);
  while (matching.nextSibling) keep.after(matching.parentNode!.lastChild!);
}

export function unionScreen(
  choose: (choice: UnionChoice) => void,
  sound: (cue: PanelCue) => void,
  focus: (active: boolean) => void,
  spatial = true,
) {
  let desk = new Desk();
  let root: HTMLDialogElement | undefined;
  let listeners: AbortController | undefined;
  let model: HullPortrait | undefined;
  let coat: ImageData | undefined;
  let fitting = false;
  let lastDraft: string | undefined;
  let page: Tab | undefined;
  let wasPrompt = false;
  let previous: HTMLElement | null = null;
  const gate = new ChatPad();
  let buttons: readonly boolean[] = [];
  let stick = 0;
  let revision: number | undefined;
  const request = (action: UnionChoice['action']) =>
    choose({ kind: 'union', action, ...(revision !== undefined && { revision }) });
  function close() {
    request('close');
  }
  function retry() {
    desk.notice = 'Checking Union records…';
    desk.failed = false;
    request('read');
  }
  function back() {
    if (desk.arranging && !desk.confirm) {
      desk.arranging = false;
      render();
    } else if (desk.confirm) {
      desk.confirm = undefined;
      render();
    } else close();
  }
  function render(typing = false) {
    const content = root?.querySelector<HTMLElement>('.uhContent');
    if (!content) return;
    const current = document.activeElement;
    const editing = current instanceof HTMLInputElement && content.contains(current) ? current : null;
    const active = current instanceof HTMLElement ? current.dataset.act : undefined;
    const label = current?.getAttribute('aria-label');
    const scroll = Array.from(content.querySelectorAll<HTMLElement>('[data-scroll]'), (element) => ({
      name: element.dataset.scroll,
      left: element.scrollLeft,
      top: element.scrollTop,
    }));
    const output = body(desk, close, retry);
    const draft = draftAt(desk);
    const next = JSON.stringify(draft);
    if (next !== lastDraft) {
      lastDraft = next;
      choose({ kind: 'union', action: 'preview', ...(draft && { draft }) });
    }
    const changing = fitting !== (!!draft && !desk.confirm);
    fitting = !!draft && !desk.confirm;
    if (fitting) root!.setAttribute('data-fitting', '');
    else if (root!.hasAttribute?.('data-fitting')) root!.removeAttribute('data-fitting');
    const changed = page !== desk.tab;
    if (typing && editing && !changed && !changing) {
      const fresh = document.createElement('div');
      fresh.innerHTML = output;
      patch(content, fresh, editing);
    } else content.innerHTML = output;
    if (desk.view && (desk.tab === 'Equipment' || desk.tab === 'Market')) fitGear(content, desk, coat);
    const canvas = content.querySelector<HTMLCanvasElement>('[data-paint]');
    if (model && canvas && model.foundry === desk.view?.union?.foundry)
      printHull(canvas, model, Number(canvas.dataset.paint));
    const button = (selector: string) => content.querySelector<HTMLElement>(selector);
    for (const pos of scroll) {
      const scroller = button(`[data-scroll="${pos.name}"]`);
      if (scroller && (!changed || pos.name === 'nav')) scroller.scrollTo(pos.left, pos.top);
    }
    if (!typing || !editing || changed || changing) {
      const same =
        label && !changed && !changing && !desk.confirm
          ? [...content.querySelectorAll<HTMLElement>('button[aria-label]:enabled')].find(
              (item) => item.getAttribute('aria-label') === label,
            )
          : undefined;
      const target = desk.confirm
        ? button('.uhCancel')
        : fitting
          ? (!changing && button(`[data-act="${active}"]:enabled`)) || button('.uhTray button')
          : changed || changing || wasPrompt
            ? button('nav [aria-pressed=true]')
            : (same ??
              button(`[data-act="${active}"]:enabled`) ??
              button('nav [aria-pressed=true]') ??
              button('.uhQuit'));
      target?.focus({ preventScroll: true });
      if (changed) target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    wasPrompt = !!desk.confirm;
    page = desk.tab;
  }
  function enter() {
    root = document.createElement('dialog');
    root.id = 'unionHall';
    root.setAttribute('aria-label', 'Union services');
    const style = document.createElement('style');
    style.textContent = unionStyle + arrangeStyle;
    const content = document.createElement('div');
    content.className = 'uhContent';
    root.append(style, content);
    (document.getElementById('stage') ?? document.body).append(root);
    previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    listeners = new AbortController();
    const options = { signal: listeners.signal };
    root.addEventListener(
      'cancel',
      (event) => {
        event.preventDefault();
        back();
      },
      options,
    );
    root.addEventListener(
      'keydown',
      (event) => {
        event.stopPropagation();
        if (
          desk.arranging &&
          !desk.confirm &&
          ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyR', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
            event.code,
          )
        ) {
          event.preventDefault();
          const k = event.code;
          if (k === 'KeyR') desk.turn = (desk.turn + 1) % 4;
          else
            adjust(
              desk,
              Number(k === 'KeyD' || k === 'ArrowRight') - Number(k === 'KeyA' || k === 'ArrowLeft'),
              Number(k === 'KeyS' || k === 'ArrowDown') - Number(k === 'KeyW' || k === 'ArrowUp'),
            );
          render();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          back();
        } else if (!(event.target instanceof HTMLInputElement) && event.key.startsWith('Arrow')) {
          event.preventDefault();
          const direction = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
          traverse(root!, direction, event.key === 'ArrowUp' || event.key === 'ArrowDown');
        }
      },
      options,
    );
    root.addEventListener(
      'input',
      (event) => {
        const target = event.target;
        if (!(target instanceof HTMLInputElement) || (event instanceof InputEvent && event.isComposing)) return;
        switch (target.dataset.model ?? '') {
          case 'query':
            desk.query = target.value;
            desk.page = 0;
            break;
          case 'name':
            desk.name = target.value;
            break;
          case 'code':
            desk.code = target.value;
            break;
          case 'tag':
            desk.tag = target.value;
            break;
          case 'pledge':
            desk.pledge = target.value;
            break;
          default:
            return;
        }
        render(true);
      },
      options,
    );
    root.addEventListener(
      'click',
      (event) => {
        const button = event.target instanceof Element && event.target.closest<HTMLButtonElement>('button[data-act]');
        if (!button || button.disabled) return;
        const invoke = desk.keys[Number(button.dataset.act)];
        if (invoke) {
          const tile = button.closest('.uhMarket .mkTile');
          sound('menu.move');
          invoke();
          render();
          if (tile && window.matchMedia('(max-width:690px)').matches)
            root?.querySelector('.mkProduct')?.scrollIntoView({ block: 'start' });
        }
      },
      options,
    );
    root.showModal();
    gate.capture();
    focus(true);
    sound('menu.open');
    arrive(content);
  }
  function show(said: UnionSaid) {
    if (said.tags) updateUnionTags(said.tags);
    if (said.model) model = said.model;
    if (said.uniform) coat = said.uniform;
    else if (!said.place || (said.view && !said.view.union)) coat = undefined;
    if (!said.place) {
      if (root) {
        listeners?.abort();
        listeners = undefined;
        root.close();
        root.remove();
        root = undefined;
        page = undefined;
        lastDraft = undefined;
        previous?.focus({ preventScroll: true });
        previous = null;
        desk = new Desk();
        gate.capture();
        buttons = [];
        stick = 0;
        wasPrompt = fitting = false;
        focus(false);
        sound('menu.close');
      }
      return;
    }
    const initial = !root || desk.place !== said.place;
    if (initial) {
      desk = new Desk();
      revision = undefined;
      desk.place = said.place;
      desk.spatial = spatial;
      desk.run = request;
      desk.busy = !!said.pending;
      if (!root) enter();
    }
    if (said.revision !== undefined) {
      if (revision !== undefined && revision !== said.revision && desk.confirm) {
        desk.confirm = undefined;
        desk.notice = 'Check the updated registry before confirming.';
      }
      revision = said.revision;
    }
    if (said.view) {
      const changed = desk.view?.me.tag !== said.view.me.tag;
      desk.view = said.view;
      desk.followCharter();
      if (desk.moving && !said.view.union?.ship?.props.some((row) => row.id === desk.moving)) desk.moving = 0;
      desk.crew = said.starfarers ?? desk.crew;
      desk.docked = said.docked ?? desk.docked;
      if (initial || changed || !page) {
        const landing = desk.counter && !desk.view.union ? 'Charter' : firstTab[desk.place];
        desk.select(
          changed && said.done && desk.view.union
            ? said.done === 'found'
              ? 'Frigate'
              : 'Orders'
            : desk.tabs.includes(landing)
              ? landing
              : desk.tabs[0]!,
        );
        if (desk.place === 'exit' && desk.view.me.aboard && !desk.busy) {
          desk.confirm = { message: 'Disembark from [' + desk.view.me.aboard + ']?', action: { type: 'exit' } };
        }
      }
    }
    if (said.done || said.refused) {
      // Each read of the register that fails says so again.
      const again = !said.done && desk.failed && desk.notice === said.refused;
      desk.busy = false;
      desk.failed = !!said.refused;
      desk.notice = said.refused ?? notices[said.done!];
      if (!again) sound(said.refused ? 'court.refuse' : said.done === 'purchase' ? 'court.buy' : 'menu.wear');
      if (!said.refused) {
        if (said.done !== 'donate') desk.moving = 0;
        if (said.done === 'place' || said.done === 'move' || said.done === 'undo') {
          const placed = desk.view?.union?.ship?.props.find((row) => row.x === desk.x && row.z === desk.z);
          if (desk.arranging && placed) {
            desk.moving = placed.id;
            desk.placing = placed.kind;
            desk.turn = placed.turn;
          }
        }
        desk.pledge = '';
        if (said.done === 'style') desk.dirty = false;
      }
    } else if (said.view && (desk.failed || desk.notice === 'Checking Union records…')) {
      desk.failed = false;
      desk.notice = '';
    }
    render(!initial && !said.done && !!said.view);
  }
  return {
    show,
    openTab(tab: Tab, arrangeInRoom = false) {
      if (!root || !desk.view || !desk.tabs.includes(tab) || desk.busy || desk.confirm) return false;
      desk.select(tab);
      desk.arranging = tab === 'Build' && arrangeInRoom && desk.spatial;
      render();
      return true;
    },
    dispose() {
      show({ kind: 'union', place: null, tags: [] });
      model = undefined;
    },
    get active() {
      return !!root;
    },
    /** Works the hall, or passes the pad on while it is shut. What is held as it opens or closes is let go first. */
    pad(read: Pad | null | undefined): Pad | null | undefined {
      const sample = gate.read(read, 'off', () => {});
      if (!root || sample === undefined) return sample;
      const held = sample?.pressed ?? [];
      const tap = (index: number) => held[index] && !buttons[index];
      const [x = 0, y = 0] = sample?.axes ?? [];
      const tilt =
        Math.max(Math.abs(x), Math.abs(y)) < 0.55 ? 0 : Math.abs(x) > Math.abs(y) ? Math.sign(x) : Math.sign(y) * 2;
      const direction = tilt === stick ? 0 : tilt;
      stick = tilt;
      if (tap(1) || tap(9)) back();
      else if (tap(0) && document.activeElement instanceof HTMLElement) document.activeElement.click();
      else if (tap(12) || tap(14)) traverse(root, -1, !!tap(12));
      else if (tap(13) || tap(15)) traverse(root, 1, !!tap(13));
      else if (fitting && (direction || tap(2))) {
        if (tap(2)) desk.turn = (desk.turn + 1) % 4;
        else adjust(desk, Math.abs(direction) === 1 ? direction : 0, Math.abs(direction) === 2 ? direction / 2 : 0);
        render();
      } else if (direction) traverse(root, Math.sign(direction), Math.abs(direction) === 2);
      else if (!desk.confirm && desk.view && (tap(4) || tap(5))) {
        const tabs = desk.tabs;
        desk.select(tabs[(tabs.indexOf(desk.tab) + (tap(4) ? -1 : 1) + tabs.length) % tabs.length]!);
        render();
      }
      buttons = held;
      return undefined;
    },
  };
}

// A deck has 13 columns including an inaccessible centre aisle. The vendor
// inventory and destination list instead use the columns which fit the screen.
function traverse(root: HTMLElement, step: number, vertical: boolean) {
  const nodes = [...root.querySelectorAll<HTMLElement>('button:enabled,input')].filter(
    (element) => !element.closest('[inert]'),
  );
  if (!nodes.length) return;
  const current = document.activeElement as HTMLElement;
  const index = nodes.indexOf(current);
  let next = index + step;
  const grid = vertical && current?.closest('.uhDeck,.uhInventory,.uhSystems,.uhChoices');
  if (vertical && step > 0 && current?.closest('nav')) {
    const content = root.querySelector<HTMLElement>('.uhPage button:enabled,.uhPage input');
    if (content) next = nodes.indexOf(content);
  } else if (grid) {
    const columns = grid.matches('.uhDeck') ? 12 : getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const stops = grid.querySelectorAll('button:enabled');
    const first = nodes.indexOf(stops[0] as HTMLElement);
    const end = first + stops.length;
    const offset = index + step * columns;
    // On a partly filled last row, choose its final tile before leaving the grid.
    const last = first + Math.floor((stops.length - 1) / columns) * columns;
    next = Math.max(first - 1, Math.min(offset, index < last ? end - 1 : end));
  }
  const target = nodes[(next + nodes.length) % nodes.length];
  target?.focus();
  target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function fitGear(panel: HTMLElement, desk: Desk, coat?: ImageData) {
  const { me, union } = desk.view;
  for (const canvas of panel.querySelectorAll<HTMLCanvasElement>('[data-coat]')) {
    if (coat) canvas.getContext('2d')?.putImageData(coat, 0, 0);
    else canvas.hidden = true;
  }
  const kit = uniform(me, union?.sigil);
  for (const canvas of panel.querySelectorAll<HTMLCanvasElement>('[data-recruit]')) {
    const id = canvas.dataset.recruit;
    const recruit = id === 'sample' ? desk.crew[0] : desk.crew.find(({ serial }) => serial === Number(id));
    if (!recruit || !recruit.faction || recruit.seed === undefined) {
      canvas.hidden = true;
      continue;
    }
    const { seed, faction, bionics = [], points = 0, serial } = recruit;
    const worn = dressFor(kit, serial);
    const dress =
      id === 'sample' ? { outfit: true, headgear: worn?.headgear ?? 0, ...(union && { sigil: union.sigil }) } : worn;
    void drawStarfarer(canvas, { seed, faction, bionics, points, ...(dress && { uniform: dress }) }, 'body').catch(
      () => {
        canvas.hidden = true;
      },
    );
  }
  const guns = panel.querySelectorAll<HTMLElement>('[data-reforge]');
  if (guns.length)
    void fetchCatalog()
      .then((book) => {
        for (const item of guns) {
          if (!item.isConnected) continue;
          const gun = reforge(item.dataset.reforge as Gear, me.foundry);
          if (!gun) continue;
          const name = book.founders[gun.foundry].arms[Math.floor(gun.variant / 2)]!;
          item.style.backgroundImage = mountedPicture(book, name, gun);
          item.title = name;
        }
      })
      .catch(() => {
        for (const item of guns) item.title = 'Armory image unavailable';
      });
}
