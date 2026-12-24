import { liveryOf, liveryCode, splitLivery } from '../platform/liveries.ts';
import { portableItems } from './itemInspection.ts';
import { inspect, itemInspector } from './inspect.ts';
import { reading, fill } from './settingsPanel.ts';
import {
  socialActions,
  socialGroups,
  playerById,
  soloRoster,
  socialMore,
  socialOptions,
  type SocialSnapshot,
  type SocialAction,
  type SocialHost,
} from '../platform/social.ts';
import { actionWords, equippedRoster, groupHeading, groupList, playerDetails } from './socialPanel.ts';
import { commanderTitles, noTitle, type TitleList } from '../platform/commanderCareer.ts';
import { bannerIds, bannerChoice, design, fabric, type BannerBook } from './commanderBanner.ts';
import { options, style } from '../../../shared/crew/look.ts';
import { pieceNote } from './commanderWardrobe.ts';
import { faces } from '../platform/fonts.ts';
import { starfarerRecord, type Starfarer } from '../../../shared/crew/starfarer.ts';
import type { Readings } from './starfarerCard.ts';
import { drawStarfarer, drawCommanderFace } from './starfarerArt.ts';
import { relayCard, type Snapshot } from './starfarerRelay.ts';
import { hullLettering, NAME_LIMIT, vesselError, nextVessel } from '../platform/vesselName.ts';
import type { Look, Menu } from '../platform/messages.ts';
import type { Piece } from '../platform/wardrobe.ts';
import type { Menus } from './menu.ts';
import * as forms from './menuText.ts';
import { openRefit } from './vesselRefit.ts';

/** A portrait whose art failed to load stays blank: the game plays on, and the page reports no fault for it. */
const blank = () => undefined;

/** One selector's control: its arrows and swatches move `config[key]` through `list`; `shown` shows what it chose,
 *  each time, and `changed` tells the game, each time the player changes it. The update it does, to call again. */
function choose(
  menus: Menus,
  key: string,
  list: readonly string[],
  config: Record<string, number>,
  shown: () => void,
  changed: () => void,
): (told?: boolean) => void {
  const picks = forms.picksOf(key);
  const update = (told = true) => {
    const chosen = config[key] ?? 0;
    menus.part('v' + key).textContent = list[chosen] ?? '';
    if (picks)
      for (let j = 0; j < picks.length; j++)
        menus.part('pick-' + key + j).setAttribute('aria-pressed', String(j === chosen));
    shown();
    if (told) changed();
  };
  for (const step of [-1, 1])
    menus.click((step === 1 ? 'r' : 'l') + key, () => {
      config[key] = ((config[key] ?? 0) + step + list.length) % list.length;
      update();
    });
  if (picks)
    for (let j = 0; j < picks.length; j++)
      menus.click('pick-' + key + j, () => {
        config[key] = j;
        update();
      });
  update(false);
  return update;
}

