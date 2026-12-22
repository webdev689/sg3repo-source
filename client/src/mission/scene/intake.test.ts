import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Run } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { orders } from './watchOrders.ts';
import { intakeGuide, intakeHint, swapAction } from './intake.ts';
import { REF_SCREEN, screenOf } from './screen.ts';
import { spot, touchButtons } from './touch.ts';

const left = { foundry: 'Jovian', weapon: 'Horizon', variant: 0, sight: 1, x: -2.92, z: 298.2 } as const;
const right = { foundry: 'Crimson', weapon: 'Rouge', variant: 5, sight: 2, x: 2.92, z: 294.2 } as const;
const open = { broken: 1.8, near: 0, taken: -1, slots: [left, right], supply: { x: -1.65, z: 304 } };
const stock = { ...open, broken: -1, near: -1, slots: [] };

function field() {
  return {
    step: 'search',
    rack: stock,
    age: 80,
    p: { x: 0, z: 306 },
    ammo: {},
    sites: [],
    gun: null,
    frags: 0,
    action: 'idle',
    frag: null,
  } as unknown as Run;
}

test('the hatch stays free of field instructions until the weapon rack opens', () => {
  for (const [touch, pad] of [
    [false, false],
    [false, true],
    [true, false],
  ] as const) {
    const run = field();
    const hint = () => intakeHint(run, touch, pad);
    assert.equal(hint(), undefined);
    run.frags = 1;
    assert.equal(hint(), undefined);
    assert.equal(intakeGuide(run, touch, pad)?.order, 'Breach the hatch');
    run.rack = { ...stock, broken: 0.4 };
    assert.equal(hint(), undefined);
    run.rack = { ...open, broken: 1.19 };
    assert.match(hint()!, /Take Horizon/);
    run.rack = { ...open, near: -1 };
    assert.match(hint()!, /face a weapon/);
  }
});

test('the held optic and room-selected mount are named even when a different mount is closer', () => {
  const run = field();
  for (const [touch, pad, key] of [
    [true, false, 'Use'],
    [false, true, 'A'],
    [false, false, 'E'],
  ] as const) {
    run.rack = open;
    assert.equal(intakeGuide(run, touch, pad)?.action, key + '   Take Horizon · RIFLE · Red dot');
    run.rack = { ...open, near: 1 };
    const guide = intakeGuide(run, touch, pad)!;
    assert.equal(guide.action, key + '   Take Rouge · SNIPER · Ruby 2.25×');
    assert.equal(guide.x, right.x);
    assert.equal(guide.z, right.z);
  }
  run.rack = { ...open, near: -1 };
  assert.match(intakeGuide(run, false, false)!.action, /face a weapon/);
});

test('the touch case auto-issues, a stocked grenade enables Throw and only facing a reachable weapon enables Use', () => {
  for (const screen of [
    REF_SCREEN,
    screenOf({ width: 844, height: 390, ratio: 1, safe: [0, 31, 12, 31] }),
    screenOf({ width: 1024, height: 768, ratio: 1 }),
    screenOf({ width: 2560, height: 1080, ratio: 1 }),
  ]) {
    const run = field();
    const controls = () => {
      setFrame({ run, profile: { tags: 0 }, screen } as unknown as Frame);
      const buttons = touchButtons();
      const actions = buttons.filter((b) => b[4] === 'e' || b[4] === 'g');
      for (const b of actions) {
        const [x, y] = spot(b);
        assert.ok(x - b[3] > 0 && x + b[3] < screen.width && y - b[3] > 0 && y + b[3] < screen.height);
        for (const other of buttons) {
          if (other === b) continue;
          const [u, v] = spot(other);
          assert.ok(Math.hypot(x - u, y - v) > b[3] + other[3] + 8);
        }
      }
      return actions.map((b) => b[0]);
    };
    assert.deepEqual(controls(), []);
    run.frags = 1;
    assert.deepEqual(controls(), ['THROW']);
    assert.equal(intakeGuide(run, true, false)?.action, 'Throw a frag at the weld.');
    run.frags = 0;
    run.rack = { ...open, near: -1 };
    assert.deepEqual(controls(), []);
    run.rack = open;
    assert.deepEqual(controls(), ['USE']);
    delete run.rack;
    assert.deepEqual(controls(), ['USE']);
  }
});

test('the swap prompt uses the room selection, never the empty weapon plate or a stale slot', () => {
  const rack = { ...open, taken: 0, near: 1 };
  for (const [touch, pad, key] of [
    [true, false, 'Use'],
    [false, true, 'A'],
    [false, false, 'E'],
  ] as const) {
    assert.equal(swapAction(rack, touch, pad), key + '   Swap for Rouge · SNIPER · Ruby 2.25×');
    for (const unavailable of [
      undefined,
      open,
      { ...rack, near: 0 },
      { ...rack, near: -1 },
      { ...rack, near: 2 },
      { ...rack, broken: -1 },
    ])
      assert.equal(swapAction(unavailable, touch, pad), undefined);
  }
  assert.equal(swapAction({ ...rack, taken: 1, near: 0 }, false, false), 'E   Swap for Horizon · RIFLE · Red dot');
});

test('an armed player can reach Use on return visits without losing the route or the Gatling switch', () => {
  for (const screen of [
    REF_SCREEN,
    screenOf({ width: 844, height: 390, ratio: 1, safe: [0, 31, 12, 31] }),
    screenOf({ width: 1024, height: 768, ratio: 1 }),
    screenOf({ width: 2560, height: 1080, ratio: 1 }),
  ]) {
    for (const step of ['breach', 'survivors', 'vault'] as const) {
      const run = {
        ...field(),
        step,
        gun: step === 'vault' ? 'Gatling' : 'Jovian',
        ammo: step === 'vault' ? { Gatling: 32 } : {},
        host: [],
        walls: [],
        cover: [],
        p: { x: 2, z: right.z },
        furthestZ: step === 'breach' ? right.z : 0,
        frags: 1,
        rack: { ...open, near: -1, taken: 0 },
      } as unknown as Run;
      setFrame({ run, screen, touchMode: true, profile: { tags: 0 } } as unknown as Frame);
      const route = orders();
      const uses = () => touchButtons().filter((button) => button[4] === 'e');
      assert.equal(uses().length, step === 'breach' ? 1 : 0);
      run.rack = { ...open, near: 1, taken: 0 };
      const use = uses();
      assert.equal(use.length, 1);
      assert.equal(use[0]![0], 'USE');
      for (const other of touchButtons()) {
        if (other[4] === 'e') continue;
        const [x, y] = spot(use[0]!);
        const [u, v] = spot(other);
        assert.ok(Math.hypot(x - u, y - v) > use[0]![3] + other[3] + 8, other[0]);
      }
      if (step === 'vault') assert.ok(touchButtons().some((button) => button[4] === 'x'));
      const onRack = orders();
      assert.deepEqual(onRack.slice(0, 2), route.slice(0, 2));
      assert.equal(onRack[2], 'Use   Swap for Rouge · SNIPER · Ruby 2.25×');
      assert.match(onRack[3], /returns/);
      run.rack = { ...open, near: -1, taken: 1 };
      assert.deepEqual(orders(), route);
    }
  }
});
