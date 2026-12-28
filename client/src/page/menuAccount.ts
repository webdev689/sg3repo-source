import { turnMenu, turnPages } from './pageMotion.ts';
// The account forms, as ChatGPT built them: a pilot named on this device, and the online account's registration and
// sign-in, with the policies they ask a new player to accept.
import type { Menu } from '../platform/messages.ts';
import type { Menus } from './menu.ts';
import { accountCard, ALIAS, ALIAS_REFUSED, entryRefusal, localPilotCard, policyContents } from './menuText.ts';

/** The local room already loaded any save before the crossing. Only a new pilot needs a callsign. */
export function openLocalPilot(menus: Menus): void {
  menus.panel.innerHTML = localPilotCard();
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
  // Where the browser does not keep the campaign, what the game says of it takes the place of the promise.
  menus.refused = (why) => (menus.part('saves').textContent = why);
}

/** Online registration or sign-in, as the game `asked` it. Refusals come in the account service's own words. */
export function openAccount(menus: Menus, asked: Extract<Menu, { kind: 'account' }>, returning = false): void {
  menus.panel.innerHTML = accountCard(returning, asked.discord);
  const fields = menus.part<HTMLFormElement>('signup');
  const alias = menus.part<HTMLInputElement>('alias');
  // Discord keeps the account already: its new commander needs a callsign alone.
  const pass = asked.discord && !returning ? null : menus.part<HTMLInputElement>('pass');
  alias.oninput = () => {
    menus.part('counter').textContent = alias.value.length + (returning ? ' / 20' : ' / 18');
    menus.part('err').textContent = '';
  };
  let details: HTMLElement | undefined;
  const policy = (tos: boolean) => {
    menus.route = 'policy';
    const card = menus.panel.firstChild as HTMLElement;
    const shown = (details ??= menus.page.createElement('section'));
    shown.hidden = true;
    shown.className = 'card policy';
    shown.setAttribute('role', 'dialog');
    shown.setAttribute('aria-modal', 'true');
    shown.setAttribute('aria-label', tos ? 'Terms of Service' : 'Privacy Policy');
    shown.innerHTML = policyContents(tos);
    menus.panel.appendChild(shown);
    turnPages([card, shown], shown);
    shown.scrollTop = 0;
    menus.click('backPolicy', () => {
      turnPages([shown, card], card);
      menus.route = 'account';
      menus.part(tos ? 'tos' : 'privacy').focus();
    });
    // The button is at its foot: the policy opens at its first line.
    menus.part('backPolicy').focus({ preventScroll: true });
  };
  menus.click('switchAccount', () => {
    turnMenu(menus.panel, 'account', 'signIn');
    openAccount(menus, asked, !returning);
    menus.part('alias').focus();
  });
  if (!returning) {
    menus.click('tos', () => policy(true));
    menus.click('privacy', () => policy(false));
  }
  // The accounts may take seconds to answer: the press says what it waits for, and neither form takes another.
  const submit = menus.part<HTMLButtonElement>('submitLocal');
  const discord = pass && menus.part<HTMLButtonElement>('discord');
  const [asks, asksDiscord] = [submit.textContent, discord?.textContent ?? ''];
  const wait = (waits: boolean, byDiscord = false) => {
    submit.textContent = waits && !byDiscord ? (returning ? 'Signing in…' : 'Creating account…') : asks;
    submit.disabled = menus.part<HTMLButtonElement>('switchAccount').disabled = waits;
    if (!discord) return;
    discord.textContent = waits && byDiscord ? 'Opening Discord…' : asksDiscord;
    discord.disabled = waits;
  };
  if (discord)
    menus.click('discord', () => {
      wait(true, true);
      const back = menus.page.location.href;
      menus.choose({ kind: 'account', ask: { does: 'discord', link: false, back, password: '' } });
    });
  menus.refused = (why) => {
    // Kept for the form while a policy covers it; the name field is focused once the form is shown.
    menus.part('err').textContent = why;
    wait(false);
    if (menus.route === 'account') alias.focus();
  };
  fields.onsubmit = (event) => {
    event.preventDefault();
    const name = alias.value.trim();
    const refused = entryRefusal(name, pass?.value ?? null, () => fields.checkValidity(), returning);
    if (refused === 'invalid') return;
    if (refused) {
      menus.part('err').textContent = refused.why;
      (refused.field === 'alias' ? alias : pass)?.focus();
      return;
    }
    const password = pass?.value ?? '';
    if (pass) pass.value = '';
    wait(true);
    menus.choose({ kind: returning ? 'signIn' : 'register', alias: name, password });
  };
}