/** Always offer a first name and alternatives for players using a pad without a keyboard. */
export function openCommission(menus: Menus, menu: Extract<Menu, { kind: 'commission' }>): void {
  menus.panel.innerHTML = forms.commissionCard(menu.recruit, menu.orbit);
  const input = menus.part<HTMLInputElement>('hullName');
  const registry = menus.part<HTMLFormElement>('registry');
  const { color, pattern } = splitLivery(menu.livery);
  const config = { livery: color, pattern };
  const code = () => liveryCode(config.livery, config.pattern);
  let pending: ReturnType<typeof setTimeout> | undefined;
  let modules = menu.orbit?.modules ?? 0;
  const tell = () => {
    clearTimeout(pending);
    if (input.isConnected)
      menus.choose({ kind: 'livery', livery: code(), vessel: hullLettering(input.value), modules });
  };
  const tint = () => {
    const { paint, stripe } = liveryOf(code());
    registry.style.setProperty('--hull', paint);
    registry.style.setProperty('--trim', stripe);
  };
  choose(menus, 'livery', forms.paintNames, config, tint, tell);
  choose(menus, 'pattern', forms.patternNames, config, blank, tell);
  const update = () => {
    menus.part('counter').textContent = input.value.length + ' / ' + NAME_LIMIT;
    menus.part('err').textContent = '';
    input.removeAttribute('aria-invalid');
  };
  input.value = menu.name;
  update();
  tell();
  input.oninput = () => {
    update();
    clearTimeout(pending);
    pending = setTimeout(tell, 150);
  };
  menus.click('suggest', () => {
    input.value = nextVessel(input.value);
    update();
    tell();
  });
  registry.onsubmit = (event) => {
    event.preventDefault();
    const name = hullLettering(input.value);
    const error = vesselError(name);
    if (error) {
      menus.part('err').textContent = error;
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    clearTimeout(pending);
    menus.choose({ kind: 'commission', name, livery: code() });
  };
  if (!menu.orbit) return;
  menus.click('cancel', () => {
    clearTimeout(pending);
    menus.choose({ kind: 'resume' });
  });
  openRefit(menus, menu.orbit, (fitted) => {
    modules = fitted;
    tell();
  });
}

export function openCreate(menus: Menus, menu: Extract<Menu, { kind: 'create' }>): void {
  menus.panel.innerHTML = forms.createCard(menu.options, menu.vesselName);
  menus.part('callsign').textContent = menu.alias;
  const look: Record<string, number> = { ...menu.look };
  const original = { ...look };
  let facing = 0;
  const rotate = (direction: -1 | 0 | 1) => {
    const views = ['Front', 'Front R', 'Right', 'Rear R', 'Rear', 'Rear L', 'Left', 'Front L'];
    facing = direction === 0 ? 0 : (facing + direction + views.length) % views.length;
    menus.part('heading').textContent = views[facing]!;
    menus.choose({ kind: 'turnCommander', direction });
  };
  menus.click('turnLeft', () => rotate(-1));
  menus.click('turnRight', () => rotate(1));
  const told = () => menus.choose({ kind: 'look', look: { ...look } });
  const redraw = forms
    .features(menu.options)
    .map(([key, list]) => choose(menus, key, list, look, () => menus.drawPortrait(), told));
  menus.click('undoLook', () => {
    Object.assign(look, original);
    rotate(0);
    for (const update of redraw) update(false);
    told();
  });
  menus.click('go', () => menus.choose({ kind: 'confirmLook' }));
  menus.drawPortrait();
}

/** Only legacy profiles still receive a weapon through the field record. */
export function openHistory(menus: Menus, menu: Extract<Menu, { kind: 'history' }>): void {
  menus.panel.innerHTML = forms.historyCard(menu.vesselName);
  menus.part('callsign').textContent = menu.alias;
  const history: Record<string, number> = { origin: menu.origin, path: menu.path };
  const showMemory = () => {
    const path = history['path'] ?? 0;
    menus.part('memory').textContent = forms.memoryOf({ origin: history['origin'] ?? 0, path });
    if (!menu.issue) return;
    const gun = menu.issue[path];
    menus.part('issued').textContent = gun?.name ?? 'Random issue';
    const glyph = menus.part('starterIcon');
    glyph.hidden = !gun;
    if (gun) glyph.style.setProperty('--gun', String(gun.icon));
  };
  const told = () => menus.choose({ kind: 'history', origin: history['origin'] ?? 0, path: history['path'] ?? 0 });
  choose(menus, 'origin', forms.originList, history, showMemory, told);
  choose(menus, 'path', forms.historyList, history, showMemory, told);
  menus.click('editLook', () => menus.choose({ kind: 'editLook' }));
  menus.click('go', () => menus.choose({ kind: 'confirmHistory' }));
  menus.drawPortrait();
}

/** All inspection dialogs keep the mission paused and return focus to the opener. */
export type Actions = {
  resume: () => void;
  show: (tool: 'pause', page: HTMLElement) => void;
};

function wireBanners(root: HTMLElement, book?: BannerBook) {
  const keys = root.querySelectorAll<HTMLButtonElement>('[data-glyph]');
  for (const btn of keys)
    btn.onclick = () => {
      const id = Number(btn.dataset['glyph']);
      if (!book?.equip || !bannerIds(book.earned).has(id) || bannerChoice(book) === id) return;
      book.equip(id);
      const active = bannerChoice(book);
      for (const panel of root.querySelectorAll('header .pFabric, .ccSample .pFabric'))
        panel.outerHTML = fabric(active);
      root.querySelector('#ccSelected')!.textContent = design(active).name;
      for (const key of keys) key.setAttribute('aria-pressed', String(Number(key.dataset['glyph']) === active));
    };
}

/** Clothes the player picks on the ID: to wear, or only to see on the figure (`trying`). */
type Dress = (outfit: number, headset: number, trying: boolean) => void;

/** The ID's three slots, each opening its own rack, and the titles. */
function wireSlots(root: HTMLElement, changed: () => void, titles?: TitleList) {
  const slots = root.querySelectorAll<HTMLButtonElement>('[data-slot]');
  for (const slot of slots)
    slot.onclick = () => {
      for (const other of slots) other.setAttribute('aria-pressed', String(other === slot));
      for (const rack of root.querySelectorAll<HTMLElement>('[data-rack]'))
        rack.inert = rack.dataset['rack'] !== slot.dataset['slot'];
      changed();
    };
  const names = root.querySelectorAll<HTMLButtonElement>('[data-title]');
  for (const button of names)
    button.onclick = () => {
      titles?.select(Number(button.dataset['title']));
      const current = titles?.current ?? noTitle;
      const label = commanderTitles[current]!;
      for (const other of names) other.setAttribute('aria-pressed', String(Number(other.dataset['title']) === current));
      root.querySelector('[data-value="title"]')!.textContent = label;
      for (const target of root.querySelectorAll('[data-commander-title]'))
        target.textContent = current === noTitle ? 'Commander' : label;
    };
}

/** The outfits and headwear: one they have is worn, and one they do not is only tried on, until another is picked or
 *  the ID closes. Returns what puts the figure back in what is worn. */
function wireWardrobe(root: HTMLElement, look: Look, dress?: Dress) {
  const worn = style(look);
  const tiles = root.querySelectorAll<HTMLButtonElement>('[data-wear]');
  const pieceOf = ({ dataset }: HTMLElement) =>
    ({ piece: dataset['wear'] === 'outfit' ? 'outfit' : 'headset', id: Number(dataset['piece']) }) as const;
  const faces = () => {
    const drawn = { ...look, outfit: worn.outfit, headset: worn.headset };
    for (const target of root.querySelectorAll<HTMLCanvasElement>('[data-command-face]'))
      drawCommanderFace(target, drawn).catch(blank);
    for (const tile of tiles) {
      const { piece, id } = pieceOf(tile);
      drawCommanderFace(tile.querySelector('canvas')!, { ...drawn, [piece]: id }).catch(blank);
    }
  };
  const show = (shown: Readonly<Record<Piece, number>>) => {
    for (const tile of tiles) {
      const { piece, id } = pieceOf(tile);
      tile.setAttribute('aria-pressed', String(shown[piece] === id));
      tile.toggleAttribute('data-worn', worn[piece] === id);
      if (shown[piece] !== id) continue;
      root.querySelector(`[data-note="${piece}"]`)!.innerHTML = pieceNote(piece, id, worn[piece] === id);
      root.querySelector(`[data-value="${piece}"]`)!.textContent = options[piece][worn[piece]]!;
    }
  };
  let trying = false;
  const undress = () => {
    if (!trying) return;
    trying = false;
    show(worn);
    dress?.(worn.outfit, worn.headset, true);
  };
  for (const tile of tiles)
    tile.onclick = () => {
      const { piece, id } = pieceOf(tile);
      if (worn[piece] === id) return undress();
      trying = 'locked' in tile.dataset;
      if (!trying) worn[piece] = id;
      const shown = { ...worn, [piece]: id };
      show(shown);
      dress?.(shown.outfit, shown.headset, trying);
      if (!trying) faces();
    };
  faces();
  root.querySelector('#ccCard')?.addEventListener('close', undress);
  return undress;
}

export function wireCommander(root: HTMLElement, look?: Look, book?: BannerBook, titles?: TitleList, dress?: Dress) {
  wireBanners(root, book);
  wireSlots(root, look ? wireWardrobe(root, look, dress) : blank, titles);
  if (root.querySelector('#ccOpen')) inspect(root, '#cc', '.ccProfile .pHead');
  if (root.querySelector('#ccLogOpen')) inspect(root, '#ccLog', '.ccLatest');
}

export function wireTags(root: HTMLElement) {
  inspect(root, '#pTags');
  return root.querySelector<HTMLButtonElement>('#pTagsOpen')!;
}

export function wireWeapon(root: HTMLElement) {
  return inspect(root, '#sfGun', '.sfKit .sfRack');
}

export function wireStarfarer(root: HTMLElement, person: Starfarer, run: Readings) {
  for (const canvas of root.querySelectorAll<HTMLCanvasElement>('[data-star]'))
    drawStarfarer(canvas, person, canvas.dataset['star'] === 'body' ? 'body' : 'portrait', run).catch(blank);
  return inspect(root, '#sf', '.sfProfile .pDock,.sfProfile .pHead');
}

/** Keep the track, spoken value and readout together, including pad changes. */
export function updateSetting(control: HTMLInputElement) {
  if (control.type !== 'range' || control.dataset['unit'] === undefined) return;
  const amount = reading(control.valueAsNumber, control.dataset['unit']);
  control.style.setProperty('--fill', fill(control.valueAsNumber, Number(control.min), Number(control.max)));
  control.setAttribute('aria-valuetext', amount);
  control.parentElement!.querySelector('output')!.textContent = amount;
}
export function wireSettings(section: HTMLElement) {
  const buttons = Array.from(section.querySelectorAll<HTMLButtonElement>('button[data-category]'));
  const pages = Array.from(section.querySelectorAll<HTMLElement>('[data-settings]'));
  const show = (active: HTMLButtonElement) => {
    const category = active.dataset['category']!;
    section.dataset['category'] = category;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button === active));
    for (const panel of pages) panel.hidden = panel.dataset['settings'] !== category;
  };
  for (const button of buttons) button.onclick = () => show(button);
  if (buttons.length)
    show(buttons.find((btn) => btn.dataset['category'] === section.dataset['category']) ?? buttons[0]!);
  for (const slider of section.querySelectorAll<HTMLInputElement>('input[type=range]'))
    slider.addEventListener('input', () => updateSetting(slider));
}

