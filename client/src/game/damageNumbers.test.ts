import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sparked } from './sparks.ts';
import type { MissionEvent } from '../rules/mission.ts';
import { basis, project } from '../mission/render/geometry.ts';
import type { Particle, Run } from '../mission/run.ts';
import { damageLabels } from '../mission/scene/damageNumbers.ts';
import { edges, REF_SCREEN, type Screen } from '../mission/scene/screen.ts';

type Hit = Extract<MissionEvent, { kind: 'damage' }>;
const contact = (patch: Partial<Hit> = {}): Hit => ({
  kind: 'damage',
  id: 1,
  born: 1,
  amount: 11.875,
  result: 'weak',
  x: 0,
  y: 1.6,
  z: 191,
  ...patch,
});
const tick = (sparks: Particle[], t: number, events: MissionEvent[], enabled = true) =>
  sparked(sparks, { step: 'boss', t: t - 1 / 60 }, { t }, events, enabled);
function show(
  sparks: Particle[],
  t = 1,
  steady = false,
  screen: Screen = REF_SCREEN,
  walls: Run['walls'] = [],
  yaw = 0,
) {
  const cam = { x: 0, y: 1.6, z: 201, pitch: 0, yaw };
  return damageLabels(
    { fx: sparks, t, walls, step: 'breach' } as unknown as Run,
    { cam, project: (x, y, z) => project(cam, basis(cam), x, y, z, screen.width, screen.height) },
    edges(screen),
    steady,
  );
}

test('a fast burst sums raw damage per victim, separates outcomes and closes its window from the first contact', () => {
  const sparks = tick([], 1, [contact({ amount: 2.4 }), contact({ id: 2, amount: 3 })]);
  const second = tick(sparks, 1.1, [contact({ born: 1.1, amount: 2.4 })]);
  assert.deepEqual(
    show(second, 1.1).map((n) => n.value),
    ['3', '5'],
  );
  const third = tick(second, 1.2, [contact({ born: 1.2 }), contact({ born: 1.2, result: 'break', amount: 0.23 })]);
  assert.deepEqual(
    show(third, 1.2).map((n) => [n.result, n.value]),
    [
      ['break', '<1'],
      ['weak', '12'],
      ['weak', '3'],
      ['weak', '5'],
    ],
  );
  assert.deepEqual(
    show(sparks).map((n) => n.value),
    ['3', '2'],
    'a later tick cannot edit an earlier frame',
  );
});

test('pause, fade, reduced motion and expiry all follow the simulation clock', () => {
  const sparks = tick([], 1, [contact({ result: 'kill', amount: 18 })]);
  const first = show(sparks)[0]!;
  assert.deepEqual(show(sparks)[0], first);
  assert.equal(first.result, 'kill');
  assert.ok(show(sparks, 1.4)[0]!.y < first.y);
  assert.deepEqual(show(sparks, 1, true), show(sparks, 1.4, true));
  assert.ok(show(sparks, 1.7)[0]!.alpha < 0.3);
  assert.deepEqual(show(sparks, 1.8), []);
  assert.deepEqual(show(tick(sparks, 1.9, []), 1.9), []);
});

test('clears respect event order, and scene changes, rewinds and the disabled setting discard old hits', () => {
  const hit = contact();
  const clear = { kind: 'clear' } as const;
  assert.deepEqual(show(tick([], 1, [hit, clear])), []);
  assert.equal(show(tick([], 1, [clear, hit])).length, 1);
  assert.deepEqual(show(tick([], 1, [hit, { kind: 'scene', step: 'exit', prev: 'boss' }])), []);
  assert.deepEqual(show(tick([], 1, [hit], false)), []);
  const sparks = tick([], 1, [hit]);
  assert.deepEqual(show(tick(sparks, 1.1, [], false), 1.1), []);
  const rewind = sparked(sparks, { t: 1.1, step: 'boss' }, { t: 1 }, []);
  assert.deepEqual(show(rewind), []);
});

test('camera projection follows the impact, clips behind walls and ignores misses and fully blocked hits', () => {
  const sparks = tick([], 1, [
    contact(),
    contact({ amount: 0, id: 2 }),
    contact({ z: 203, id: 3 }),
    contact({ x: 100, id: 4 }),
  ]);
  assert.equal(show(sparks).length, 1);
  const wall = { x: 0, y: 0, z: 196, w: 4, d: 1, high: 3, kind: 'frag', broken: -1 } as const;
  assert.deepEqual(show(sparks, 1, false, REF_SCREEN, [wall]), []);
  assert.equal(show(sparks, 1, false, REF_SCREEN, [{ ...wall, broken: 0 }]).length, 1);
  assert.ok(show(sparks, 1, false, REF_SCREEN, [], 0.15)[0]!.x < show(sparks)[0]!.x);
});

test('crowded impacts keep the centre clear on phone, tablet and desktop and cap the history', () => {
  const sparks = tick(
    [],
    1,
    Array.from({ length: 25 }, (_slot, id) => contact({ id, amount: id + 1 })),
  );
  for (const screen of [
    REF_SCREEN,
    { width: 768, height: 576, safe: [0, 0, 14, 0] },
    { width: 970, height: 432, safe: [0, 45, 8, 30] },
  ] as const) {
    const labels = show(sparks, 1, false, screen);
    assert.equal(labels[0]!.value, '25');
    assert.ok(labels.length <= 4);
    for (const [i, a] of labels.entries()) {
      assert.ok(Math.hypot(a.x - screen.width / 2, a.y - screen.height / 2) > 32);
      for (const b of labels.slice(i + 1)) assert.ok(Math.abs(a.y - b.y) >= 21);
    }
  }
  const spread = tick(
    [],
    1,
    Array.from({ length: 15 }, (_slot, id) => contact({ id, x: (id - 7) * 1.22 })),
  );
  assert.equal(show(spread, 1, false, { width: 1280, height: 432, safe: [0, 0, 0, 0] }).length, 12);
});
