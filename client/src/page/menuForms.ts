import { reading, fill } from './settingsPanel.ts';
// The Hollow Orbit's field records, as ChatGPT built them (`src/interface.js`): registration and its policies,
// character creation, the commander's history and the Starfarer's service record.
import {
  socialActions,
  socialGroups,
  playerById,
  soloRoster,
  socialOptions,
  type SocialView,
  type SocialSnapshot,
  type SocialAction,
  type SocialHost,
} from '../platform/social.ts';
import { equippedRoster, groupHeading, groupList, playerDetails } from './socialPanel.ts';
import { commanderTitles, noTitle, type TitleList } from '../platform/commanderCareer.ts';
import { bannerIds, bannerChoice, design, fabric, type BannerBook } from './commanderBanner.ts';
import { options, style } from '../platform/portrait/look.ts';
import { nextPiece } from './commanderWardrobe.ts';
import { faces } from '../platform/fonts.ts';
import { starfarerRecord, type Starfarer } from '../platform/starfarer.ts';
import type { Readings } from './starfarerCard.ts';
import { drawStarfarer, drawCommanderFace } from './starfarerArt.ts';
import { relayCard, type Snapshot } from './starfarerRelay.ts';
import type { Look, Menu } from '../platform/messages.ts';
import type { Menus } from './menu.ts';
import {
  accountCard,
  ALIAS,
  ALIAS_REFUSED,
  localPilotCard,
  createCard,
  entryRefusal,
  features,
  historyCard,
  historyList,
  memoryOf,
  originList,
  picksOf,
  policyContents,
} from './menuText.ts';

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
  const picks = picksOf(key);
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

/** The local room already loaded any save before the crossing. Only a new pilot needs a callsign. */
export function openLocalPilot(menus: Menus, storable: boolean): void {
  menus.panel.innerHTML = localPilotCard(storable);
  const fields = menus.part<HTMLFormElement>('signup');
  const alias = menus.part<HTMLInputElement>('alias');
  alias.oninput = () => {
    menus.part('counter').textContent = alias.value.length + ' / 18';
    menus.part('err').textContent = '';
  };
  fields.onsubmit = (event) => {
    event.preventDefault();
    const name = alias.value.trim();
    if (!ALIAS.test(name)) {
      menus.part('err').textContent = ALIAS_REFUSED;
      alias.focus();
      return;
    }
    menus.choose({ kind: 'localPilot', alias: name });
  };
}

/** Online registration or sign-in. Refusals come back in the account service's own words. */
export function openAccount(menus: Menus, storable: boolean, returning = false): void {
  menus.panel.innerHTML = accountCard(storable, returning);
  const fields = menus.part<HTMLFormElement>('signup');
  const alias = menus.part<HTMLInputElement>('alias');
  const pass = menus.part<HTMLInputElement>('pass');
  alias.oninput = () => {
    menus.part('counter').textContent = alias.value.length + (returning ? ' / 20' : ' / 18');
    menus.part('err').textContent = '';
  };
  const policy = (tos: boolean) => {
    menus.route = 'policy';
    const card = menus.panel.firstChild as HTMLElement;
    card.hidden = true;
    const shown = menus.page.createElement('section');
    shown.className = 'card policy';
    shown.setAttribute('role', 'dialog');
    shown.setAttribute('aria-modal', 'true');
    shown.setAttribute('aria-label', tos ? 'Terms of Service' : 'Privacy Policy');
    shown.innerHTML = policyContents(tos);
    menus.panel.appendChild(shown);
    menus.click('backPolicy', () => {
      shown.remove();
      card.hidden = false;
      menus.route = 'account';
      menus.part(tos ? 'tos' : 'privacy').focus();
    });
    menus.part('backPolicy').focus();
  };
  menus.click('switchAccount', () => {
    openAccount(menus, storable, !returning);
    menus.part('alias').focus();
  });
  if (!returning) {
    menus.click('tos', () => policy(true));
    menus.click('privacy', () => policy(false));
  }
  fields.onsubmit = (event) => {
    event.preventDefault();
    const name = alias.value.trim();
    const refused = entryRefusal(name, pass.value, () => fields.checkValidity(), returning);
    if (refused === 'invalid') return;
    if (refused) {
      menus.part('err').textContent = refused.why;
      (refused.field === 'alias' ? alias : pass).focus();
      return;
    }
    const password = pass.value;
    pass.value = '';
    menus.choose({ kind: returning ? 'signIn' : 'register', alias: name, password });
  };
}

