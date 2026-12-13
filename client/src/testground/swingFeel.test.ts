import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SWING_SECONDS } from './blade.ts';
import { leanOf, lungeOf, STRIKE_S, ViewKick } from './swingFeel.ts';

const DEGREE = Math.PI / 180;
const near = (actual: number, expected: number, within = 1e-9) =>
  assert.ok(Math.abs(actual - expected) < within, `${actual} is not ${expected}`);

test('the view leans along a side cut, down for an overhead and in for a thrust', () => {
  const left = leanOf('left');
  near(left.yaw, -0.35 * DEGREE);
  assert.deepEqual([left.pitch, left.ahead], [0, 0.01]);
  near(leanOf('downRight').yaw, 0.35 * 0.6 * DEGREE);
  near(leanOf('down').pitch, 0.4 * DEGREE);
  assert.deepEqual(leanOf('up'), { yaw: 0, pitch: 0, ahead: 0.03 });
});

test('a push on the spring peaks near its own size, overshoots a little and settles', () => {
  const kick = new ViewKick();
  kick.push({ yaw: 0.01, pitch: 0, ahead: 0 });
  let [peak, least] = [0, 0];
  for (let frame = 0; frame < 120; frame += 1) {
    kick.update(1 / 60);
    [peak, least] = [Math.max(peak, kick.now.yaw), Math.min(least, kick.now.yaw)];
  }
  near(peak, 0.01, 0.0015);
  assert.ok(least < 0 && least > -0.003, `overshoots back by ${least}`);
  near(kick.now.yaw, 0, 1e-5);
  const strong = new ViewKick();
  strong.push({ yaw: 0.01, pitch: 0, ahead: 0 }, 2);
  strong.update(0.05);
  const plain = new ViewKick();
  plain.push({ yaw: 0.01, pitch: 0, ahead: 0 });
  plain.update(0.05);
  near(strong.now.yaw, 2 * plain.now.yaw);
});

test('the lunge drives in from halfway to the blow, holds past it, and settles back before the swing ends', () => {
  assert.equal(lungeOf('up', 0).ahead, 0);
  assert.equal(lungeOf('up', STRIKE_S * 0.5).ahead, 0);
  near(lungeOf('up', STRIKE_S).ahead, 0.32);
  near(lungeOf('up', STRIKE_S).down, 0.32 * 0.15);
  near(lungeOf('up', STRIKE_S + 0.05).ahead, 0.32);
  near(lungeOf('left', STRIKE_S, 2).ahead, 0.28);
  const settled = STRIKE_S + 0.05 + (SWING_SECONDS - STRIKE_S - 0.05) * 0.7;
  near(lungeOf('down', settled).ahead, 0);
  const rising = lungeOf('down', STRIKE_S * 0.75).ahead;
  assert.ok(rising > 0 && rising < 0.2);
});
