import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sameAssignment, sameTerrain } from '../../../shared/rooms/rally.ts';
import { After, ageSites, recordSite, surveyOf } from '../../../shared/war/aftermath.ts';
import { causeOf } from '../../../shared/war/cause.ts';
import { report } from '../../../shared/war/war.ts';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';
import { shiftArrival } from '../mission/operations/expeditionGround.ts';
import { warOf } from '../net/warLink.ts';
import { inherited } from '../platform/afterWords.ts';
import { regionalBattle } from '../mission/operations/conquestPlan.ts';
import { battles } from '../platform/battle.ts';
import { toldNews } from './frontWords.ts';

const region = 'nacre/east-pier';
const mission = { region, opened: HOUR_NOW, level: 2, pledges: ['Crimson'] as const };
const start = warWith({ region, attacker: 'Lattice', defender: 'Crimson' });

test('the same outbreak reaches the room, war feed, briefing, debrief and subsequent faction battle', () => {
  const { war, moved } = report(start, {
    ...mission,
    id: 'lost',
    out: false,
    observation: { kind: 'hold', lost: true },
  });
  const heard = warOf({ ...war, counted: undefined });
  assert.ok(heard);
  const field = causeOf({ ...heard, counted: [] }, region, 'hold', ['Crimson']);
  assert.ok(typeof field !== 'string' && field.field);
  assert.equal(field.field.after, After.infested);
  const changed = war.counted[0]!.change!;
  const result = toldNews(
    { number: 1, at: region, moved, bar: 0.5, settled: undefined, change: changed },
    field,
    'East Pier',
  );
  assert.match(result.text, /The front did not move.*infested/);
  assert.equal(result.front.share, null);
  const next = warWith({ region, attacker: 'Jovian', defender: 'Crimson' });
  const plan = causeOf({ ...next, aftermath: heard.aftermath! }, region, 'conquest', ['Crimson']);
  assert.ok(typeof plan !== 'string' && plan.sides?.after);
  assert.match(inherited({ kind: 'conquest', after: plan.sides.after }), /breaches/);
  for (const seed of [9, 101, 238]) {
    assert.equal(regionalBattle(seed, 0, plan.sides.after), 0);
    for (const level of [1, 2, 3, 4])
      assert.equal(battles[regionalBattle(seed, level, plan.sides.after)]?.key, 'three-way');
  }
  assert.equal(warOf({ ...war, aftermath: { [region]: { infested: war.hour + 1 } } })?.aftermath, undefined);
});

test('the same rescued crew reaches the Expedition timer and the Defense briefing', () => {
  const { war } = report(start, {
    ...mission,
    id: 'rescue',
    out: true,
    observation: { kind: 'open', engineers: true },
  });
  const shift = causeOf(war, region, 'expedition', ['Crimson']);
  const defense = causeOf(war, region, 'hold', ['Crimson']);
  assert.ok(typeof shift !== 'string' && shift.interior);
  assert.ok(typeof defense !== 'string' && defense.field);
  for (const level of [0, 1, 2, 3, 4]) assert.equal(shiftArrival(level) - shiftArrival(level, shift.interior), 6);
  assert.match(inherited({ kind: 'expedition', after: shift.interior }), /6s/);
  assert.match(inherited({ kind: 'hold', field: defense.field }), /gates/);
});

test('the room and the war feed agree on which of the 32 regional combinations change a landing', () => {
  const contest = warWith({ region, attacker: 'Jovian', defender: 'Crimson' });
  const flight = { at: region, won: 0, day: 100, level: 2 };
  const { power, engineers, infested, intel, crossing } = After;
  for (const [kind, relevant] of [
    ['open', power | engineers | infested | intel | crossing],
    ['hold', power | engineers | infested | intel],
    ['expedition', engineers | infested],
    ['conquest', infested],
  ] as const) {
    const original = kind === 'conquest' ? contest : start;
    const before = causeOf(original, region, kind, mission.pledges);
    assert.ok(typeof before !== 'string');
    const initial = { ...flight, kind, cause: before };
    for (let mask = 0; mask < 32; mask++) {
      let war = recordSite(
        original,
        region,
        { kind: 'expedition', power: !!(mask & power), intel: !!(mask & intel) },
        !!(mask & crossing),
      ).war;
      if (mask & engineers) war = recordSite(war, region, { kind: 'open', engineers: true }).war;
      if (mask & infested) war = recordSite(war, region, { kind: 'hold', lost: true }).war;
      const page = warOf({ ...war, counted: undefined });
      assert.ok(page);
      const cause = causeOf(war, region, kind, mission.pledges);
      assert.ok(typeof cause !== 'string');
      const context = kind + ' / ' + mask;
      assert.deepEqual(causeOf({ ...page, counted: [] }, region, kind, mission.pledges), cause, context);
      const expected = relevant & mask;
      assert.equal(cause.field?.after ?? cause.sides?.after ?? cause.interior ?? 0, expected, context);
      const current = { ...flight, kind, cause };
      assert.equal(sameAssignment(initial, current), !expected, context);
      assert.equal(sameTerrain(initial, current), !expected, context);
      const expired = ageSites({ ...war, hour: war.hour + 72 });
      assert.deepEqual(expired.aftermath ?? {}, {}, context);
      assert.equal(surveyOf(war, region).flags, mask, 'aging the campaign must leave the launch snapshot intact');
    }
  }
});
