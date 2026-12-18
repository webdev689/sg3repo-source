import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Paused } from '../platform/messages.ts';
import { readPrefs } from './menu.ts';
import { faceless, pauseBeacon, pausedCard, pauseGun, pauseObjective, pauseVessel } from './menuPauseText.ts';
import {
  accountCard,
  ALIAS_REFUSED,
  completeCard,
  defeatCard,
  entryRefusal,
  NAMED_REFUSED,
  freshPrefs,
  memoryOf,
  PASSWORD_REFUSED,
  stampMask,
} from './menuText.ts';

const always = () => true;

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

test('a history tells its family and shelter, and names the weapon it issues or a random issue', () => {
  const gun = { name: 'Crimson Lotus', icon: 3, mag: 15, feed: 'Rounds' };
  const told = memoryOf({ origin: 0, path: 1 }, [null, gun]);
  assert.equal(told.issued, 'Crimson Lotus');
  assert.equal(told.icon, 3);
  assert.match(told.memory, /^“.+”$/);
  assert.deepEqual(
    { issued: memoryOf({ origin: 8, path: 0 }, [null, gun]).issued, icon: memoryOf({ origin: 8, path: 0 }, []).icon },
    { issued: 'Random issue', icon: null },
  );
});

test('the team tags count one bit each, and the end names them', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 7].map(stampMask), [0, 1, 1, 2, 1, 2, 3]);
  assert.match(completeCard(5, false), /2 \/ 3<\/div><p>Next launch resumes aboard your vessel in orbit\./);
  assert.match(completeCard(0, true), /Practice complete\. Your campaign save is unchanged\./);
  assert.equal(completeCard(7, false).match(/class="found"/g)?.length, 3);
});

test('defeat names its checkpoint and offers the other damage than the settings have', () => {
  assert.match(defeatCard('breach', false), /<strong>The passage<\/strong>.*Retry with reduced damage/);
  assert.match(defeatCard('nowhere', true), /<strong>Search team<\/strong>.*Retry with standard damage/);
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

test('the settings are read from the browser as the reference reads them, fresh where there are none to read', () => {
  assert.deepEqual(readPrefs(null, true), freshPrefs(true));
  assert.deepEqual(readPrefs('not json', false), freshPrefs(false));
  assert.deepEqual(readPrefs('{"sens":2}', false), freshPrefs(false), 'no volume: none kept');
  assert.deepEqual(readPrefs('{"volume":3,"sens":9,"assist":false,"story":1,"steady":0,"saver":true}', true), {
    steady: false,
    assist: false,
    story: true,
    volume: 1,
    sens: 2,
    saver: true,
  });
  assert.equal(readPrefs('{"volume":0.4,"sens":"x"}', false).sens, 1);
});

/** The run as the pause menu looks at it, at `step`, with `change` over it. */
function pausedAt(step: string, change: Partial<Paused> = {}): Paused {
  return {
    kind: 'paused',
    step,
    alias: 'Kestrel',
    save: step,
    storable: true,
    practice: false,
    drill: false,
    touch: false,
    pad: false,
    tags: 0,
    starter: 'Crimson Lotus',
    origin: 4,
    outfit: 'Field',
    live: 0,
    mask: 0,
    recover: null,
    wave: 1,
    note: null,
    primary: null,
    support: null,
    ordnance: 'ready',
    frags: 2,
    age: 0,
    time: 30,
    evadeAt: -9,
    hp: 100,
    stamina: 1,
    tired: false,
    combat: false,
    team: [],
    ...change,
  };
}

test('the pause menu names the objective by step, the boss by the shoulders broken, a tag left behind first', () => {
  assert.deepEqual(pauseObjective(pausedAt('boss', { mask: 3 }))[0], 'Destroy the exposed core');
  assert.deepEqual(pauseObjective(pausedAt('boss', { mask: 1 }))[0], 'Break the last shoulder');
  assert.deepEqual(
    pauseObjective(pausedAt('siege', { wave: 2 }))[1],
    'Wave 02 is attacking. Keep moving and watch the flanks.',
  );
  assert.deepEqual(
    pauseObjective(pausedAt('survivors', { recover: { id: 2, name: 'Ilsa' } }))[0],
    'Recover a team tag',
  );
  assert.deepEqual(
    pauseObjective(pausedAt('survivors', { recover: { id: 2, name: 'Ilsa' }, tags: 2 }))[0],
    'Reach the vault',
  );
  assert.deepEqual(pauseObjective(pausedAt('heavy', { drill: true }))[0], 'Throw drill');
  assert.deepEqual(pauseObjective(pausedAt('constructor')), ['The Hollow Orbit', 'Follow the signal.']);
});

test('the loadout shows each gun as carried, and the beacon as it stands', () => {
  assert.match(pauseGun(null, 2), /02 \/ Support<\/span><span>Empty/);
  const gun = { name: 'Gatling', icon: 5, mag: 60, feed: 'Belt', ammo: 33, active: true, action: 'reload' };
  assert.match(pauseGun(gun, 1), /gunrow active.*--gun:5.*Primary · Reloading.*33<span> \/ 60/);
  assert.match(pauseGun({ ...gun, active: false }, 1), /Primary · Stowed/);
  assert.match(pauseBeacon(pausedAt('throw', { ordnance: 'inbound', age: 1 })), /Inbound · 1\.4 s/);
  assert.match(pauseBeacon(pausedAt('throw', { drill: true })), /Frags · Unlimited/);
});

test('words heard on the radio are shown as words, never as markup', () => {
  const shown = pauseVessel(pausedAt('siege', { note: { who: 'Venn <cmd>', text: 'Hold & <b>wait</b>' } }));
  assert.match(shown, /Venn &lt;cmd&gt;<\/span> “Hold &amp; &lt;b&gt;wait&lt;\/b&gt;”/);
});

test('the pause menu holds its five tabs, the first shown, and a practice run goes back to the title unsaved', () => {
  const shown = pausedCard(pausedAt('boss'), freshPrefs(false));
  for (let i = 0; i < 5; i++) assert.match(shown, new RegExp(`id="pauseTab${i}"`));
  assert.match(shown, />Save & title</);
  assert.match(pausedCard(pausedAt('boss', { practice: true }), freshPrefs(false)), /Back to title/);
  assert.deepEqual(['survey', 'wake', 'boss'].map(faceless), [true, true, false]);
});

test('the battery saver is a setting on a touch screen alone, off at first', () => {
  assert.doesNotMatch(pausedCard(pausedAt('boss'), freshPrefs(false)), /Battery saver/);
  assert.match(pausedCard(pausedAt('boss'), freshPrefs(false), true), /id="saver" >Battery saver/);
  assert.match(pausedCard(pausedAt('boss'), { ...freshPrefs(false), saver: true }, true), /id="saver" checked>/);
});
