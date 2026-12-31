import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { VehicleState } from '../../rules/vehicles.ts';
import type { Host } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { fieldLock, objective } from './lockHud.ts';
import { REF_SCREEN, screenOf } from './screen.ts';

const [rupture, wave] = [1, 3];
/** What the strip tells the player to do about a walker's blow that lands along the line `z` in `rest` seconds. The
 *  ground is 18 m up. */
function told(phase: number, rest: number, z: number, state: object, prefs = {}) {
  const words: string[] = [];
  const ctx = new Proxy(
    {},
    { get: (_, name) => (word: string) => void (name === 'fillText' && words.push(word)), set: () => true },
  );
  const lane = [
    { x: -9, z },
    { x: 9, z },
  ];
  const volley = { tracks: [lane], start: 64, finish: 65 + rest, radius: 1.25, phase };
  const run = {
    ...{ t: 65, craters: [], host: [{ kind: 'bulwark', hp: 50, wind: true, volley }] },
    p: { x: 0, z: 0, stam: 70, motion: { kind: 'ground', height: 18, velocity: 0 } },
    ...state,
  };
  setFrame({ run, ctx, prefs, field: { height: () => 18 }, screen: REF_SCREEN } as unknown as Frame);
  assert.ok(fieldLock());
  return words.at(-1);
}

/** In a hull whose rider's feet are as high as the seat. */
const riding = (hull: { frame?: string; y?: number; yaw?: number; roam?: Partial<VehicleState['roam']> } = {}) => ({
  p: { x: 0, z: 0, stam: 70, motion: { kind: 'ground', height: 19.42, velocity: 0 } },
  ride: { id: 7 },
  vehicles: [{ id: 7, frame: 'panther', x: 0, y: 18, z: 0, yaw: 0, wrecked: null, ...hull }],
});

test('in a vehicle a walker’s lock says what the hull must do, not what a soldier on foot must', () => {
  for (const rest of [1.2, 0.4, 0.1]) assert.equal(told(wave, rest, 0, riding()), 'MOVE', `a low wave in ${rest} s`);
  assert.equal(told(rupture, 1, 2.3, riding()), 'MOVE', 'across the tail alone');
  assert.equal(told(rupture, 1, 3.8, riding()), 'CLEAR', 'behind the tail');
  assert.equal(told(rupture, 1, 2.5, riding({ yaw: Math.PI / 2 })), 'MOVE', 'along the flank');
  assert.equal(told(rupture, 1, 2.6, riding({ yaw: Math.PI / 2 })), 'CLEAR', 'off the flank');
});

test('a Mastiff’s jets carry it over a walker’s blow only where it is still up as that lands', () => {
  const flying = (y: number, vy: number) => riding({ frame: 'mastiff', y: 18 + y, roam: { vy } });
  assert.equal(told(rupture, 0.4, 0, flying(1, 9)), 'CLEAR', 'on its way up');
  assert.equal(told(rupture, 0.4, 0, flying(3, -7)), 'MOVE', 'on its way down');
});

test('a vehicle that stands well over a walker’s blow is clear of it, and one that drives off a ledge is not', () => {
  const up = (frame: string, contact: number) => riding({ frame, y: 20.6, roam: { contact } });
  assert.equal(told(rupture, 1, 0, up('mastiff', 1)), 'CLEAR', 'a Mastiff on a container');
  assert.equal(told(rupture, 0.4, 0, up('panther', 0)), 'MOVE', 'a Panther in the air');
});

test('a walker’s blow passes under a soldier on an upper floor, and only a low one under a soldier on a crate', () => {
  const up = (height: number) => ({ p: { x: 0, z: 0, stam: 70, motion: { kind: 'ground', height: 18 + height } } });
  for (const phase of [rupture, wave]) assert.equal(told(phase, 1.2, 0, up(3.2)), 'CLEAR');
  assert.equal(told(rupture, 1.2, 0, up(1.2)), 'MOVE');
  assert.equal(told(wave, 1.2, 0, up(1.2)), 'CLEAR');
});

test('a soldier in a crater is told to jump a low wave, for no hole in the ground is a way out of it', () => {
  const craters = [{ x: 0, z: 0, radius: 3, depth: 0.8 }];
  assert.equal(told(wave, 0.4, 0, {}), 'SPACE  JUMP');
  assert.equal(told(wave, 0.4, 0, { craters }), 'SPACE  JUMP');
  assert.equal(told(wave, 0.4, 0, {}, { customKeys: { standard: { jump: 'L' } } }), 'L  JUMP', 'by their own key');
});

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

test('the Vault identifies the same target from both sides through temporary armor', () => {
  for (const bearing of [0, Math.PI]) {
    for (const [mask, target] of [
      'Break both shoulders',
      'Break last shoulder',
      'Break last shoulder',
      'Shoot the core',
    ].entries()) {
      const objectiveAt = (shattered: number) => draw([{ hp: 54, mask, shattered, bearing }], {}, true);
      assert.deepEqual(objectiveAt(1.1), [target]);
      if (mask) assert.deepEqual(objectiveAt(0.5), [target + '    /    75% less damage']);
    }
  }
});

test('a lower deck shields the soldier only beyond the shock depth', () => {
  const at = (height: number) => draw([boss()], { p: { ...p, motion: { ...p.motion, height } } });
  assert.deepEqual(at(0.79), ['LOW SWEEP', '0.3s', 'CLEAR']);
  assert.deepEqual(at(0.8), ['LOW SWEEP', '0.3s', 'JUMP']);
});