// An open card follows a specific account across roster refreshes, never an
// index. The original button may have moved by the time the dialog closes.
export function wireSocial(
  root: HTMLElement,
  host: SocialHost | undefined,
  fallback: SocialSnapshot,
  banner?: BannerBook,
  titles?: TitleList,
) {
  const page = root.querySelector<HTMLElement>('#pauseView2')!;
  const box = root.querySelector<HTMLElement>('#soBody')!;
  const tab = root.querySelector<HTMLButtonElement>('#pauseTab2')!;
  let selected = '',
    group = '',
    message = '',
    disposed = false;
  let binding: string | undefined;
  const pending = new Map<string, SocialAction>();
  const joining = () => [...pending.values()].includes('join');
  /** Something can be asked of others: the game is online, and the player's account is named. */
  const connected = () => !!host?.act && current.account === 'named';
  let current = read();
  const form = page.querySelector<HTMLFormElement>('.soAdd')!;
  const field = form.querySelector<HTMLInputElement>('input')!;
  const added = form.querySelector<HTMLElement>('[role=status]')!;
  // Not `:focus-within`, which the menu does not match while a card is open over it.
  const panelFocus = () => root.querySelector<HTMLElement>(':focus');
  function read() {
    try {
      const entry = host?.snapshot() ?? fallback;
      // A new sign-in cannot inherit another account's open card.
      if (!entry.selfId || (binding && binding !== entry.selfId)) throw new Error('Owner changed');
      const view = equippedRoster(entry, banner, titles);
      binding = entry.selfId;
      return view;
    } catch {
      selected = '';
      return equippedRoster(fallback, banner, titles);
    }
  }
  const find = (id: string, column: string) =>
    Array.from(page.querySelectorAll<HTMLButtonElement>('button[data-player]')).find(
      (btn) => btn.dataset['player'] === id && btn.closest<HTMLElement>('[data-group]')?.dataset['group'] === column,
    );
  const dialog = inspect(root, '#so', undefined, () => find(selected, group) ?? tab);
  const close = root.querySelector<HTMLButtonElement>('#soClose')!;
  const updateCard = () => {
    const prior = panelFocus()?.dataset['socialAction'];
    box.innerHTML = playerDetails(current, selected, connected(), pending.get(selected) ?? null, message, joining());
    if (dialog.open && prior) {
      const same = Array.from(box.querySelectorAll<HTMLButtonElement>('button:enabled')).find(
        (btn) => btn.dataset['socialAction'] === prior,
      );
      (same ?? close).focus({ preventScroll: true });
    }
  };
  const refresh = () => {
    if (disposed) return;
    const waits = read().friends.filter((person) => person.asking || person.inviting).length;
    tab.toggleAttribute('data-waits', waits > 0);
    tab.setAttribute('aria-label', waits ? `Social, ${waits} waiting for your answer` : 'Social');
    if (page.hidden) return;
    const prior = panelFocus(),
      focusId = prior?.dataset['player'];
    const column = prior?.closest<HTMLElement>('[data-group]')?.dataset['group'];
    current = read();
    form.hidden = !connected();
    for (const key of socialGroups) {
      const section = page.querySelector<HTMLElement>('[data-group="' + key + '"]')!;
      const list = section.querySelector<HTMLElement>('.soList')!;
      const scroll = list.scrollTop;
      section.querySelector<HTMLElement>('.soHeading')!.innerHTML = groupHeading(current, key);
      list.innerHTML = groupList(current, key);
      list.scrollTop = scroll;
    }
    if (dialog.open && !selected) dialog.close();
    else if (dialog.open) updateCard();
    else if (focusId && column) (find(focusId, column) ?? tab).focus({ preventScroll: true });
  };
  page.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-player]');
    if (!button || page.hidden || dialog.open || disposed) return;
    const id = button.dataset['player']!;
    current = read();
    if (!id || id === current.selfId || !playerById(current, id)) {
      refresh();
      return;
    }
    group = button.closest<HTMLElement>('[data-group]')!.dataset['group']!;
    selected = id;
    message = '';
    updateCard();
    dialog.showModal();
    dialog.scrollTop = 0;
    close.focus({ preventScroll: true });
  });
  /** Null once done, else why not, in words. */
  const ask = async (action: SocialAction, id: string): Promise<string | null> => {
    try {
      const result = await host!.act!(action, id);
      return result.ok ? null : result.reason || 'Unable to complete this action.';
    } catch {
      return 'Connection lost. Please try again.';
    }
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = field.value.trim();
    const send = form.querySelector('button')!;
    if (!name || send.disabled) return;
    send.disabled = true;
    added.textContent = '';
    void ask('request', `@${name}`).then((why) => {
      send.disabled = false;
      const friend = read().friends.find((person) => person.name.toLowerCase() === name.toLowerCase());
      added.textContent = why ?? (friend?.friend ? `${friend.name} is your friend now.` : 'Friend request sent.');
      if (why === null) field.value = '';
    });
  });
  const perform = async (action: SocialAction) => {
    if (disposed || !dialog.open || pending.has(selected) || (action === 'join' && joining()) || !host?.act) return;
    const id = selected;
    current = read();
    const main = action === 'accept' ? 'invite' : socialActions.find((each) => each === action);
    if (
      id !== selected ||
      (main ? socialOptions(current, id, true)[main] : !socialMore(current, id).includes(action))
    ) {
      message = '';
      refresh();
      return;
    }
    pending.set(id, action);
    message = '';
    updateCard();
    const [, done] = actionWords(playerById(current, id), action);
    const why = await ask(action, id);
    if (disposed) return;
    pending.delete(id);
    if (selected === id) message = why ?? done;
    refresh();
    // One declined or removed may be on no list any more, and has nothing left to show.
    const gone = why === null && !playerById(current, id);
    if (((why === null && action === 'join') || gone) && selected === id && dialog.open) {
      selected = group = '';
      dialog.close();
      page.scrollTop = 0;
      page.querySelector<HTMLElement>('[data-group="game"] .soList')!.scrollTop = 0;
    }
  };
  box.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-social-action]');
    // Only `playerDetails` writes these.
    if (btn && !btn.disabled) void perform(btn.dataset['socialAction'] as SocialAction);
  });
  const unsubscribe = host?.subscribe?.(refresh);
  refresh();
  return {
    refresh,
    dispose: () => {
      disposed = true;
      unsubscribe?.();
    },
  };
}

