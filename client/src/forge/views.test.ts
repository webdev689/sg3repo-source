import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bearing, Loop, runFrameSeconds, viewOf, walkFrameSeconds } from './views.ts';

const QUARTER = Math.PI / 2;

test('bearings run clockwise from north, y growing south', () => {
  assert.equal(bearing(0, 0, 0, -1), 0);
  assert.ok(Math.abs(bearing(0, 0, 1, 0) - QUARTER) < 1e-9);
  assert.ok(Math.abs(Math.abs(bearing(0, 0, 0, 1)) - Math.PI) < 1e-9);
});

test('a figure facing the eye shows its front, turned away its back, and one side mirrored', () => {
  // The eye stands south of the figure.
  const seen = (facing: number) => viewOf(facing, 0, 0, 0, 10);
  assert.deepEqual(seen(Math.PI), { view: 0, mirrored: false });
  assert.deepEqual(seen(0), { view: 4, mirrored: false });
  assert.deepEqual(seen(Math.PI + Math.PI / 4), { view: 1, mirrored: false });
  assert.deepEqual(seen(-QUARTER), { view: 2, mirrored: false });
  assert.deepEqual(seen(QUARTER), { view: 2, mirrored: true });
  assert.deepEqual(seen(Math.PI - Math.PI / 4), { view: 1, mirrored: true });
});

test('a walk and a run step slower below their full pace, never faster above it', () => {
  assert.equal(walkFrameSeconds(4.43), 0.25);
  assert.ok(Math.abs(walkFrameSeconds(4.43 / 2) - 0.5) < 1e-9);
  assert.equal(walkFrameSeconds(20), 0.25);
  assert.equal(walkFrameSeconds(0), 0.25);
  assert.equal(runFrameSeconds(7.59), 0.125);
});

test('a loop goes on from where it is when its pace or its move changes', () => {
  const loop = new Loop();
  assert.equal(loop.frame(8, 0, 0.25), 0);
  assert.equal(loop.frame(8, 0.25, 0.25), 1);
  assert.equal(loop.frame(8, 0.25, 0.125), 3);
  assert.equal(loop.frame(4, 0.125, 0.125), 0);
  assert.equal(loop.frame(0, 1, 0.1), 0);
});