/** Character creation: each of the crew's options, with the recruit's portrait as the game paints it. */
export function openCreate(menus: Menus, menu: Extract<Menu, { kind: 'create' }>): void {
  menus.panel.innerHTML = createCard(menu.options);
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
  const redraw = features(menu.options).map(([key, list]) =>
    choose(menus, key, list, look, () => menus.drawPortrait(), told),
  );
  menus.click('undoLook', () => {
    Object.assign(look, original);
    rotate(0);
    for (const update of redraw) update(false);
    told();
  });
  menus.click('go', () => menus.choose({ kind: 'confirmLook' }));
  menus.drawPortrait();
}

/** The recruit's history: the family's origin, the shelter or faith, the memory they make and the gun it issues. */
export function openHistory(menus: Menus, menu: Extract<Menu, { kind: 'history' }>): void {
  menus.panel.innerHTML = historyCard();
  menus.part('callsign').textContent = menu.alias;
  const history: Record<string, number> = { origin: menu.origin, path: menu.path };
  const showMemory = () => {
    const { memory, issued, icon } = memoryOf(
      { origin: history['origin'] ?? 0, path: history['path'] ?? 0 },
      menu.issue,
    );
    menus.part('memory').textContent = memory;
    menus.part('issued').textContent = issued;
    const glyph = menus.part('starterIcon');
    glyph.hidden = icon === null;
    if (icon !== null) glyph.style.setProperty('--gun', String(icon));
  };
  const told = () => menus.choose({ kind: 'history', origin: history['origin'] ?? 0, path: history['path'] ?? 0 });
  choose(menus, 'origin', originList, history, showMemory, told);
  choose(menus, 'path', historyList, history, showMemory, told);
  menus.click('editLook', () => menus.choose({ kind: 'editLook' }));
  menus.click('go', () => menus.choose({ kind: 'resumeSearch' }));
  menus.drawPortrait();
}

/** All inspection dialogs keep the mission paused and return focus to the opener. */
function inspect(root: HTMLElement, prefix: string, surfaces?: string, focusReturn?: () => HTMLButtonElement) {
  const button = root.querySelector<HTMLButtonElement>(prefix + 'Open')!;
  const dialog = root.querySelector<HTMLDialogElement>(prefix + 'Card')!;
  const close = root.querySelector<HTMLButtonElement>(prefix + 'Close')!;
  const show = () => {
    if (!dialog.open) {
      dialog.showModal();
      dialog.scrollTop = 0;
      close.focus({ preventScroll: true });
    }
  };
  if (!focusReturn) button.onclick = show;
  if (surfaces) for (const part of root.querySelectorAll<HTMLElement>(surfaces)) part.onclick = show;
  close.onclick = () => dialog.close();
  dialog.onclose = () => {
    const opener = focusReturn?.() ?? button;
    if (opener.isConnected) opener.focus({ preventScroll: true });
  };
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)
      dialog.close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (prefix === '#so' && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      const controls = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button:enabled'));
      const index = controls.indexOf(event.target as HTMLButtonElement);
      controls[(index + controls.length + (event.key === 'ArrowUp' ? -1 : 1)) % controls.length]?.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      dialog.scrollTop += event.key === 'ArrowDown' ? 48 : -48;
    }
    event.stopPropagation();
    if (event.key === 'Tab') {
      event.preventDefault();
      const controls = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button:enabled'));
      const current = controls.indexOf(event.target as HTMLButtonElement);
      controls[(current + controls.length + (event.shiftKey ? -1 : 1)) % controls.length]?.focus();
    }
    if (['Escape', 'i', 'I', 'p', 'P'].includes(event.key)) {
      event.preventDefault();
      if (!event.repeat) dialog.close();
    }
  });
  return dialog;
}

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

