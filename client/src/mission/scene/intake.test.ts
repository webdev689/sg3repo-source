import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Run } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { orders } from './watchOrders.ts';
import { grenadeLesson, intakeGuide, intakeHint, swapAction } from './intake.ts';
import { REF_SCREEN, screenOf } from './screen.ts';
import { spot, touchButtons, touchHud } from './touch.ts';

const left = { foundry: 'Jovian', weapon: 'Horizon', variant: 0, sight: 1, x: -2.92, z: 298.2 } as const;
const right = { foundry: 'Crimson', weapon: 'Rouge', variant: 5, sight: 2, x: 2.92, z: 294.2 } as const;
const open = { broken: 1.8, near: 0, taken: -1, slots: [left, right], supply: { x: -1.65, z: 304 } };
const stock = { ...open, broken: -1, near: -1, slots: [] };

function field() {
  return {
    step: 'search',
    rack: stock,
    age: 80,
    p: { x: 0, z: 306, yaw: 0, hp: 100 },
    ammo: {},
    sites: [],
    gun: null,
    frags: 0,
    action: 'idle',
    frag: null,
  } as unknown as Run;
}

test('weapon prompts stay hidden while teaching the throw', () => {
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
      setFrame({ run, profile: {}, screen } as unknown as Frame);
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
    assert.equal(intakeGuide(run, true, false)?.action, 'Throw   Frag grenade at the cracked weld.');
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
        gun: step === 'vault' ? 'Gatling' : left.foundry,
        ammo: { [left.foundry]: 24, ...(step === 'vault' && { Gatling: 32 }) },
        host: [],
        walls: [],
        cover: [],
        p: { x: 2, z: right.z },
        furthestZ: step === 'breach' ? right.z : 0,
        frags: 1,
        rack: { ...open, near: -1, taken: 0 },
      } as unknown as Run;
      setFrame({ run, screen, touchMode: true, profile: { starter: left.foundry } } as unknown as Frame);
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
      assert.equal(
        touchButtons().some((button) => button[4] === 'x'),
        step === 'vault',
      );
      const onRack = orders();
      assert.deepEqual(onRack.slice(0, 2), route.slice(0, 2));
      assert.equal(onRack[2], 'Use   Swap for Rouge · SNIPER · Ruby 2.25×');
      assert.match(onRack[3], /returns/);
      run.rack = { ...open, near: -1, taken: 1 };
      assert.deepEqual(orders(), route);
    }
  }
});

test('a sealed intake teaches at the case, pauses through release and fuse, then recovers or clears', () => {
  const run = field();
  const lesson = () => grenadeLesson(run, false, true);
  run.p.z = 313;
  assert.equal(lesson(), undefined);
  run.p.z = 312;
  assert.deepEqual(lesson(), { field: 'Walk up to the case for a frag grenade.', light: false });
  run.frags = 1;
  assert.match(lesson()!.field, /^RB .*frag grenade at the cracked weld/);
  assert.equal(lesson()!.light, true);
  run.p.yaw = Math.PI;
  assert.equal(lesson(), undefined);
  run.p.yaw = 0;
  run.action = 'frag';
  assert.equal(lesson(), undefined);
  run.action = 'idle';
  run.frag = { age: 1.47 } as Run['frag'];
  assert.equal(lesson(), undefined);
  run.frag = { age: 1.5 } as Run['frag'];
  assert.match(lesson()!.field, /another grenade/);
  run.frags = 0;
  assert.match(lesson()!.field, /case/);
  run.rack = open;
  assert.equal(lesson(), undefined);
  delete run.rack;
  assert.equal(lesson(), undefined);
});

