import { callClock } from '../ordnance/clock.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Run, Step } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN, screenOf } from './screen.ts';
import { landedNear, supportCue } from './supportCue.ts';
import { orbitalSlots } from './quickOrbitals.ts';
import { spot, touchButtons } from './touch.ts';

function fixture(step: Step) {
  const support: NonNullable<Run['support']> = {
    selected: 0,
    available: [false, true, true, false],
    cooldown: [0, 0, 0, 0],
    strikes: 2,
    flight: null,
    impact: null,
    crate: null,
    target: null,
  };
  const run = {
    step,
    p: { x: 0, z: -100 },
    age: 0,
    ordnance: 'locked',
    support,
    gun: 'Gatling',
    ammo: { Gatling: 70 },
  } as Run;
  return { run, support };
}

test('the wrist selection and the committed strike are distinct, and distance is measured from the live pilot', () => {
  const { run, support } = fixture('pad');
  assert.equal(supportCue(run).ready, 2);
  run.ordnance = 'ready';
  support.selected = 3;
  support.target = { x: 0, z: -119 };
  assert.equal(supportCue(run).danger, false);
  support.selected = 0;
  run.ordnance = 'inbound';
  support.flight = { slot: 3, age: 0, x: 0, z: -108 };
  // A stale preview cannot override a frozen beacon even when both are present.
  assert.equal(supportCue(run).target?.z, -108);
  assert.equal(supportCue(run).danger, false);
  run.p.z -= 0.01;
  assert.equal(supportCue(run).danger, true);
  run.step = 'siege';
  for (const [time, label] of [
    [0, 'DRAW'],
    [callClock.release, 'THROWN'],
    [callClock.land, 'LOCK'],
  ] as const) {
    support.flight.age = time;
    const cue = supportCue(run);
    assert.equal(cue.slot, 3);
    assert.equal(cue.detail, label);
    assert.equal(cue.remaining, callClock.impact - time);
  }
});

test('the next usable timer excludes an unclaimed supply case and an exhausted strike slot', () => {
  const { run, support } = fixture('siege');
  support.available.fill(false);
  support.cooldown = [0, 3, 10, 0];
  assert.equal(supportCue(run).wait, 3);
  support.crate = { x: 1, z: -105, near: false };
  assert.equal(supportCue(run).wait, 10);
  support.strikes = 0;
  assert.equal(supportCue(run).wait, Infinity);
  support.crate = null;
  assert.equal(supportCue(run).wait, 3);
});

test('Gatling transmission uses the tutorial clock without a field flight', () => {
  const { run } = fixture('inbound');
  run.age = callClock.land;
  assert.equal(supportCue(run).slot, 1);
  assert.equal(supportCue(run).detail, 'LOCK');
  assert.equal(supportCue(run).target, null);
});

test('an armed wrist beacon gives CAST a clear touch target beside Use, Aim, Jump and Frag in the yard and the drill', () => {
  for (const step of ['throw', 'heavy', 'pad', 'siege', 'boss'] as const) {
    const { run, support } = fixture(step);
    const profile = { drill: step === 'heavy' };
    if (step === 'siege') support.crate = { x: 1, z: -102, near: true };
    for (const screen of [REF_SCREEN, screenOf({ width: 844, height: 390, ratio: 1 })]) {
      setFrame({ run, profile, screen } as unknown as Frame);
      support.selected = 0;
      run.ordnance = 'locked';
      assert.equal(
        touchButtons().some((b) => b[4] === 'q'),
        false,
      );
      if (step !== 'boss') {
        support.selected = step === 'throw' || step === 'heavy' ? 1 : step === 'siege' ? 3 : 2;
        run.ordnance = 'ready';
      }
      const buttons = touchButtons();
      const cast = buttons.find((button) => button[4] === 'q');
      if (step === 'boss') {
        assert.equal(cast, undefined);
        continue;
      }
      assert.ok(cast);
      const [x, y] = spot(cast);
      if (step !== 'throw') assert.ok(buttons.some((button) => button[4] === 'e'));
      for (const other of buttons) {
        if (other === cast) continue;
        const [a, b] = spot(other);
        assert.ok(Math.hypot(x - a, y - b) > cast[3] + other[3] + 8, step + ' ' + other[0]);
      }
    }
  }
});

test('a landed supply crate shows its touch button only once the rules say it is in reach', () => {
  const { run, support } = fixture('siege');
  setFrame({ run, profile: {}, screen: REF_SCREEN } as unknown as Frame);
  const offered = () => touchButtons().some((button) => button[0] === 'USE');
  assert.equal(offered(), false);
  support.crate = { x: 1, z: -140, near: false };
  assert.equal(offered(), false, 'not from across the field');
  support.crate = { x: 1, z: -102, near: true };
  assert.equal(offered(), true);
});

