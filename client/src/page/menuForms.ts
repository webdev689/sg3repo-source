// The Hollow Orbit's three field records, as ChatGPT built them (`src/interface.js`): registration and its policies,
// character creation and the recruit's history. Each choice goes to the game as it is made.
import type { Menu } from '../platform/messages.ts';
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