function wireWardrobe(root: HTMLElement, look: Look, dress: (outfit: number, headset: number) => boolean) {
  const current = style(look);
  for (const button of root.querySelectorAll<HTMLButtonElement>('button[data-dress]')) {
    const field = button.dataset['dress'] === 'outfit' ? 'outfit' : 'headset';
    button.onclick = () => {
      const next = nextPiece(field, current[field], button.dataset['step'] === '1' ? 1 : -1);
      const change = { ...current, [field]: next };
      if (!dress(change.outfit, change.headset)) return;
      current[field] = next;
      root.querySelector(`[data-piece="${field}"]`)!.textContent = options[field][next]!;
      for (const target of root.querySelectorAll<HTMLCanvasElement>('[data-command-face]'))
        drawCommanderFace(target, { ...look, outfit: change.outfit, headset: change.headset }).catch(blank);
    };
  }
}

export function wireCommander(
  root: HTMLElement,
  look?: Look,
  book?: BannerBook,
  titles?: TitleList,
  dress?: (outfit: number, headset: number) => boolean,
) {
  wireBanners(root, book);
  if (titles && titles.ids.length > 1)
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-title-step]')) {
      button.onclick = () => {
        const { ids, current } = titles;
        const step = button.dataset['titleStep'] === '1' ? 1 : -1;
        titles.select(ids[(ids.indexOf(current) + step + ids.length) % ids.length]!);
        const label = commanderTitles[titles.current]!;
        root.querySelector('#ccTitleValue')!.textContent = label;
        for (const target of root.querySelectorAll('[data-commander-title]'))
          target.textContent = titles.current === noTitle ? 'Commander' : label;
      };
    }
  if (look && dress) wireWardrobe(root, look, dress);
  if (look)
    for (const target of root.querySelectorAll<HTMLCanvasElement>('[data-command-face]'))
      drawCommanderFace(target, look).catch(blank);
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
  const activity = root.querySelector<HTMLElement>('header .pLocation');
  const tab = root.querySelector<HTMLButtonElement>('#pauseTab2')!;
  let selected = '',
    group = '',
    message = '',
    disposed = false;
  let binding: string | undefined;
  const pending = new Map<string, SocialAction>();
  const joining = () => [...pending.values()].includes('join');
  let current: SocialView;
  const panelFocus = () => (root.matches(':focus-within') ? root.querySelector<HTMLElement>(':focus') : null);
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
    box.innerHTML = playerDetails(current, selected, !!host?.act, pending.get(selected) ?? null, message, joining());
    if (dialog.open && prior) {
      const same = Array.from(box.querySelectorAll<HTMLButtonElement>('button:enabled')).find(
        (btn) => btn.dataset['socialAction'] === prior,
      );
      (same ?? close).focus({ preventScroll: true });
    }
  };
  const refresh = () => {
    if (disposed || page.hidden) return;
    const prior = panelFocus(),
      focusId = prior?.dataset['player'];
    const column = prior?.closest<HTMLElement>('[data-group]')?.dataset['group'];
    current = read();
    if (activity && host && current.location) activity.textContent = current.location;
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
  const perform = async (action: SocialAction) => {
    if (disposed || !dialog.open || pending.has(selected) || (action === 'join' && joining()) || !host?.act) return;
    const id = selected;
    current = read();
    if (id !== selected || socialOptions(current, id, true)[action]) {
      message = '';
      refresh();
      return;
    }
    pending.set(id, action);
    message = '';
    updateCard();
    let feedback = 'Unable to complete this action.';
    let joined = false;
    try {
      const result = await host.act(action, id);
      if (result.ok) {
        joined = action === 'join';
        feedback =
          action === 'invite' ? 'Company invitation sent.' : action === 'request' ? 'Friend request sent.' : '';
      } else feedback = result.reason || feedback;
    } catch {
      feedback = 'Connection lost. Please try again.';
    }
    if (disposed) return;
    pending.delete(id);
    if (selected === id) message = feedback;
    refresh();
    if (joined && selected === id && dialog.open) {
      selected = group = '';
      dialog.close();
      page.scrollTop = 0;
      page.querySelector<HTMLElement>('[data-group="game"] .soList')!.scrollTop = 0;
    }
  };
  box.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-social-action]');
    const action = socialActions.find((item) => item === btn?.dataset['socialAction']);
    if (action && btn && !btn.disabled) void perform(action);
  });
  const unsubscribe = host?.subscribe?.(refresh);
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
  for (const name of panel.querySelectorAll('[data-alias]')) name.textContent = data.commander;
  const command = data.command;
  wireCommander(panel, command?.profile?.look, command?.banner, command?.titles, command?.dress);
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
