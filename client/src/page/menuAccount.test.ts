import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  accountCard,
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
