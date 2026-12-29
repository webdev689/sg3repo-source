import assert from 'node:assert/strict';
import { test } from 'node:test';
import { After, ageSites, surveyOf, validAftermath, type Evidence } from './aftermath.ts';
import { causeOf } from './cause.ts';
import { report, step, type Result, type War } from './war.ts';
import { HOUR_NOW as hour, warWith } from './warForTests.ts';

const region = 'nacre/east-pier';
const local = () => warWith({ region, attacker: 'Lattice', defender: 'Crimson', bar: 0.89 });
const battle = () => warWith({ region, attacker: 'Jovian', defender: 'Crimson' });
const mission = (id: string, observation: Evidence, out = true): Result => ({
  id,
  region,
  opened: hour,
  out,
  observation,
  level: 0,
  pledges: ['Jovian'],
});
const survey = (war: War, kind: 'open' | 'hold' | 'expedition' | 'conquest') => {
  const cause = causeOf(war, region, kind, ['Jovian']);
  assert.ok(typeof cause !== 'string');
  return cause;
};
const loss = mission('fallen', { kind: 'hold', lost: true }, false);
const record = mission('tape', { kind: 'expedition', intel: true, power: true });

test('a fallen machine changes the next front without paying a victory or changing the current balance', () => {
  const before = local();
  const { war, moved } = report(before, loss);
  assert.equal(moved, 0);
  assert.equal(war.fronts, before.fronts);
  assert.equal(war.recent, before.recent);
  assert.equal(war.posts, before.posts);
  assert.equal(war.fleets, before.fleets);
  assert.equal(report(war, loss).war, war);
  assert.equal(survey(war, 'expedition').interior, After.infested);
  assert.equal(survey(war, 'open').field?.after, After.infested);
  assert.equal(survey({ ...war, fronts: battle().fronts }, 'conquest').sides?.after, After.infested);
  const restored = report(
    war,
    mission('restored', { kind: 'hold', lost: false, reclaimed: survey(war, 'hold').revision! }),
  );
  assert.equal(survey(restored.war, 'hold').field?.after, undefined);
  assert.equal(restored.war.counted[0]?.change?.cleared, After.infested);
});

test('the recorder leads to one hunt, engineers provide lasting help, and the radio ignores a stale return', () => {
  const first = report(local(), record).war;
  assert.equal(survey(first, 'open').field?.after, After.intel | After.power);
  assert.equal(survey(first, 'expedition').interior, undefined);
  const target = survey(first, 'open').revision!;
  const hunt = mission('hunt', { kind: 'open', engineers: true, target });
  const second = report(first, hunt).war;
  assert.equal(survey(second, 'open').field?.after, After.engineers | After.power);
  assert.equal(survey(second, 'hold').field?.after, After.engineers | After.power);
  assert.equal(survey(second, 'expedition').interior, After.engineers);
  assert.equal(report(second, hunt).war, second);
  const another = report(second, { ...record, id: 'new' }).war;
  const late = report(another, { ...hunt, id: 'late' }).war;
  assert.equal(survey(late, 'open').field?.after, After.engineers | After.intel | After.power);
  assert.equal(surveyOf(late, 'vitria/pale-shards').flags, 0);
  assert.equal(validAftermath(late.aftermath!, hour), true);
  assert.equal(surveyOf(ageSites({ ...late, hour: hour + 48 }), region).flags, After.engineers | After.power);
  assert.deepEqual(ageSites({ ...late, hour: hour + 72 }).aftermath, {});
});

test('actual crossing damage outlasts the quiet period, while the repair schedule remains intact', () => {
  const fought = report(battle(), {
    id: 'bridge',
    region,
    opened: hour,
    out: false,
    level: 1,
    pledges: ['Jovian'],
    battle: { held: 0, report: 1 << 9 },
  }).war;
  assert.equal(fought.battlefields?.[region]?.crossing, hour + 6);
  const later = { ...local(), hour: hour + 37, aftermath: fought.aftermath! };
  assert.equal(survey(later, 'open').field?.after, After.crossing);
  assert.equal(survey(later, 'hold').field?.after, undefined);
  assert.equal(survey({ ...later, hour: hour + 72 }, 'open').field?.after, undefined);
});

test('old, malformed, impossible or wrong-front evidence cannot create a local condition', () => {
  const before = local();
  for (const bad of [
    { ...record, opened: hour - 1 },
    { ...loss, out: true },
    { ...loss, battle: { held: 1, report: 1 } },
    { ...record, fleet: { hour, secured: true } },
    { ...record, out: false },
    mission('failure', { kind: 'open', engineers: true }, false),
    mission('bad', { kind: 'open', engineers: false, target: -1 }),
  ]) {
    assert.equal(report(before, bad).war, before);
  }
  const fight = battle();
  assert.equal(report(fight, record).war, fight);
  assert.equal(validAftermath({ [region]: { target: 1, intel: hour + 49 } }, hour), false);
  assert.equal(validAftermath({ unknown: { engineers: hour + 1 } }, hour), false);
  const left = report(before, mission('cut', { kind: 'expedition', power: true, intel: false }, false)).war;
  assert.equal(survey(left, 'open').field?.after, After.power);
});

test('restoring the grid while a team is in the field does not revoke its target or revive a later one', () => {
  const tagged = report(local(), mission('first', { kind: 'expedition', intel: true, power: false })).war;
  const target = survey(tagged, 'open').revision!;
  const lit = report(tagged, mission('grid', { kind: 'expedition', intel: false, power: true })).war;
  assert.equal(survey(lit, 'open').revision, target);
  const done = report(lit, mission('finish', { kind: 'open', target, engineers: false })).war;
  assert.equal(survey(done, 'open').field?.after, After.power);
});

test('a save already advanced to the deadline retires old serials without losing a live grid or rewriting it', () => {
  const snapshot = {
    ...local(),
    siteSerial: 4,
    aftermath: {
      [region]: { intel: hour, target: 3, power: hour + 24 },
      'vitria/pale-shards': { infested: hour - 1, outbreak: 4 },
    },
  };
  assert.equal(surveyOf(snapshot, region).target, undefined);
  assert.equal(surveyOf(snapshot, 'vitria/pale-shards').outbreak, undefined);
  const current = step(snapshot, hour);
  assert.deepEqual(current.aftermath, { [region]: { power: hour + 24 } });
  assert.equal(validAftermath(current.aftermath!, hour), true);
  assert.equal(ageSites(current), current);
  assert.equal(current.siteSerial, 4);
  assert.equal(snapshot.aftermath[region].target, 3);
  const again = report(current, record).war;
  assert.equal(survey(again, 'open').revision, 5);
  assert.equal(again.aftermath?.[region]?.power, hour + 24);
  const late = report(again, mission('late', { kind: 'open', engineers: false, target: 3 })).war;
  assert.equal(survey(late, 'open').revision, 5);
});

test('a cleared outbreak cannot be cleared again by a late squad after a second loss in the same hour', () => {
  const siege = report(local(), loss).war;
  const reclaimed = survey(siege, 'hold').revision!;
  const win = mission('first', { kind: 'hold', lost: false, reclaimed });
  const safe = report(siege, win).war;
  const again = report(safe, { ...loss, id: 'later' }).war;
  const current = survey(again, 'hold').revision!;
  assert.notEqual(current, reclaimed);
  const late = report(again, { ...win, id: 'late' }).war;
  assert.equal(survey(late, 'hold').revision, current);
  assert.equal(late.counted[0]?.change, undefined);
});
