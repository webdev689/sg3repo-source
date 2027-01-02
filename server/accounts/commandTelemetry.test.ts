import assert from 'node:assert/strict';
import { test } from 'node:test';
import { steps } from '../../shared/commandPlan.ts';
import { fitTelemetry } from '../../tools/stargrim/telemetry.ts';
import { inclination, suggestion } from './commandAcademy.ts';
import { learnedMission, missionInterest, sessionBias } from './commandTelemetry.ts';

const cell = (domain: string, context: number, choice: string | number, players: number, successes: number) =>
  JSON.stringify({ domain, context, choice, players, successes });

test('aggregate choices affect posting, rehearsal, reserves, session length and the reaction to a defeat', () => {
  const input = [
    cell('mission', 0, 'open', 200, 150),
    cell('mission', 0, 'hold', 25, 8),
    cell('market', 0, 'buy', 200, 160),
    cell('market', 0, 'save', 25, 12),
    cell('session', 0, 'short', 200, 160),
    cell('session', 0, 'long', 25, 12),
    cell('failure', 1, 'retry', 200, 170),
    cell('failure', 1, 'rest', 25, 15),
    cell('combat', 17, 11, 200, 160),
    cell('combat', 17, 6, 25, 11),
  ];
  const table = fitTelemetry(input.join('\n'));
  assert.deepEqual(fitTelemetry(input.reverse().join('\n')), table);
  assert.ok(!JSON.stringify(table).includes('players'));
  assert.ok(missionInterest(['hold'], false, table) < 0);
  assert.ok(missionInterest(['open'], false, table) > 0);
  assert.equal(missionInterest(['open'], true, table), 0);
  assert.equal(learnedMission(['conquest'], 432, false, table), 'conquest');
  const selections = Array.from({ length: 100 }, (_value, index) =>
    learnedMission(['open', 'hold'], index, false, table),
  );
  assert.ok(selections.filter((kind) => kind === 'open').length > 50);
  assert.ok(selections.includes('hold'));
  assert.ok(inclination('market', false, table) > inclination('market', false, {}));
  assert.ok(inclination('strategy', true, table) > inclination('strategy', true, {}));
  assert.equal(inclination('strategy', false, table), inclination('strategy', false, {}));
  assert.equal(sessionBias(false, table), -1);
  assert.equal(sessionBias(true, table), 1);
  assert.deepEqual(steps(suggestion(17, table)!), [3, 2]);
  assert.equal(suggestion(18, table), suggestion(18, {}));
});

test('raw, identifying, sparse, duplicated and ambiguous decisions never enter the academy', () => {
  const common = cell('mission', 0, 'open', 100, 60);
  for (const invalid of [
    'not JSON',
    'null',
    common,
    common.replace('}', ',"account":"private"}'),
    cell('mission', 0, 'hold', 24, 12),
    cell('mission', 0, 'hold', 25, 26),
    cell('combat', 64, 1, 25, 15),
    cell('combat', 1, 25, 25, 15),
    cell('failure', 0, 'retry', 25, 12),
    cell('mission', 1, 'not a mission', 25, 12),
    cell('constructor', 1, 'open', 25, 12),
  ])
    assert.throws(() => fitTelemetry(common + '\n' + invalid), /^Error: Invalid aggregate on line 2$/);
  assert.throws(() => fitTelemetry(common), /alternatives/);
  assert.throws(() => fitTelemetry('x'.repeat(1024 * 1024 + 1)), /1 MiB/);
  const rejected = fitTelemetry([cell('combat', 17, 1, 200, 45), cell('combat', 17, 6, 40, 39)].join('\n'));
  assert.equal(rejected.combat, undefined);
});
