import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileOf, runAt } from './shellForTests.ts';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import { stageOf } from '../platform/introStage.ts';
import type { RackState } from '../rules/mission.ts';
import { OrbitDialogue, reports } from '../mission/dialogue.ts';
import { intakeGuide } from '../mission/scene/intake.ts';
import { transmatGuide } from '../mission/scene/guidance.ts';

const intro = { seed: 83544, livery: 0, vessel: '', commander: false };
const profile = fileOf({ alias: 'BridgeOfficer', intro, starter: '' });
const closed: RackState = { broken: -1, supply: { x: -1.65, z: 304 }, slots: [], near: -1, taken: -1 };

test('the field channel uses the crew callsign, and the same soldier hears the report on deck', () => {
  const channel = new OrbitDialogue();
  const { call } = fieldIdentity(profile);
  assert.notEqual(call, profile.alias);
  const read = (step: Parameters<typeof runAt>[0], age: number) =>
    channel.read(runAt(step, { profile, t: age, age }), false).say;
  assert.match(read('survey', 2), /Command, Search Four/);
  assert.match(read('descent', 8), /^Commander ·/);
  const radio = read('radio', 1);
  assert.ok(radio.includes(call));
  assert.doesNotMatch(radio, /Venn|Iron Vow|BridgeOfficer/);
  assert.match(read('emerge', 2), /Commander, are those ours/);
  assert.equal(read('boarding', 4), '');
  const report = read('meeting', 1);
  assert.ok(report.includes(call) && report.includes('Hale'));
  assert.equal(read('meeting', 5), 'Commander · ' + reports[0]);
});

test('the blocked route discloses no armory, including if the player idles or misses the seal', () => {
  const run = runAt('search', { profile, rack: closed, gun: null, frag: null, furthestZ: 311 });
  const approaching = { ...run.p, z: 311 };
  const channel = new OrbitDialogue();
  const line = channel.read({ ...run, p: approaching }, false);
  assert.match(line.say, /weld/);
  assert.doesNotMatch(line.say, /rifle|armory|Venn/i);
  for (const [touch, pad, key] of [
    [true, false, 'Throw'],
    [false, true, 'RB'],
    [false, false, 'G'],
  ] as const) {
    const stock = intakeGuide(run, touch, pad)!;
    assert.equal(stock.z, closed.supply.z);
    const aim = intakeGuide({ ...run, frags: 1 }, touch, pad)!;
    assert.equal(aim.z, 300);
    assert.ok(aim.action.startsWith(key));
    const live = intakeGuide({ ...run, frag: { age: 0.6 } }, touch, pad)!;
    assert.match(live.action, /Stay back/);
    assert.doesNotMatch(JSON.stringify([stock, aim, live]), /rifle|armory|weapon/i);
    assert.deepEqual(intakeGuide({ ...run, frag: { age: 5 } }, touch, pad), stock);
  }
  const slots: RackState['slots'] = [
    { x: -2.92, z: 298.2, weapon: 'Claret', variant: 0, foundry: 'Crimson', sight: 1 },
    { x: 2.92, z: 298.2, weapon: 'Sentry', variant: 1, foundry: 'Dorset', sight: 2 },
  ];
  const rack = { ...closed, broken: 1.5, slots, near: 1 };
  const note = { who: 'Visor', born: run.t - 0.3, end: run.t + 2, text: 'Armory', tag: null };
  const blast = { ...run, rack: { ...rack, broken: 0.3, near: -1 }, note };
  assert.doesNotMatch(JSON.stringify(intakeGuide(blast, false, false)), /armory/i);
  assert.equal(channel.read(blast, false).note, null);
  const reveal = { ...note, born: run.t + 0.9, end: run.t + 2.9 };
  const seen = { ...blast, t: run.t + 1.2, rack: { ...rack, near: -1 }, note: reveal };
  assert.deepEqual(channel.read(seen, false), { note: null, say: '' });
  assert.equal(intakeGuide(seen, false, false)?.order, 'Choose a weapon');
  assert.equal(channel.read({ ...seen, rack }, false).note, null);
  assert.match(intakeGuide({ ...run, rack }, true, false)!.action, /Use.+Sentry.+RIFLE/);
  assert.equal(intakeGuide({ ...run, step: 'breach', rack }, false, false), undefined);
});

test('transmit does not presuppose a ship name or unlock a playable deck during commissioning', () => {
  const run = runAt('extract', { profile });
  const guide = transmatGuide({ ...run, p: { ...run.p, z: -101 } }, false, false);
  assert.match(guide.action, /transmit/);
  assert.doesNotMatch(JSON.stringify(guide), /Iron Vow/);
  for (const step of ['commission', 'boarding', 'create', 'history']) {
    const stage = stageOf(step);
    assert.ok(stage.homeward && !stage.play && !stage.combat);
    assert.equal(stage.skippable, step === 'boarding');
    assert.equal(stage.form, step === 'boarding' ? null : step);
  }
});
