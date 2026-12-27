import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Host } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { fieldLock, objective } from './lockHud.ts';
import { screenOf } from './screen.ts';

const p = { x: 0, z: 0, stam: 80, motion: { kind: 'ground', height: 2 } };
function boss(phase = 3, x = 0, finish = 1.3) {
  const at = { x, z: 0 };
  return {
    kind: 'bulwark',
    form: 'tyrant',
    wind: true,
    t: 1,
    hp: 120,
    mask: 0,
    volley: { start: 0, finish, radius: 1, phase, tracks: [[at, at]] },
  };
}

function draw(host: unknown[], patch: Record<string, unknown> = {}, vault = false) {
  const labels: string[] = [];
  const ctx = new Proxy(
    {
      measureText: (text: string) => ({ width: text.length * 6 }),
      fillText(text: string) {
        labels.push(text);
      },
    },
    { get: (o, k): unknown => Reflect.get(o, k) ?? (() => {}) },
  );
  const screen = screenOf({ width: 1480, height: 828, ratio: 2, safe: [4, 30, 17, 42] });
  const run = { host, p, t: 1, craters: [], ...patch };
  setFrame({ ctx, run, screen, field: { height: () => 2 }, touchMode: true, padMode: false } as unknown as Frame);
  if (vault) objective(host[0] as Host);
  else fieldLock();
  return labels;
}

test('the earliest dangerous strike outranks an earlier safe one regardless of spawn order', () => {
  const threats = [boss(5, 2, 1.1), boss(2, 0, 1.4), boss()];
  for (const host of [threats, threats.toReversed()]) assert.deepEqual(draw(host), ['LOW SWEEP', '0.3s', 'JUMP']);
  assert.deepEqual(draw([threats[0]]), ['CROWN', '0.1s', 'CLEAR']);
});

test('only live locks before impact warn a standing soldier', () => {
  const e = boss();
  const strike = { ...e, wind: false, status: 'attack' };
  assert.deepEqual(draw([strike]), ['LOW SWEEP', '0.3s', 'JUMP']);
  assert.deepEqual(
    draw([
      { ...e, hp: 0 },
      { ...e, t: -1 },
      { ...strike, dealt: true },
      { ...e, wind: false },
      { ...e, volley: { ...e.volley, start: 1.1 } },
      boss(5, 0, 1),
      boss(2, 6),
    ]),
    [],
  );
  assert.deepEqual(draw([e], { dead: true }), []);
  assert.deepEqual(draw([e], { squad: { fall: {} } }), []);
});

test('a mounted, throwing or reviving soldier is never told to jump', () => {
  for (const patch of [
    { ride: {} },
    { action: 'throw' },
    { action: 'frag' },
    { squad: { me: 2, mates: [{ fall: { by: 2 } }] } },
  ])
    assert.deepEqual(draw([boss()], patch), ['LOW SWEEP', '0.3s', 'MOVE']);
});

test('the vault keeps the remaining target visible through temporary armor', () => {
  for (const [mask, target] of [
    'Break both shoulders',
    'Break right shoulder',
    'Break left shoulder',
    'Shoot the core',
  ].entries()) {
    const objectiveAt = (shattered: number) => draw([{ hp: 54, mask, shattered }], {}, true);
    assert.deepEqual(objectiveAt(1.1), [target]);
    if (mask) assert.deepEqual(objectiveAt(0.5), [target + '    /    75% less damage']);
  }
});

test('a lower deck shields the soldier only beyond the shock depth', () => {
  const at = (height: number) => draw([boss()], { p: { ...p, motion: { ...p.motion, height } } });
  assert.deepEqual(at(0.79), ['LOW SWEEP', '0.3s', 'CLEAR']);
  assert.deepEqual(at(0.8), ['LOW SWEEP', '0.3s', 'JUMP']);
});