let registered = false;
/** Mount the pause panel in the portable field frame without changing the underlying game's keys or styles. */
export function openStarfarer(host: HTMLElement, data: Snapshot, actions: Actions): () => void {
  const person = starfarerRecord(data.soldier, data.commander, data.sources);
  if (!person) throw new Error('Unavailable deployment record');
  if (!registered) {
    for (const face of faces()) document.fonts.add(face);
    registered = true;
  }
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = relayCard(person, data, matchMedia('(pointer:coarse)').matches);
  const panel = root.querySelector<HTMLElement>('#panel')!;
  for (const icon of root.querySelectorAll<HTMLImageElement>('[data-weapon-art]')) icon.src = data.weaponIcon;
  const open = (id: string, act: () => void) => {
    const btn = root.querySelector<HTMLButtonElement>(id)!;
    btn.onclick = act;
    return btn;
  };
  const resume = open('#continue', actions.resume);
  wireStarfarer(panel, person, data);
  if (data.inspection) wireWeapon(panel);
  if (panel.querySelector('#sfItemCard')) {
    const openItem = itemInspector(panel);
    const items = portableItems(person, data.med, data.frags);
    for (const slot of panel.querySelectorAll<HTMLButtonElement>('[data-inspect-item]')) {
      const reading = items[Number(slot.dataset['inspectItem'])];
      if (reading) slot.onclick = () => openItem(reading, slot);
    }
  }
  for (const name of panel.querySelectorAll('[data-alias]')) name.textContent = data.commander;
  const command = data.command;
  wireCommander(panel, command?.profile?.look, command?.banner, command?.titles);
  const roster = wireSocial(
    panel,
    data.social,
    soloRoster(data.commander, 'mission', 'Raum Relay'),
    command?.banner,
    command?.titles,
  );
  const actor = panel.querySelector<HTMLCanvasElement>('#commanderActor');
  if (actor && command?.drawActor) {
    const draw = command.drawActor;
    draw(actor, 0);
    open('#turnCrewPrev', () => draw(actor, -1));
    open('#turnCrewNext', () => draw(actor, 1));
  }
  const routes = ['starfarer', 'commander', 'social', 'pause'] as const;
  const tabs = Array.from(panel.querySelectorAll<HTMLButtonElement>('nav .pTab'), (button, index) => ({
    button,
    page: panel.querySelector<HTMLElement>('#pauseView' + index)!,
  }));
  let active = 0;
  const select = (next: number) => {
    active = (next + tabs.length) % tabs.length;
    const { button, page } = tabs[active]!;
    const route = routes[active]!;
    panel.dataset['view'] = route;
    for (const item of tabs) {
      item.page.hidden = item.page !== page;
      if (item.page === page) item.button.setAttribute('aria-current', 'page');
      else {
        item.button.removeAttribute('aria-current');
        if (item.page.id === 'pauseView3') item.page.replaceChildren();
      }
    }
    if (route === 'social') roster.refresh();
    if (route === 'pause') actions.show(route, page);
    button.focus({ preventScroll: true });
  };
  tabs.forEach(({ button }, index) => {
    button.onclick = () => select(index);
  });
  const currentDialog = () => panel.querySelector<HTMLDialogElement>('dialog[open]');
  panel.onkeydown = (event) => {
    event.stopPropagation();
    if (currentDialog()) return;
    if (
      ['q', 'e'].includes(event.key.toLowerCase()) ||
      (['ArrowLeft', 'ArrowRight'].includes(event.key) && tabs.some((tab) => tab.button === event.target))
    ) {
      event.preventDefault();
      if (!event.repeat) select(active + (['q', 'arrowleft'].includes(event.key.toLowerCase()) ? -1 : 1));
      return;
    }
    if (['Escape', 'i', 'I', 'p', 'P'].includes(event.key)) {
      event.preventDefault();
      if (!event.repeat) actions.resume();
    } else if (event.key === 'Tab') {
      const page = tabs[active]!.page;
      const controls = page.querySelectorAll<HTMLElement>('button:enabled,input:enabled,summary');
      const visible = Array.from(controls).filter((item) => !item.closest('[hidden]'));
      const last = visible.at(-1) ?? page;
      if ((event.shiftKey && root.activeElement === resume) || (!event.shiftKey && root.activeElement === last)) {
        event.preventDefault();
        (event.shiftKey ? last : resume).focus();
      }
    }
  };
  resume.focus({ preventScroll: true });
  return () => {
    roster.dispose();
    currentDialog()?.close();
    panel.onkeydown = null;
  };
}
