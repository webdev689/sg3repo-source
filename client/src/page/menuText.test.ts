import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Paused } from '../platform/messages.ts';
import { readPrefs } from './menu.ts';
import { packItems } from './pauseInventory.ts';
import { effectDetails } from './weaponEffects.ts';
import { faceless, pauseBeacon, pausedCard, pauseGun, pauseObjective, pauseVessel } from './menuPauseText.ts';
import {
  accountCard,
  localPilotCard,
  ALIAS_REFUSED,
  completeCard,
  createCard,
  defeatCard,
  entryRefusal,
  NAMED_REFUSED,
  freshPrefs,
  memoryOf,
  PASSWORD_REFUSED,
  stampMask,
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
    linked: 0,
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
    canOperate: false,
    boost: null,
    path: 0,
    hp: 100,
    stamina: 1,
    tired: false,
    team: [],
    ...change,
  };
}

test('the pause menu names the objective by step, the boss by the shoulders broken, a tag left behind first', () => {
  assert.deepEqual(pauseObjective(pausedAt('boss', { mask: 3 }))[0], 'Destroy the exposed core');
  assert.deepEqual(pauseObjective(pausedAt('boss', { mask: 1 }))[0], 'Break the last shoulder');
  assert.deepEqual(
    pauseObjective(pausedAt('siege', { wave: 2 }))[1],
    'Dorset wave 02. Hold until Fletcher arrives. Watch the flanks.',
  );
  assert.deepEqual(
    pauseObjective(pausedAt('survivors', { recover: { id: 2, name: 'Ilsa' } }))[0],
    'Recover a team tag',
  );
  assert.deepEqual(
    pauseObjective(pausedAt('survivors', { recover: { id: 2, name: 'Ilsa' }, tags: 2 }))[0],
    'Copy both recordings',
  );
  assert.equal(pauseObjective(pausedAt('survivors', { linked: 1 }))[0], 'Copy the last recording');
  assert.equal(pauseObjective(pausedAt('survivors', { linked: 2 }))[0], 'Reach the drop zone');
  assert.equal(pauseObjective(pausedAt('breach', { linked: 2, live: 2 }))[0], 'Clear the area');
  assert.equal(pauseObjective(pausedAt('pad', { linked: 2 }))[0], 'Power the transmat');
  assert.match(pauseObjective(pausedAt('pad', { linked: 2, live: 1 }))[1], /Dorset/);
  assert.match(pauseObjective(pausedAt('pad', { linked: 1, live: 3 }))[1], /Dorset/);
  assert.match(pauseObjective(pausedAt('breach', { linked: 2, live: 1 }))[1], /Lattice/);
  assert.equal(pauseObjective(pausedAt('siege', { linked: 2, live: 7 }))[0], 'Defend the transmat');
  assert.equal(pauseObjective(pausedAt('strafe', { linked: 2, live: 7 }))[0], 'Return to the ring');
  assert.deepEqual(pauseObjective(pausedAt('heavy', { drill: true }))[0], 'Throw drill');
  assert.deepEqual(pauseObjective(pausedAt('constructor')), ['The Hollow Orbit', 'Follow the signal.']);
});

test('the pause objective waits for the same bends as the wrist and radio', () => {
  for (const [step, threshold, approach, task] of [
    ['search', 303, 'Reach the intake', 'Recover your weapon'],
    ['breach', 217, 'Reach the power deck', 'Reset both breakers'],
    ['survivors', 90, 'Reach the archive', 'Copy both recordings'],
  ] as const) {
    assert.equal(pauseObjective(pausedAt(step, { furthestZ: threshold + 0.1, age: 59 }))[0], approach);
    assert.equal(pauseObjective(pausedAt(step, { furthestZ: threshold, age: 59 }))[0], task);
  }
});

test('the archive leads to orbital support before the vault, without sending players back to the start', () => {
  assert.match(pauseVessel(pausedAt('survivors')), /aria-current="step">Passage/);
  for (const step of ['throw', 'inbound', 'heavy', 'vault'])
    assert.match(pauseVessel(pausedAt(step)), /class="done">Passage<.*aria-current="step">Vault/);
  assert.match(pauseObjective(pausedAt('throw', { pad: true }))[1], /D-pad up.*Gatling/);
  assert.match(pauseObjective(pausedAt('throw', { touch: true }))[1], /Cast.*Gatling/);
  assert.match(pauseObjective(pausedAt('throw'))[1], /Q.*Gatling/);
  assert.match(
    pauseObjective(pausedAt('throw', { ordnance: 'locked' }))[1],
    /Orbitals.*arm the beacon.*again to throw/,
  );
  assert.match(pauseObjective(pausedAt('breach'))[1], /G .*west seal.*east ledge/);
  assert.match(pauseObjective(pausedAt('survivors'))[1], /Space .*west recorder.*east recorder’s carrier/);
});

