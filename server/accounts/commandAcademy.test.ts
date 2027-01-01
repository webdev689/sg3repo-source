import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { encodePlan, matchesPlan } from '../../shared/commandPlan.ts';
import { acceptSample } from '../../shared/commandSample.ts';
import { fit, readExamples, simulate, source, train } from '../../tools/stargrim/academy.ts';
import { inclination, suggestion } from './commandAcademy.ts';
import { proposals } from './commandAcademyData.ts';
import { discoveries, observe, propose } from './commandDiscovery.ts';
import { identity, startWatch } from './commandPopulation.ts';
import { rehearseFlight } from './commandRehearsal.ts';
import { linkUnions } from './commandSociety.ts';
import { prepare } from './commandVessel.ts';
import { HOUR } from './limits.ts';

test('the default two-year run reproduces the shipped table and improves over a uniform choice on fresh campaigns', () => {
  const { advice, scores, training, validation, days } = train();
  assert.ok(training >= 2000 && days === 730);
  assert.equal(scores.social.trials, validation * days);
  for (const { trained, uniform } of Object.values(scores)) assert.ok(trained > uniform);
  const saved = readFileSync(new URL('./commandAcademyData.ts', import.meta.url), 'utf8');
  if (!saved.startsWith('// Includes anonymous examples.')) assert.equal(saved, source(advice));
  for (const key of ['strategy', 'social', 'schedule', 'market'] as const)
    for (const flag of [false, true]) assert.ok(Math.abs(inclination(key, flag)) <= 8);
  assert.equal(proposals.length, 64);
  for (let context = 0; context < 64; context++) assert.ok(matchesPlan(suggestion(context)!, context));
  assert.equal(suggestion(64), undefined);
  assert.equal(suggestion(0.5), undefined);
});

test('a bounded anonymous decision and replay feed updates only the affected choices', () => {
  const social = { domain: 'social', flag: true, action: true, score: 100 };
  const sample = acceptSample(19 | (3 << 6) | (2 << 9) | (1 << 17) | (1 << 16), 0, 1, undefined)!;
  const lines =
    [social, { domain: 'mission', samples: [sample] }].map((value) => JSON.stringify(value)).join('\n') + '\n';
  const input = readExamples(lines.repeat(32));
  assert.equal(input.count, 64);
  const model = simulate(444, 32);
  const initial = fit(model);
  const after = fit(model, input.result);
  assert.equal(after.preferences.social[1], 8);
  assert.equal(after.preferences.social[0], initial.preferences.social[0]);
  assert.deepEqual(after.preferences.market, initial.preferences.market);
  assert.equal(after.proposals[19], 11);
  assert.notEqual(after.proposals[19], initial.proposals[19]);
  for (const raw of [
    { ...social, player: 'private' },
    { ...social, score: 101 },
    { ...social, flag: 1 },
    { ...social, action: 'true' },
    { ...social, domain: '__proto__' },
    { ...social, score: 0.1 },
    { domain: 'mission', samples: [{ ...sample, slot: 1 }] },
    { domain: 'mission', samples: [{ ...sample, plan: 0 }] },
    { domain: 'mission', samples: Array(5).fill(sample) },
  ])
    assert.throws(() => readExamples(lines + JSON.stringify(raw)), /Invalid anonymous example at line 3$/);
  assert.throws(() => readExamples('private'), /Invalid anonymous example at line 1$/);
  assert.throws(() => readExamples(''));
  assert.throws(() => readExamples('x'.repeat(1025)));
});

test('trained recommendations consume an existing practice slot without awarding a field result', () => {
  const hour = 504002;
  const row = startWatch()[0]!;
  const issued = prepare(row, identity(0), hour * HOUR)!.issued;
  const previous = [row.sorties, row.wins, row.bank, row.xp];
  const selected = suggestion(17)!;
  assert.notEqual(propose(0, row, 17, hour), selected);
  rehearseFlight(0, row, hour, issued, 1, [0, 1], true, { injury: false, dead: false });
  assert.equal(row.research!.pages[0]![0], selected);
  assert.equal(row.research!.n, 3);
  const found = discoveries(0, row, hour).find((item) => item.plan === selected)!;
  assert.equal(found.field, 0);
  assert.ok(found.practice > 0);
  assert.deepEqual([row.sorties, row.wins, row.bank, row.xp], previous);
});

test('an eligible Union exercise comes before general advice and a witnessed example takes precedence over both', () => {
  for (const witnessed of [false, true]) {
    const hour = 504033;
    const rows = startWatch();
    const row = rows[0]!;
    const plan = encodePlan(63, 48, 3, 2);
    const witness = encodePlan(63, 19, 1, 3);
    row.society = {
      key: 'V',
      at: hour - 1,
      esteem: 50,
      habits: [0, 0, 0, 0, 0],
      focus: 'care',
      memories: [],
      exercise: [hour - 1, 1, plan, 80],
    };
    linkUnions(rows, () => 'V');
    const issued = prepare(row, identity(0), hour * HOUR)!.issued;
    if (witnessed) observe(0, row, 19, witness, 80, hour - 1, 'observed');
    rehearseFlight(0, row, hour, issued, 1, [0, 1], true, { injury: false, dead: false });
    const result = discoveries(0, row, hour).find((view) => view.plan === (witnessed ? witness : plan))!;
    assert.ok(result.practice > 0);
    assert.equal(result.field, 0);
    assert.equal(result.observed, Number(witnessed));
  }
});
