import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Hold, letSlide } from './hold.ts';

test('a hold acts once, at the end of its own time, and starts again from nothing once let go', () => {
  const hold = new Hold(700);
  const steps = [
    [true, 100, 0, false],
    [true, 450, 0.5, false],
    [false, 700, 0, false],
    [true, 1000, 0, false],
    [true, 1700, 0, true],
    [true, 9000, 0, false],
  ] as const;
  for (const [held, now, share, done] of steps) assert.deepEqual(hold.hold(held, now), { share, done }, String(now));
});

test('a finger is let go of what it landed on, so sliding off a held button leaves it; a mouse is held by nothing', () => {
  for (const captured of [true, false]) {
    const freed: number[] = [];
    const target = { hasPointerCapture: () => captured, releasePointerCapture: (id: number) => freed.push(id) };
    letSlide({ target, pointerId: 7 } as unknown as PointerEvent);
    assert.deepEqual(freed, captured ? [7] : []);
  }
});