test('a linked recorder exposes a touch replay only in range and between lines', () => {
  const { run } = fixture('survivors');
  run.sites = [{ x: 24.7, z: 66, linked: true, progress: 1, radius: 3.5, alerted: true }];
  run.p.x = 24.7;
  const offered = (z: number) => {
    run.p.z = z;
    setFrame({ run, profile: {}, screen: REF_SCREEN } as unknown as Frame);
    return touchButtons().some((key) => key[4] === 'e');
  };
  assert.equal(offered(69.5), false);
  assert.equal(offered(69.49), true);
  run.note = { who: 'Reyes  /  East recorder', text: 'Playing', born: 2, end: 7 };
  assert.equal(offered(66), false);
  run.note = null;
  run.sites = [{ ...run.sites[0]!, linked: false }];
  assert.equal(offered(66), false);
});

test('exhaustion suppresses the boost affordance until the pilot can actually ignite', () => {
  const { run } = fixture('breach');
  run.p.stam = 15;
  run.p.motion = { kind: 'fall', charge: 1 } as NonNullable<typeof run.p.motion>;
  setFrame({ run, profile: { boostPack: true }, screen: REF_SCREEN } as unknown as Frame);
  run.p.tired = true;
  assert.equal(
    touchButtons().some(([label]) => label === 'BOOST'),
    false,
  );
  run.p.tired = false;
  assert.equal(
    touchButtons().some(([label]) => label === 'BOOST'),
    true,
  );
});

test('the booster relay adds a quick call immediately and exposes CAST for an armed wrist payload', () => {
  const { run, support } = fixture('breach');
  const screen = screenOf({ width: 844, height: 390, ratio: 1 });
  setFrame({ run, profile: {}, screen } as unknown as Frame);
  support.available.fill(false);
  const cast = () => touchButtons().find((button) => button[4] === 'q');
  assert.equal(cast(), undefined);
  support.available[3] = true;
  assert.equal(supportCue(run).ready, 1);
  assert.equal(cast(), undefined);
  assert.deepEqual(orbitalSlots({ ...run, profile: {} }), [4]);
  support.selected = 4;
  run.ordnance = 'ready';
  assert.ok(cast());
  assert.equal(supportCue(run).name, 'BOOST PACK');
  support.selected = 0;
  support.available[3] = false;
  run.ordnance = 'inbound';
  support.flight = { slot: 4, age: callClock.land, x: run.p.x, z: run.p.z };
  const cue = supportCue(run);
  assert.equal(cue.name, 'BOOST PACK');
  assert.equal(cue.detail, 'LOCK');
  assert.equal(cue.danger, false);
  assert.equal(cast(), undefined);
});

test('what a link brought is offered by name only in reach, and a finger is given the button to take it', () => {
  const { run } = fixture('operation');
  const at = (near: boolean) => [{ slot: 12, x: 0, z: -101, born: 2, near }];
  Object.assign(run, { brought: [], landed: at(false) });
  setFrame({ run, profile: {}, touches: new Map(), screen: REF_SCREEN } as unknown as Frame);
  const offered = () => touchButtons().some(([label]) => label === 'USE');
  assert.equal(landedNear(run), undefined);
  assert.equal(offered(), false);
  Object.assign(run, { landed: at(true) });
  assert.equal(landedNear(run)?.name, 'Lobber');
  assert.equal(offered(), true);
});

test('the pack’s refill and the Lobber’s fuse have buttons only while they do something', () => {
  const { run } = fixture('operation');
  setFrame({ run, profile: {}, touches: new Map(), screen: REF_SCREEN } as unknown as Frame);
  const has = (...labels: string[]) => labels.map((label) => touchButtons().some(([one]) => one === label));
  Object.assign(run, { brought: [], gun: 'Lobber', ammo: { Lobber: 6 }, heavy: { spares: 0, pack: 2 } });
  assert.deepEqual(has('FILL', 'FUSE'), [true, true]);
  Object.assign(run, { heavy: { spares: 0 } });
  assert.deepEqual(has('FILL', 'FUSE'), [false, true]);
  Object.assign(run, { gun: 'Flamethrower', ammo: { Flamethrower: 9 }, heavy: { spares: 1, pack: 1 } });
  assert.deepEqual(has('FILL', 'FUSE'), [true, false]);
  // A belt that came with four takes a refill at three, and one that came with two is full.
  Object.assign(run, { gun: 'Lobber', ammo: { Lobber: 6 }, heavy: { spares: 3, belt: 4, pack: 1 } });
  assert.deepEqual(has('FILL'), [true]);
  Object.assign(run, { heavy: { spares: 2, belt: 2, pack: 1 } });
  assert.deepEqual(has('FILL'), [false]);
});

test('the player is told to get clear of a strike another commander called on them, and only of that', () => {
  const { run } = fixture('siege');
  const flight = { slot: 3, age: 1, x: 0, z: -104 };
  run.squad = {
    mates: [
      { slot: 1, flight },
      { slot: 2, seat: 1, flight },
    ],
  } as unknown as NonNullable<Run['squad']>;
  assert.deepEqual([supportCue(run).danger, supportCue(run).elapsed], [true, 1]);
  run.p.z = -130;
  assert.deepEqual([supportCue(run).danger, supportCue(run).elapsed], [false, null]);
});
