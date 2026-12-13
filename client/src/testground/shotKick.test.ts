import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEEL } from '../platform/testgroundFeel.ts';
import { BLOOM, critical, FLASH_LIGHT, Punch, punchWay, RIFLE_KICK, SHAKE, ShotKick, VIEW_KICK } from './shotKick.ts';

const MILLI = 0.001;
const quiet = { ...FEEL, shake: false };

/** The view's turn up (radians) each millisecond for `millis` after `shots` shots `apart` ms apart. */
function upOver(millis: number, feel = quiet, shots = 1, apart = 0): number[] {
  const kick = new ShotKick();
  const ups: number[] = [];
  for (let now = 0; now < millis; now++) {
    if (now % Math.max(1, apart) === 0 && now / Math.max(1, apart) < shots) kick.shot(feel);
    kick.update(MILLI, feel);
    ups.push(-kick.kick(feel, 1).pitch);
  }
  return ups;
}

test('a critically damped spring is exact however long the step', () => {
  let [fine, coarse] = [[0, 1] as [number, number], [0, 1] as [number, number]];
  for (let step = 0; step < 100; step++) fine = critical(...fine, 25, 0.001);
  coarse = critical(...coarse, 25, 0.1);
  assert.ok(Math.abs(fine[0] - coarse[0]) < 1e-12 && Math.abs(fine[1] - coarse[1]) < 1e-12);
});

test('a shot kicks the view up to its peak in about 40 ms and back within a tenth by 200 ms', () => {
  const ups = upOver(400);
  const peak = Math.max(...ups);
  const when = ups.indexOf(peak);
  assert.ok(when >= 35 && when <= 45, `peaks at ${when} ms`);
  assert.ok(Math.abs(peak - VIEW_KICK.peak * Math.cos(VIEW_KICK.lean)) < 0.06 * VIEW_KICK.peak, `${peak}`);
  assert.ok((ups[199] ?? 1) < 0.1 * peak, 'nearly home by 200 ms');
  assert.ok((ups[399] ?? 1) < 0.01 * peak && (ups[399] ?? -1) >= 0, 'home, never past it');
});

test('the kick leans to one side, and a second shot stacks on what is left', () => {
  const kick = new ShotKick();
  kick.shot(quiet);
  kick.update(0.04, quiet);
  const side = kick.kick(quiet, 1);
  assert.ok(side.yaw > 0 && side.yaw < -side.pitch * Math.tan(VIEW_KICK.lean + VIEW_KICK.stray) + 1e-9);
  const once = Math.max(...upOver(300));
  const twice = Math.max(...upOver(300, quiet, 2, 60));
  assert.ok(twice > once * 1.3, `${twice} against ${once}`);
  const none = Math.max(...upOver(300, { ...quiet, viewKick: false }));
  assert.ok(none === 0, `${none}`);
});

test('the kick is shared out: less at the sights and in third person', () => {
  const kick = new ShotKick();
  kick.shot(quiet);
  kick.update(0.04, quiet);
  const [whole, third] = [kick.kick(quiet, 1), kick.kick(quiet, 1 / 3)];
  assert.ok(Math.abs(third.pitch - whole.pitch / 3) < 1e-12 && Math.abs(third.yaw - whole.yaw / 3) < 1e-12);
});

test('the shake jolts the view a fraction of a degree and is gone in 80 ms', () => {
  const feel = { ...FEEL, viewKick: false };
  const kick = new ShotKick();
  kick.shot(feel);
  kick.update(0, feel);
  const first = kick.kick(feel, 1);
  assert.ok(Math.hypot(first.yaw, first.pitch) > 0 && Math.hypot(first.yaw, first.pitch) <= SHAKE.most * Math.SQRT2);
  kick.update(SHAKE.lasts, feel);
  assert.deepEqual(kick.kick(feel, 1), { yaw: 0, pitch: 0, ahead: 0 });
});

test('the crosshair blooms a shot at a time to its most, and settles', () => {
  const kick = new ShotKick();
  kick.shot(FEEL);
  assert.equal(kick.bloom, BLOOM.spread);
  for (let shot = 0; shot < 10; shot++) kick.shot(FEEL);
  assert.equal(kick.bloom, BLOOM.most);
  kick.update(BLOOM.settle, FEEL);
  assert.ok(Math.abs(kick.bloom - BLOOM.most / Math.E) < 1e-9);
  kick.update(2, FEEL);
  assert.equal(kick.bloom, 0);
});

test("the flash's light falls for its two frames, the first always seen", () => {
  const kick = new ShotKick();
  assert.equal(kick.lit(FEEL).lift, 0);
  kick.shot(FEEL);
  assert.deepEqual(kick.lit(FEEL), { lift: FLASH_LIGHT.lift[0], tint: FLASH_LIGHT.tint[0], flare: FLASH_LIGHT.flare });
  kick.update(0.2, FEEL);
  assert.equal(kick.lit(FEEL).lift, FLASH_LIGHT.lift[0], 'a slow frame still shows the first');
  kick.update(1 / 60, FEEL);
  assert.equal(kick.lit(FEEL).lift, FLASH_LIGHT.lift[1]);
  kick.update(1 / 60, FEEL);
  assert.equal(kick.lit(FEEL).lift, 0);
  const off = new ShotKick();
  off.shot({ ...FEEL, lit: false });
  assert.equal(off.lit({ ...FEEL, lit: false }).lift, 0);
});

test('the rifle punches back along the line out through its muzzle, straight down at the sights, and comes home', () => {
  assert.deepEqual(punchWay([190, 140], [160, 100]), [0.6, 0.8]);
  assert.deepEqual(punchWay([162, 103], [160, 100]), [0, 1]);
  assert.deepEqual(punchWay(null, [160, 100]), [0, 1]);
  const punch = new Punch();
  punch.punched(RIFLE_KICK.punch);
  assert.equal(punch.step(0), RIFLE_KICK.punch);
  assert.ok(punch.step(0.07) < 0.25 && punch.step(0.2) >= 0);
});
