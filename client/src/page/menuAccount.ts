// The account forms, as ChatGPT built them: a pilot named on this device, and the online account's registration and
// sign-in, with the policies they ask a new player to accept.
import type { Menus } from './menu.ts';
import { accountCard, ALIAS, ALIAS_REFUSED, entryRefusal, localPilotCard, policyContents } from './menuText.ts';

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
  // The accounts may take seconds to answer: the press says what it waits for, and neither form takes another.
  const submit = menus.part<HTMLButtonElement>('submitLocal');
  const asks = submit.textContent;
  const wait = (waits: boolean) => {
    submit.textContent = waits ? (returning ? 'Signing in…' : 'Creating account…') : asks;
    submit.disabled = menus.part<HTMLButtonElement>('switchAccount').disabled = waits;
  };
  menus.refused = (why) => {
    // Kept for the form while a policy covers it; the name field is focused once the form is shown.
    menus.part('err').textContent = why;
    wait(false);
    if (menus.route === 'account') alias.focus();
  };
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
    wait(true);
    menus.choose({ kind: returning ? 'signIn' : 'register', alias: name, password });
  };
}
