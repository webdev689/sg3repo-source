import assert from 'node:assert/strict';
import { liveries } from '../platform/liveries.ts';
import { hullLettering, nextVessel, validVesselName, vesselError, vesselName } from '../platform/vesselName.ts';
import { test } from 'node:test';
import type { Choice } from '../platform/messages.ts';
import type { Menus } from './menu.ts';
import { openAccount } from './menuAccount.ts';
import {
  accountCard,
  defeatCard,
  commissionCard,
  completeCard,
  historyCard,
  localPilotCard,
  ALIAS_REFUSED,
  entryRefusal,
  NAMED_REFUSED,
  PASSWORD_REFUSED,
  createCard,
} from './menuText.ts';

const always = () => true;

test('solo campaigns ask only for a callsign and describe local saves', () => {
  const html = localPilotCard(true);
  assert.match(html, /Solo campaign/);
  assert.match(html, /their commander/);
  assert.match(html, /id="alias"[^>]*maxlength="18"/);
  assert.match(html, /id="submitLocal"[^>]*>Continue/);
  assert.match(html, /saves in this browser/);
  assert.doesNotMatch(html, /password|switchAccount|sign in|online account|consent/i);
  assert.match(localPilotCard(false), /Progress lasts this session/);
});

test('registration refuses a username outside 3 to 18 letters, digits or underscores, in the words given', () => {
  for (const alias of ['ab', 'a!b', 'x'.repeat(19), 'has space', '', '1abc', 'Kes-trel'])
    assert.deepEqual(entryRefusal(alias, 'longenough', always), { why: ALIAS_REFUSED, field: 'alias' }, alias);
  assert.equal(ALIAS_REFUSED, 'Use 3–18 letters, digits or underscores, starting with a letter.');
  for (const alias of ['abc', 'Kestrel_04', 'x'.repeat(18), '  Kestrel  '])
    assert.equal(entryRefusal(alias, 'longenough', always), null, alias);
});

test("sign-in takes any username the accounts take, up to 20, which registration's 18 would refuse", () => {
  assert.equal(entryRefusal('x'.repeat(20), 'longenough', always, true), null);
  assert.deepEqual(entryRefusal('x'.repeat(21), 'longenough', always, true), { why: NAMED_REFUSED, field: 'alias' });
  assert.deepEqual(entryRefusal('Kes-trel', 'longenough', always, true), { why: NAMED_REFUSED, field: 'alias' });
  assert.match(accountCard(true, true), /maxlength="20"/);
});

test('registration asks the browser only once the username passes, then wants eight characters of password', () => {
  let asked = 0;
  const invalid = () => (asked++, false);
  assert.deepEqual(entryRefusal('a!', 'x', invalid), { why: ALIAS_REFUSED, field: 'alias' });
  assert.equal(asked, 0);
  assert.equal(entryRefusal('Kestrel', 'longenough', invalid), 'invalid');
  assert.equal(asked, 1);
  assert.deepEqual(entryRefusal('Kestrel', 'seven77', always), { why: PASSWORD_REFUSED, field: 'pass' });
  assert.equal(PASSWORD_REFUSED, 'Enter at least eight characters.');
});

test('registration says the progress is kept on the account, and the password only as a hash', () => {
  assert.match(accountCard(true), /Your progress is saved to your account\./);
  assert.match(accountCard(false), /Progress lasts this session\./);
  assert.match(accountCard(true), /Your password is kept only as a salted hash\./);
  const signIn = accountCard(true, true);
  assert.match(signIn, /<h1 id="dialogTitle">Sign in<\/h1>/);
  assert.match(signIn, /autocomplete="current-password"/);
  assert.doesNotMatch(signIn, /consent|Terms of Service/, 'a returning player has already accepted the terms');
  assert.match(accountCard(true), /id="switchAccount">Sign in</);
  assert.match(signIn, /id="switchAccount">Create account</);
  assert.doesNotMatch(accountCard(true), /discarded|Demo|preview|local account/i);
});

/** The account form opened over made-up controls, a new player's or one `returning`. */
function form(returning: boolean) {
  const controls = new Map<string, Record<string, unknown>>();
  const part = (id: string) => {
    const [, label = ''] = new RegExp(`id="${id}"[^>]*>([^<]*)`).exec(accountCard(true, returning)) ?? [];
    const control = { value: '', textContent: label, disabled: false, checkValidity: () => true };
    const focus = () => (focused = id);
    if (!controls.has(id)) controls.set(id, { ...control, focus });
    return controls.get(id)!;
  };
  let focused = '';
  const chosen: Choice[] = [];
  const menus = {
    ...{ route: 'account', panel: {}, part },
    refused: null as Menus['refused'],
    click: (id: string, act: () => void) => (part(id)['onclick'] = act),
    choose: (choice: Choice) => chosen.push(choice),
  };
  openAccount(menus as unknown as Menus, true, returning);
  const submit = () => {
    [part('alias')['value'], part('pass')['value']] = ['Kestrel', 'longenough'];
    (part('signup')['onsubmit'] as (event: object) => void)({ preventDefault: () => undefined });
  };
  const presses = () => ['submitLocal', 'switchAccount'].map((id) => [part(id)['textContent'], !part(id)['disabled']]);
  return { menus, part, chosen, submit, presses, focused: () => focused };
}

