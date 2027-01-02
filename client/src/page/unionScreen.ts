import type { Paint } from '../platform/inspection.ts';
import { profilePictures } from './socialControls.ts';
import { memberDisplay } from './inspectionView.ts';
import type { UnionChoice, UnionSaid, HullPortrait } from '../platform/union.ts';
import { updateUnionTags } from '../platform/unionTags.ts';
import type { Pad } from '../platform/input.ts';
import type { PanelCue } from './panelSound.ts';
import { arrive, fadingControl, removeAfterClose } from './pageMotion.ts';
import { dismissInspection, REACHED, restoreInspection, showInspection } from './inspect.ts';
import { closeCaption } from './starfarerCard.ts';
import { marketMark } from './marketArt.ts';
import { ChatPad } from './chatPad.ts';
import { nearest } from './briefingFocus.ts';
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
import { frigate, builder } from './unionFrigate.ts';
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
  Build: builder,
  Market: market,
  Equipment: equipment,
};
const firstTab = {
  layout: 'Build',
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
  const exit = desk.button(closeCaption, close, { css: 'uhQuit', label: 'Close Union services' });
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
 <div class="uhBalance"><small>Credits</small><b>${metric(me.credits)}</b></div>
 <div class="uhBalance"><small>Writs</small><em>${metric(me.writs)}</em></div>${exit}</header>
 <nav data-scroll="nav" aria-label="Union services">${nav}</nav>
 <div class="uhPage" data-scroll="page">${sheets[desk.tab](desk)}</div>
 <footer><span role="status" class="${desk.failed ? 'uhAlert' : ''}">${text(status) || 'Union registry · ' + location}</span>
 ${desk.failed ? desk.button('Refresh', retry) : ''}${me.aboard && desk.place !== 'equipment' ? desk.action('Disembark', { type: 'exit' }) : ''}</footer></div>
 ${
   confirm
     ? `<div class="uhCurtain"><section role="alertdialog" aria-modal="true" aria-labelledby="uhPrompt"><h2>Unionmaster</h2>
 <p id="uhPrompt">${desk.confirmationText(confirm.message)}</p><div class="uhActions">
 ${desk.button('Cancel', () => (desk.confirm = undefined), { css: 'uhCancel' })}
 ${desk.button('Confirm', () => desk.send(confirm.action), { css: 'uhPrimary' })}</div></section></div>`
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

// Row order changes with every arrival. Never bind keyboard focus to the ordinal
// of a command, especially a dismissal or transfer with the same label on each row.
const stops = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>(REACHED + ',input:enabled')].filter(
    (item) => item.offsetWidth && !fadingControl(item),
  );
function focusKey(item: Element | null) {
  if (!(item instanceof HTMLElement) || !item.matches('button,input')) return '';
  const scope = item.closest<HTMLElement>('[data-scope]')?.dataset.scope ?? (item.closest('nav') ? 'tabs' : '');
  const name = item.dataset.model ?? item.getAttribute('aria-label') ?? item.textContent ?? '';
  return scope + ':' + name.split(' · ')[0];
}
function readPage(root: HTMLElement, direction: number) {
  const active = document.activeElement?.closest<HTMLElement>('.uhLayers,.fxGrid,.cgScroll,.fxWardrobe');
  const pane =
    root.querySelector<HTMLElement>('.uhCurtain') ??
    (active && active.scrollHeight > active.clientHeight
      ? active
      : [...root.querySelectorAll<HTMLElement>('.uhPage,.fxRead')].at(-1));
  if (pane) pane.scrollTop += direction * pane.clientHeight * 0.72;
}

export function unionScreen(
  choose: (choice: UnionChoice) => void,
  sound: (cue: PanelCue) => void,
  focus: (active: boolean) => void,
  spatial = true,
  paint?: Paint,
) {
  const pictures = profilePictures(paint);
  let desk = new Desk();
  let root: HTMLDialogElement | undefined;
  let listeners: AbortController | undefined;
  let model: HullPortrait | undefined;
  let coat: ImageData | undefined;
  let fitting = false;
  let lastDraft: string | undefined;
  let page: Tab | undefined;
  let wasPrompt = false;
  let previous: HTMLButtonElement | null = null;
  let promptOpener = '',
    deckOpener = '';
  const scroll = new Map<string, [number, number]>();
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
  function render(typing = false, trigger?: HTMLElement) {
    const content = root?.querySelector<HTMLElement>('.uhContent');
    if (!content) return;
    const current = trigger ?? document.activeElement;
    const editing = current instanceof HTMLInputElement && content.contains(current) ? current : null;
    const key = focusKey(current);
    for (const element of content.querySelectorAll<HTMLElement>('[data-scroll]'))
      scroll.set(element.dataset.scroll!, [element.scrollLeft, element.scrollTop]);
    const output = body(desk, close, retry);
    const draft = draftAt(desk);
    const next = JSON.stringify(draft);
    if (next !== lastDraft) {
      lastDraft = next;
      choose({ kind: 'union', action: 'preview', ...(draft && { draft }) });
    }
    const changing = fitting !== !!draft;
    fitting = !!draft;
    root!.toggleAttribute('data-fitting', fitting && !desk.confirm);
    const changed = page !== desk.tab;
    if (changed) for (const name of scroll.keys()) if (name !== 'nav') scroll.delete(name);
    if (changing && fitting) deckOpener = key;
    if (desk.confirm && !wasPrompt) promptOpener = key;
    const patching = typing && !changed && !changing && !desk.confirm && editing;
    if (patching) {
      const fresh = document.createElement('div');
      fresh.innerHTML = output;
      patch(content, fresh, patching);
    } else content.innerHTML = output;
    if (desk.view && (desk.tab === 'Equipment' || desk.tab === 'Market')) fitGear(content, desk, coat);
    const union = desk.view?.union,
      person = union?.roster.find((row) => row.id === desk.inspectedMember);
    pictures.show(content, person?.id ?? '', person && union ? memberDisplay(person, union) : undefined);
    const canvas = content.querySelector<HTMLCanvasElement>('[data-paint]');
    if (model && canvas && model.foundry === desk.view?.union?.foundry)
      printHull(canvas, model, Number(canvas.dataset.paint));
    const button = (selector: string) => content.querySelector<HTMLElement>(selector);
    for (const element of content.querySelectorAll<HTMLElement>('[data-scroll]')) {
      const saved = scroll.get(element.dataset.scroll!);
      if (saved) [element.scrollLeft, element.scrollTop] = saved;
    }
    for (const group of content.querySelectorAll<HTMLElement>('[data-scope]')) {
      const subject = group.querySelector('h2,h3,b,strong') ?? group.children[0];
      if (!subject?.textContent) continue;
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', subject.textContent);
    }
    if (!patching) {
      const wanted = changed ? '' : wasPrompt && !desk.confirm ? promptOpener : changing && !fitting ? deckOpener : key;
      const same = wanted && stops(content).find((item) => focusKey(item) === wanted);
      const target = desk.confirm
        ? (wasPrompt && same) || button('.uhCancel')
        : same || (fitting ? button('.uhTray button') : (button('nav [aria-pressed=true]') ?? button('.uhQuit')));
      target?.focus({ preventScroll: true });
      if (trigger?.matches('.uhInspect')) button('.uhMember')?.scrollIntoView({ block: 'nearest' });
      if (changed || changing || wasPrompt !== !!desk.confirm)
        target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    if (page && changed && !desk.confirm) {
      const next = button('.uhPage');
      if (next) arrive(next, true);
    }
    wasPrompt = !!desk.confirm;
    page = desk.tab;
  }
  function enter() {
    document.getElementById('unionHall')?.remove();
    root = document.createElement('dialog');
    root.id = 'unionHall';
    root.setAttribute('aria-label', 'Union services');
    const style = document.createElement('style');
    style.textContent = unionStyle + arrangeStyle;
    const content = document.createElement('div');
    content.className = 'uhContent';
    root.append(style, content);
    (document.getElementById('stage') ?? document.body).append(root);
    previous = document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
    listeners = new AbortController();
    const options = { signal: listeners.signal };
    root.addEventListener('pointerdown', () => root?.removeAttribute('data-pad'), options);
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
        if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
        root!.removeAttribute('data-pad');
        const { key } = event;
        const field = event.target instanceof HTMLInputElement;
        if (key === 'Escape' || (!field && (dismissInspection(key) || key === 'Backspace'))) {
          event.preventDefault();
          if (!event.repeat) back();
        } else if (key === 'Tab') {
          event.preventDefault();
          traverse(root!, event.shiftKey ? -1 : 1, false, true);
        } else if (field) return;
        else if (key === 'PageDown' || key === 'PageUp') {
          event.preventDefault();
          readPage(root!, key === 'PageDown' ? 1 : -1);
        } else if (event.repeat && (key === 'Enter' || key === ' ')) event.preventDefault();
        else if (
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
        } else if (key.startsWith('Arrow')) {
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
        const key = target.dataset.model;
        if (key !== 'query' && key !== 'name' && key !== 'code' && key !== 'tag' && key !== 'pledge') return;
        desk[key] = target.value;
        if (key === 'query') desk.page = 0;
        render(true);
      },
      options,
    );
    root.addEventListener(
      'click',
      (event) => {
        if (!(event.target instanceof Element)) return;
        if (event.target.matches('.uhCurtain')) return back();
        if (event.target === root) {
          const box = event.target.getBoundingClientRect();
          if (
            event.clientX < box.left ||
            event.clientX > box.right ||
            event.clientY < box.top ||
            event.clientY > box.bottom
          )
            back();
          return;
        }
        const button = event.target.closest<HTMLButtonElement>('button[data-act]');
        if (!button || button.disabled || fadingControl(button)) return;
        const invoke = desk.keys[Number(button.dataset.act)];
        if (invoke) {
          sound('menu.move');
          invoke();
          render(false, button);
        }
      },
      options,
    );
    showInspection(root);
    gate.capture();
    focus(true);
    sound('menu.open');
    arrive(content, true);
  }
  function show(said: UnionSaid) {
    if (said.tags) updateUnionTags(said.tags);
    if (said.model) model = said.model;
    if (said.uniform) coat = said.uniform;
    else if (!said.place || (said.view && !said.view.union)) coat = undefined;
    if (!said.place) {
      if (root) {
        pictures.clear();
        listeners?.abort();
        listeners = undefined;
        root.removeAttribute('data-fitting');
        root.close();
        removeAfterClose(root);
        scroll.clear();
        promptOpener = deckOpener = '';
        root = undefined;
        page = undefined;
        lastDraft = undefined;
        restoreInspection(previous);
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
      if (direction || held.some((down, index) => down && !buttons[index])) root.setAttribute('data-pad', '');
      if (tap(1) || tap(9)) back();
      else if (tap(6) || tap(7)) readPage(root, tap(6) ? -1 : 1);
      else if (tap(0)) {
        const active = document.activeElement;
        if (active instanceof HTMLElement && root.contains(active) && !fadingControl(active)) active.click();
      } else if (tap(12) || tap(14)) traverse(root, -1, !!tap(12));
      else if (tap(13) || tap(15)) traverse(root, 1, !!tap(13));
      else if (fitting && !desk.confirm && (direction || tap(2))) {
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
// Across a grid, up and down take the tile that stands nearest: a deck has an aisle, a wide tile fills two columns and
// a short line leaves a gap. With no tile further on, they leave the grid, as Tab always does.
function traverse(root: HTMLElement, step: number, vertical: boolean, tab = false) {
  const nodes = stops(root);
  if (!nodes.length) return;
  const current = document.activeElement as HTMLElement;
  const index = nodes.indexOf(current);
  let next = index < 0 ? (step < 0 ? nodes.length - 1 : 0) : index + step;
  const grid = (tab || vertical) && current?.closest('.uhDeck,.uhInventory,.uhChoices,.fxTypes,.fxGrid,.cgGrid');
  if (tab && grid) {
    while (nodes[next] && grid.contains(nodes[next]!)) next += step;
  } else if (vertical && step > 0 && current?.closest('nav')) {
    const content = root.querySelector<HTMLElement>('.uhPage button:enabled,.uhPage input');
    if (content) next = nodes.indexOf(content);
  } else if (grid) {
    const cells = nodes.filter((node) => grid.contains(node));
    const tile = nearest(cells, current, [0, step]);
    next = nodes.indexOf(tile ?? cells.at(step < 0 ? 0 : -1)!) + (tile ? 0 : step);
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