test('west instructions follow the simulation, including the actual face hit, a missed throw and an empty locker approach', () => {
  const run = field();
  run.step = 'breach';
  run.p.z = 196;
  run.p.x = -14;
  run.p.hp = 100;
  run.t = 20;
  run.p.yaw = -Math.PI / 2;
  const seal = { kind: 'frag' as const, x: -21, z: 196, w: 1.45, d: 5.2, high: 4.83, broken: -1 };
  run.walls = [seal];
  const lesson = () => grenadeLesson(run, false, false);
  assert.match(lesson()!.field, /line for a grenade/);
  run.frags = 1;
  for (const x of [-14.35, -14, -13.6])
    for (const z of [194.9, 196, 197.1]) {
      run.p.x = x;
      run.p.z = z;
      assert.equal(lesson()!.light, true);
      assert.match(lesson()!.field, /^G .*grenade at the orange X/);
    }
  run.p.z = 196;
  run.p.x = -17;
  assert.match(lesson()!.field, /Back up/);
  assert.equal(lesson()!.light, false);
  run.p.x = -9;
  assert.equal(lesson(), undefined);
  const hit = {
    x: -20.275,
    y: 1.68,
    z: 196,
    born: 19,
    beam: false,
    kind: 'Crimson' as const,
    impact: true,
    organic: false,
  };
  for (const change of [
    { x: -20 },
    { z: 199 },
    { y: 5 },
    { organic: true },
    { impact: false },
    { born: 16 },
    { born: 21 },
  ]) {
    run.trace = { ...hit, ...change };
    assert.equal(lesson(), undefined);
  }
  run.trace = hit;
  assert.match(lesson()!.field, /Bullets won’t work.*grenade/);
  // A clear shot on the angled approach can come from outside the width of the ramp.
  run.p.x = -16;
  run.p.z = 200;
  run.p.yaw = Math.atan2(hit.x - run.p.x, run.p.z - hit.z);
  assert.match(lesson()!.field, /grenade.*yellow line/);
  assert.equal(lesson()!.light, false);
  run.p.yaw += Math.PI;
  assert.equal(lesson(), undefined);
  run.p.yaw -= Math.PI;
  run.t = hit.born + 4;
  assert.equal(lesson(), undefined);
  run.t = 20;
  run.trace = { ...hit, organic: true };
  assert.equal(lesson(), undefined);
  run.trace = hit;
  run.p.z = 196;
  run.p.x = -14;
  assert.match(lesson()!.field, /^G .*grenade.*Bullets/);
  run.p.yaw = Math.PI / 2;
  assert.equal(lesson(), undefined);
  run.p.yaw = -Math.PI / 2;
  run.action = 'fire';
  assert.equal(lesson()!.light, false);
  assert.match(lesson()!.field, /^Bullets won’t work.*grenade/);
  run.action = 'idle';
  run.frag = { age: 1.55, born: 19.5 } as Run['frag'];
  assert.match(lesson()!.field, /another grenade/);
  run.frag = null;
  run.trace = null;
  run.blade = { drawn: true } as NonNullable<Run['blade']>;
  assert.match(lesson()!.field, /^3 /);
  assert.match(grenadeLesson(run, false, false, { keyPreset: 'classic' })!.field, /^Z /);
  assert.match(grenadeLesson(run, false, true)!.field, /^Hold B /);
  assert.match(grenadeLesson(run, true, false)!.field, /^Sheathe /);
  delete run.blade;
  run.contactClosed = true;
  assert.equal(lesson(), undefined);
  run.contactClosed = false;
  run.paused = true;
  assert.equal(lesson(), undefined);
  run.paused = false;
  run.p.hp = 0;
  assert.equal(lesson(), undefined);
  run.p.hp = 100;
  seal.broken = 0;
  assert.equal(lesson(), undefined);
});

