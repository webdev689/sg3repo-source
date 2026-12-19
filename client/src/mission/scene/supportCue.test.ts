import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Run, Step } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN, screenOf } from './screen.ts';
import { callClock, supportCue } from './supportCue.ts';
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
  support.crate = { x: 1, z: -105 };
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

test('CAST has a clear touch target beside Use, Aim, Jump and Frag in the yard and the drill', () => {
  for (const step of ['throw', 'heavy', 'pad', 'siege', 'boss'] as const) {
    const { run, support } = fixture(step);
    const profile = { drill: step === 'heavy' };
    if (step === 'siege') support.crate = { x: 1, z: -102 };
    for (const screen of [REF_SCREEN, screenOf({ width: 844, height: 390, ratio: 1 })]) {
      setFrame({ run, profile, screen } as unknown as Frame);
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
