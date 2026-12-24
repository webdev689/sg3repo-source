import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldG } from '../render/g.ts';
import { drawRoad, fires, phases, type Wave } from './roadTiles.ts';

const road = { base: 80, half: 7, bends: [[46, 190, 0.4]], hills: [[9, 210, 1.2]] } as const;
const cam = { x: 0, y: 90, z: -4000, yaw: 0, pitch: 0 };
const wave = (front: number): Wave => ({ x: 0, z: -4290, front });

/** Counts the ground laid on a frame, in the cache and out of it, and keeps the cache as the renderer does. */
function counter() {
  const kept = new Map<string, string>();
  const laid = { kept: 0, live: 0 };
  let caching = false;
  const calls: Partial<FieldG> = {
    ground: () => void laid[caching ? 'kept' : 'live']++,
    cache(key, draw, revision = '') {
      if (kept.get(key) === revision) return;
      kept.set(key, revision);
      caching = true;
      draw();
      caching = false;
    },
  };
  const g = new Proxy(calls, { get: (from, key): unknown => Reflect.get(from, key) ?? (() => undefined) }) as FieldG;
  return (front?: number, yaw = 0) => {
    Object.assign(laid, { kept: 0, live: 0 });
    drawRoad(g, road, { ...cam, yaw }, front === undefined ? undefined : wave(front));
    return { ...laid };
  };
}

test('a column is still until the front is near it, and again once it has gone by', () => {
  assert.match(phases(road, 107, wave(-20)), /^0+$/);
  assert.match(phases(road, 107, wave(2000)), /^2+$/);
  // The front runs out from the middle: what it has left is inside, and what it has yet to reach is outside.
  assert.match(phases(road, 107, wave(300)), /^0*1+2+1+0*$/);
});

test('only the ground the front is crossing is laid on every frame', () => {
  const frame = counter();
  const whole = frame().kept;
  assert.ok(whole > 5000, String(whole));
  assert.equal(frame().live, 0);
  for (let i = 0; i < 35; i++) frame();
  // The wave setting out changes nothing yet.
  assert.deepEqual(frame(-20), { kept: 0, live: 0 });
  let most = 0;
  for (let front = 0; front < 1100; front += 1.2) most = Math.max(most, frame(front).live);
  assert.ok(most > 0 && most < whole * 0.45, `${most} of ${whole}`);
});

test('the road behind is made ready before the camera turns round on it', () => {
  const frame = counter();
  for (let i = 0; i < 35; i++) frame();
  assert.equal(frame(undefined, Math.PI).kept, 0);
});

test('something always burns along the road, off its lanes and before the camera, in the same places as it goes by', () => {
  const seen = new Set<string>();
  for (let z = -1400; z > -6000; z -= 90) {
    const view = { ...cam, z, yaw: Math.PI };
    const burning = [...fires(road, view)];
    assert.ok(burning.length > 0 && burning.length < 14, `${burning.length} at ${z}`);
    for (const [x, , at] of burning) {
      assert.ok(at > z, 'behind the camera');
      assert.ok(Math.abs(x - 46 * Math.sin(at / 190 + 0.4)) > road.half + 3, `on the road at ${at}`);
      seen.add(`${x} ${at}`);
    }
  }
  assert.ok(seen.size > 20 && seen.size < 60, `${seen.size} places`);
});