test('wrist access, field audio and movement tips reflect the active controls', () => {
  const page = (change: Partial<Paused>) => pausedCard(pausedAt('breach', change), freshPrefs(false));
  const keys = page({});
  assert.match(keys, /Switch view<\/th><td>V<\/td><td>D-pad down</);
  assert.match(keys, /Aim in third person to look over your shoulder/);
  assert.match(page({ touch: true }), /Switch view<\/th><td>Camera<\/td><td>D-pad down</);
  assert.match(keys, /Wrist map<\/th><td>M<.*Inventory<\/th><td>I<.*Start/);
  assert.match(keys, /Mute \/ Unmute<\/th><td>U</);
  assert.match(keys, /ordnance rack in the west breaker bay to equip the boost pack/);
  assert.match(page({ touch: true }), /Pause.*Boost in air/);
  assert.doesNotMatch(page({ drill: true }), /boost pack/i);
});

test('the rack offers field ordnance only on the breaker approach and an issued pack persists past it', () => {
  const boost = (run: Paused) => packItems(run).find((item) => item.id === 'Boost')!;
  const controls = (run: Paused) => pausedCard(run, freshPrefs(false));
  const bay = pausedAt('breach', { furthestZ: 217 });
  assert.match(boost(bay).detail, /ordnance rack/);
  assert.equal(boost(bay).available, false);
  for (const away of [
    { ...bay, furthestZ: 218 },
    { ...bay, drill: true },
    pausedAt('survivors'),
    pausedAt('vault'),
    pausedAt('pad'),
    pausedAt('orbit', { boost: 100 }),
  ]) {
    assert.doesNotMatch(boost(away).detail, /rack|breaker bay/);
    assert.doesNotMatch(controls(away), /ordnance rack|Space in air/);
    assert.equal(boost(away).available, false);
  }
  for (const charge of [0, 38, 100]) {
    const issued = pausedAt('pad', { boost: charge });
    assert.equal(boost(issued).available, true);
    assert.equal(boost(issued).count, charge + '%');
    assert.match(boost(issued).detail, /Field ordnance.*midair/);
    assert.match(controls(issued), /Space in air/);
    assert.doesNotMatch(controls(issued), /ordnance rack/);
  }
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

test('the pause menu holds its four tabs, the first shown, and a practice run goes back to the title unsaved', () => {
  const shown = pausedCard(pausedAt('boss'), freshPrefs(false));
  for (let i = 0; i < 4; i++) assert.match(shown, new RegExp(`id="pauseTab${i}"`));
  assert.match(shown, />Save & title</);
  assert.match(pausedCard(pausedAt('boss', { practice: true }), freshPrefs(false)), /Back to title/);
  assert.deepEqual(['survey', 'wake', 'boss'].map(faceless), [true, true, false]);
});

test('the battery saver is a setting on a touch screen alone, off at first', () => {
  assert.doesNotMatch(pausedCard(pausedAt('boss'), freshPrefs(false)), /Battery saver/);
  assert.match(pausedCard(pausedAt('boss'), freshPrefs(false), true), /id="saver" >Battery saver/);
  assert.match(pausedCard(pausedAt('boss'), { ...freshPrefs(false), saver: true }, true), /id="saver" checked>/);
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

test('the pack only shows items this run carries, its live counts and the equipped character', () => {
  const shown = packItems(pausedAt('search', { frags: 0, tags: 5 }));
  assert.deepEqual(
    shown.filter((item) => item.available).map((item) => item.id),
    ['Beacon', 'Tags'],
  );
  assert.equal(shown.find((item) => item.id === 'Tags')?.count, '2');
  assert.match(
    pausedCard(pausedAt('search'), freshPrefs(false)),
    /aria-label="Primary Empty, [^"]*"[^>]*>.*?<span>Primary<b>Empty<\/b>/,
  );
  const card = pausedCard(pausedAt('search', { alias: '<injected>' }), freshPrefs(false));
  assert.doesNotMatch(card, /injected|helmet|Mara Voss|Repair kit/i);
  assert.match(card, /id="pauseActor"/);
  assert.match(card, /id="packGrid"/);
});

test('the pack offers a reload or draw only when a carried gun can be used on resume', () => {
  const primary = { name: 'Rifle', icon: 3, mag: 20, feed: 'Rounds', ammo: 11, active: true, action: 'idle' };
  const support = { ...primary, name: 'Gatling', active: false };
  const run = pausedAt('boss', { primary, support, canOperate: true, boost: 38 });
  const items = packItems(run);
  assert.deepEqual(
    items.slice(0, 2).map((item) => item.action),
    ['reload', 'secondary'],
  );
  assert.equal(items.find((item) => item.id === 'Boost')?.count, '38%');
  assert.equal(packItems({ ...run, primary: { ...primary, ammo: 20 } })[0]?.action, undefined);
  assert.ok(packItems({ ...run, canOperate: false }).every((item) => !item.action));
  assert.ok(packItems({ ...run, step: 'orbit' }).every((item) => !item.action && !item.available));
  const rescue = { order: 'Revive Hale', action: 'Hold E for 3 seconds.', hint: '' };
  const [order] = packItems({ ...run, rescue });
  assert.equal(order?.name, 'Revive Hale');
  assert.doesNotMatch(order?.art ?? '', /pGun/, 'no rifle beside the order');
});

test('only the in-hand gun with a field snapshot offers weapon inspection', () => {
  const effects = [{ name: 'Focus', icon: 'focus', value: 'Steady aim', tag: 'Ready' }] as const;
  const primary = { name: 'Rifle', icon: 3, mag: 20, feed: 'Rounds', ammo: 11, active: true, action: 'idle', effects };
  const support = { ...primary, name: 'Gatling', active: false };
  const run = pausedAt('boss', { primary, support, canOperate: true });
  const items = packItems(run);
  assert.equal(items[0]?.effects, effects);
  assert.equal(items[1]?.effects, undefined);
  assert.equal(items[0]?.action, 'reload');
  assert.match(pausedCard(run, freshPrefs(false)), /id="inspectBuffs" aria-controls="packBuffs"/);
  const swapped = packItems({ ...run, primary: { ...primary, active: false }, support: { ...support, active: true } });
  assert.equal(swapped[0]?.effects, undefined);
  assert.equal(swapped[1]?.effects, effects);
  for (const hidden of [
    pausedAt('boss'),
    { ...run, primary: null },
    { ...run, step: 'orbit' },
    { ...run, step: 'wake' },
    { ...run, rescue: { order: 'Revive Hale', action: 'Hold E', hint: '' } },
  ])
    assert.doesNotMatch(pausedCard(hidden, freshPrefs(false)), /inspectBuffs|packBuffs/);
});

test('weapon inspection preserves the paused timer, stack, cooldown and dormant effects', () => {
  assert.equal(effectDetails(), '');
  assert.match(effectDetails([]), /No active weapon buffs/);
  const details = effectDetails([
    { name: 'Cycle', icon: 'cycle', value: 'Cooling', tag: 'Cooldown', ms: 14501, ratio: 0.8, cooldown: true },
    { name: 'Focus', icon: 'focus', value: 'Steady aim', tag: '×3', ms: 3000 },
    { name: '<Guard>', icon: 'guard', value: 'A & B', tag: 'Passive' },
  ]);
  assert.match(details, /sfBuff cooling/);
  assert.match(details, /14\.6s/);
  assert.match(details, /width:80\.00%/);
  assert.match(details, /×3 · 3\.0s/);
  assert.match(details, /&lt;Guard&gt;.*A &amp; B.*Passive/);
});

test('the 54 memories stay distinct, short and compatible with the existing weapon issue', () => {
  const seen = new Set<string>();
  for (let origin = 0; origin < 9; origin++)
    for (let path = 0; path < 6; path++) {
      const line = memoryOf({ origin, path }, []);
      assert.ok(line.memory.length <= 126);
      assert.doesNotMatch(line.memory, /undefined|pledge/);
      assert.equal(line.issued, 'Random issue');
      seen.add(line.memory);
    }
  assert.equal(seen.size, 54);
});

test('speech has its own gain and defaults to full level on an older save', () => {
  const old = readPrefs('{"volume":0.47}', false);
  const muted = readPrefs('{"volume":0.47,"speech":0}', false);
  assert.equal(muted.speech, 0);
  assert.equal(muted.volume, 0.47);
  assert.equal(readPrefs('{"volume":1,"speech":8}', false).speech, 1);
  assert.equal(readPrefs('{"volume":0.47,"speech":-8}', false).speech, 0);
  assert.match(pausedCard(pausedAt('breach'), old), /id="speech"[^>]* value="1"/);
  assert.match(pausedCard(pausedAt('breach'), muted), /id="speech"[^>]* value="0"/);
});
