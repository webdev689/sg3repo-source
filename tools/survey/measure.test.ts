import { test } from 'node:test';
import assert from 'node:assert/strict';
import { samples } from './measure.ts';
import { pacing } from './fieldControls.ts';

test('180 completed intervals exclude the world load and report the 95th percentile', () => {
  const next = samples();
  for (let tick = 0; tick < 12; tick++) assert.equal(next(1700 * tick), undefined);
  let now = 11 * 1700;
  for (let tick = 1; tick < 180; tick++) assert.equal(next((now += tick <= 10 ? 50 : 20)), undefined);
  const report = next(now + 20)!;
  assert.equal(report.p95, 50);
  assert.ok(Math.abs(report.fps - 180 / 3.9) < 1e-9);
});
test('persistent slow draws lower resolution, healthy ones restore it and a pause never forces a downgrade', () => {
  const speed = pacing();
  let now = 5;
  const series = (dt: number, count: number) => {
    for (let i = 0; i < count; i++) speed.frame((now += dt), dt - 1);
  };
  series(10000, 1);
  speed.reset();
  series(17, 2);
  assert.equal(speed.scale(), 1);
  series(46, 130);
  assert.equal(speed.scale(), 0.65);
  series(16, 510);
  assert.equal(speed.scale(), 1);
});

test('running in Full never drives Auto to its lowest resolution in the background', () => {
  const speed = pacing();
  for (let i = 1; i <= 120; i++) speed.frame(i * 60, 54, false);
  assert.equal(speed.scale(), 1);
  for (let i = 121; i <= 250; i++) speed.frame(i * 60, 54);
  assert.equal(speed.scale(), 0.65);
  speed.reset();
  let last;
  for (let i = 251; i <= 269; i++) last = speed.frame(i * 60, 54, false);
  assert.equal(last?.scale, 1);
});

test('fallback devices and retries begin in low power and can recover with sustained fast frames', () => {
  const speed = pacing();
  speed.conserve();
  assert.equal(speed.scale(), 0.72);
  for (let i = 1; i < 80; i++) speed.frame(i * 64, 60);
  speed.conserve();
  assert.equal(speed.scale(), 0.65);
  for (let i = 1; i < 521; i++) speed.frame(6000 + i * 16, 8);
  assert.equal(speed.scale(), 1);
});
