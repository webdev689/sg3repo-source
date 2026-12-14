import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Place, standingAt } from '../rules/walker.ts';
import { PLACEHOLDER_SMOOTHING, Smoothing, type Ticks } from './smoothing.ts';

const ticksAt = (x: number, z = 0): Ticks => ({ body: standingAt(x, 0, z, 0), previous: standingAt(x - 0.1, 0, z, 0) });
const near = (got: Place | null, wanted: Place, said = '') =>
  assert.ok(
    got && Math.hypot(got.x - wanted.x, got.y - wanted.y, got.z - wanted.z) < 1e-12,
    `${said} ${JSON.stringify(got)} is not ${JSON.stringify(wanted)}`,
  );

test('a body is drawn between the tick before and the last, and a correction from where it was, falling away', () => {
  const smoothing = new Smoothing();
  near(smoothing.drawnAt(ticksAt(1, 0.25), 0.5, 0), { x: 0.95, y: 0, z: 0.25 });
  smoothing.moved(ticksAt(1, 0.25), ticksAt(0.5));
  near(smoothing.drawnAt(ticksAt(0.5), 1, 0), { x: 1, y: 0, z: 0.25 });
  const settle = PLACEHOLDER_SMOOTHING.settleSeconds;
  near(smoothing.drawnAt(ticksAt(0.5), 1, settle), { x: 0.5 + 0.5 / Math.E, y: 0, z: 0.25 / Math.E });
  near(
    smoothing.settle,
    { x: 0.5 / Math.E, y: 0, z: 0.25 / Math.E },
    'what is left, for what is drawn ahead of a tick',
  );
  near(smoothing.drawnAt(ticksAt(0.5), 1, 1), { x: 0.5, y: 0, z: 0 });
  near(smoothing.settle, { x: 0, y: 0, z: 0 });
  assert.equal(smoothing.drawnAt({ body: null, previous: null }, 0.5, 0), null, 'nothing to draw yet');
});

test('a correction that moves the last tick otherwise than the one before never jumps at any share of a tick', () => {
  const was: Ticks = { body: standingAt(1, 0, 0, 0), previous: standingAt(0.9, 0, 0, 0) };
  // The room had the body stand still: both ticks where the newest stood.
  const now: Ticks = { body: standingAt(0.9, 0, 0, 0), previous: standingAt(0.9, 0, 0, 0) };
  for (const share of [0, 0.25, 0.5, 1]) {
    const smoothing = new Smoothing();
    const before = smoothing.drawnAt(was, share, 0);
    smoothing.moved(was, now);
    near(smoothing.drawnAt(now, share, 0), before ?? { x: Number.NaN, y: 0, z: 0 });
  }
  const smoothing = new Smoothing();
  smoothing.moved(was, now);
  smoothing.ticked();
  const next: Ticks = { body: standingAt(0.9, 0, 0, 0), previous: now.body };
  near(smoothing.drawnAt(next, 0, 1), { x: 0.9, y: 0, z: 0 });
});

test('a correction too far to glide is drawn at once, the tick before with it', () => {
  const smoothing = new Smoothing();
  const far = PLACEHOLDER_SMOOTHING.snapUnits + 1;
  smoothing.moved(ticksAt(0), { body: standingAt(0, 0, far, 0), previous: standingAt(0, 0, far, 0) });
  near(smoothing.drawnAt({ body: standingAt(0, 0, far, 0), previous: standingAt(0, 0, far, 0) }, 0.5, 0), {
    x: 0,
    y: 0,
    z: far,
  });
  // The first word from the room is no correction.
  smoothing.moved({ body: null, previous: null }, ticksAt(1));
  near(smoothing.drawnAt(ticksAt(1), 1, 0), { x: 1, y: 0, z: 0 });
});