test('signing in and creating an account say so while the accounts answer, and take no second press', () => {
  for (const returning of [true, false]) {
    const { menus, part, chosen, submit, presses, focused } = form(returning);
    const [asks, waits, other] = returning
      ? ['Sign in', 'Signing in…', 'Create account']
      : ['Create account', 'Creating account…', 'Sign in'];
    submit();
    const kind = returning ? 'signIn' : 'register';
    assert.deepEqual(chosen, [{ kind, alias: 'Kestrel', password: 'longenough' }]);
    assert.deepEqual(presses(), [
      [waits, false],
      [other, false],
    ]);
    menus.refused?.('No account has that callsign and password.');
    assert.deepEqual(presses(), [
      [asks, true],
      [other, true],
    ]);
    assert.equal(part('err')['textContent'], 'No account has that callsign and password.');
    assert.deepEqual([part('alias')['value'], focused()], ['Kestrel', 'alias'], 'the callsign stands, ready to mend');
  }
});

test('a refusal that comes under an open policy waits for the form, and does not take its focus', () => {
  const { menus, submit, presses, part, focused } = form(false);
  submit();
  menus.route = 'policy';
  menus.refused?.('That callsign is taken.');
  assert.deepEqual([part('err')['textContent'], focused()], ['That callsign is taken.', '']);
  assert.deepEqual(presses()[0], ['Create account', true]);
});

test('creation offers facial features and view controls while holding the unmarked recruit kit fixed', () => {
  const card = createCard({
    face: ['Broad'],
    outfit: ['Fleet officer', 'Flight jacket', 'Envoy'],
    headset: ['No hat'],
  });
  assert.match(card, />Portrait</);
  assert.match(card, />Militia fatigues</);
  assert.match(card, />Unaffiliated</);
  assert.doesNotMatch(card, /Headwear|outfit|headset|routfit|Fleet officer|hairCover/);
  assert.doesNotMatch(card, /undefined/);
  assert.match(card, /id="turnLeft"/);
  assert.match(card, /id="turnRight"/);
  assert.match(card, /Confirm appearance/);
});

test('registration keeps an uncommissioned ship unnamed', () => {
  for (const card of [accountCard(true), accountCard(true, true), localPilotCard(false)]) {
    assert.doesNotMatch(card, /Iron Vow/);
  }
});

test('the ship registry offers a text entry, a keyboard-free suggestion and every two-tone livery', () => {
  const registry = commissionCard('Ari <Rook>');
  assert.match(registry, /Ari &lt;Rook&gt;/);
  assert.match(registry, /for="hullName">Vessel name/);
  assert.match(registry, /id="hullName"[^>]*maxlength="20"/);
  assert.match(registry, /id="suggest">Suggest/);
  assert.match(registry, /id="go">Commission vessel/);
  const submits = registry.match(/<button(?![^>]*type="button")[^>]*>/g) ?? [];
  assert.equal(submits.length, 1, 'Enter in the name field must never fire a color arrow');
  assert.match(submits[0], /id="go"/);
  for (const { name, paint, stripe } of liveries) {
    assert.ok(registry.includes('aria-label="' + name + '"'));
    assert.ok(registry.includes(paint));
    assert.ok(registry.includes(stripe));
  }
});

test('only vessel registry names and legacy saves receive a hull name', () => {
  assert.equal(vesselName(), 'Iron Vow');
  for (const vessel of ['Ace', 'Air-7', "Crow's Watch", '099', 'x'.repeat(20)]) {
    assert.ok(validVesselName(vessel));
    assert.equal(vesselName({ vessel }), vessel);
  }
  for (const vessel of ['', 'Yo', ' x7', '7x ', 'a  b', 'Ship-', "'Fox", 'Døme', '<img>', 'a\nb', 'x'.repeat(21)]) {
    assert.equal(validVesselName(vessel), false, vessel);
    assert.equal(vesselName({ vessel }), 'Command vessel');
  }
});

test('command records name the vessel, keep the field kit separate and carry the ship to debrief', () => {
  const vessel = 'The <Last> & Final';
  const history = historyCard(vessel);
  const appearance = createCard({ face: ['Round'] }, vessel);
  for (const card of [history, appearance, completeCard(0, false, undefined, vessel)]) {
    assert.match(card, /The &lt;Last&gt; &amp; Final/);
    assert.doesNotMatch(card, /<Last>|Militia fatigues|Starting weapon|Random issue|Resume search|Deep Reach wreck/);
  }
  assert.match(appearance, /Fleet officer/);
  assert.match(history, /Take command/);
  assert.match(history, /Edit look/);
  assert.match(historyCard(), /Starting weapon/);
});

test('a phone keyboard and a pad produce legal names without changing what is engraved', () => {
  for (const input of ['  Rook’s Way  ', "Rook's Way", 'Rook‘s Way']) {
    const name = hullLettering(input);
    assert.equal(name, "Rook's Way");
    assert.equal(vesselName({ vessel: name }), name);
    assert.equal(vesselError(name), null);
  }
  assert.equal(hullLettering('Air‑7'), 'Air-7');
  assert.match(vesselError('A  B')!, /one space/);
  assert.match(vesselError('AU')!, /at least 3/);
  assert.ok(vesselError('Bad\nName'));
  let name = nextVessel('My custom hull');
  const seen = new Set<string>();
  while (!seen.has(name) && seen.size < 20) {
    assert.ok(validVesselName(name));
    seen.add(name);
    name = nextVessel(name);
  }
  assert.ok(seen.size >= 2);
  assert.equal(name, 'Iron Vow');
});

test('returning from the recorder and specimen section names its quarantine checkpoint', () => {
  assert.match(defeatCard('survivors', false), /<strong>Quarantine<\/strong>/);
});