test('neither grenade lesson offers a busy hand a throw or lights up the touch control', () => {
  const run = field();
  run.frags = 1;
  const seal = { kind: 'frag' as const, x: -21, z: 196, w: 1.45, d: 5.2, high: 4.83, broken: -1 };
  run.walls = [seal];
  run.cover = [];
  run.host = [];
  let tint = '';
  const ctx = {
    strokeStyle: '',
    beginPath() {},
    arc() {},
    fill() {},
    stroke() {},
    fillText(label: string) {
      if (label === 'THROW') tint = ctx.strokeStyle;
    },
  };
  setFrame({ run, ctx, touches: new Map(), profile: {}, touchMode: true, screen: REF_SCREEN } as unknown as Frame);
  const check = (ready: boolean) => {
    for (const [touch, pad] of [
      [false, false],
      [false, true],
      [true, false],
    ] as const) {
      const lesson = grenadeLesson(run, touch, pad);
      assert.equal(lesson?.light, ready);
      assert.equal(/^(G|RB|Throw)   /.test(lesson?.field ?? ''), ready);
    }
    const [, , action, hint] = orders();
    assert.equal(/Throw   /.test(action + hint), ready);
    assert.match(action + hint, /grenade/);
    tint = '';
    touchHud();
    assert.equal(tint, ready ? '#79f2d6' : '#c2d7cdad');
  };
  for (const step of ['search', 'breach'] as const) {
    if (step === 'breach') {
      run.step = step;
      run.sites = [{ x: -26, z: 196, progress: 0, linked: false, alerted: false, radius: 2.8 }];
      Object.assign(run.p, { x: -14, z: 196, yaw: -Math.PI / 2 });
      delete run.rack;
    }
    run.canFrag = false;
    check(false);
    run.canFrag = true;
    check(true);
    delete run.canFrag;
    for (const action of ['fire', 'reload', 'equip', 'throw'] as const) {
      run.action = action;
      check(false);
    }
    run.action = 'idle';
    run.support = {
      available: [false, false, false, false],
      flight: { slot: 4, age: 1.2, x: -9, z: 196 },
    } as NonNullable<Run['support']>;
    check(false);
    delete run.support;
    check(true);
  }
  run.blade = { drawn: true, action: 'sheathe', ready: false } as NonNullable<Run['blade']>;
  const moving = grenadeLesson(run, true, false)!;
  assert.equal(moving.light, false);
  assert.equal(moving.field, '');
  assert.ok(!touchButtons().some(([label]) => label === 'THROW'));
  assert.doesNotMatch(orders()[2], /Sheathe|Throw/);
  delete run.blade;
  run.frag = { age: 0.8, yaw: -Math.PI / 2 } as Run['frag'];
  const [, stops, action] = orders();
  assert.equal(stops[0]?.hint, 'Grenade live');
  assert.match(action, /Stay back/);
});

test('only a live grenade aimed down the west ramp warns past the yellow line', () => {
  const run = field();
  run.step = 'breach';
  const seal = { kind: 'frag' as const, x: -21, z: 196, w: 1.45, d: 5.2, high: 4.83, broken: -1 };
  run.walls = [seal];
  Object.assign(run.p, { x: -14, z: 196, yaw: -Math.PI / 2 });
  const read = () => grenadeLesson(run, false, false);
  run.action = 'frag';
  assert.equal(read(), undefined);
  run.p.x = -14.35;
  assert.equal(read(), undefined);
  run.p.x = -14.36;
  assert.equal(read()?.field, 'Back up! Live grenade.');
  assert.equal(read()?.light, false);
  run.action = 'idle';
  run.frag = { age: 1.47, yaw: -Math.PI / 2 } as Run['frag'];
  assert.match(read()!.field, /Back up/);
  run.p.yaw = Math.PI / 2;
  assert.match(read()!.field, /Get clear/);
  run.p.x = -14;
  assert.equal(read(), undefined);
  run.p.x = -17;
  run.frag = { age: 1.47, yaw: Math.PI / 2 } as Run['frag'];
  assert.equal(read(), undefined);
  run.p.yaw = -Math.PI / 2;
  run.frag = { age: 1.48, yaw: -Math.PI / 2 } as Run['frag'];
  assert.doesNotMatch(read()!.field, /Live grenade/);
  seal.broken = 0;
  assert.equal(read(), undefined);
});
