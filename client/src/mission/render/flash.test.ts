import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G } from './g.ts';
import { AT, FRAME_FLOATS } from './frameUniform.ts';
import { Flash } from './flash.ts';
import { made, CAM } from './rendererForTests.ts';

type Source = Parameters<G['light']>;
const shot: Source = [0, 1.63, -5.55, '#ff9933', 1.2, 6, 'player'];
const distant: Source = [0, 1, -44, '#ff4411', 1.9, 8, 'blast'];
const lamp: Source = [0, 1.6, -7, '#33bbee', 0.2, 4];
const arc: Source = [0, 1.6, -6.5, '#ff3300', 0.6, 3, 'lattice'];
const behind: Source = [0, 1.6, 10, '#ff5522', 3.5, 12, 'blast'];

test('a frame favours lights on screen, whatever the order, without another pass, write or upload', async () => {
  const { g, frame, passes, writes, uploads } = await made();
  function draw(sources: Source[]) {
    const before = [passes.length, writes.length, uploads.length];
    g.begin(CAM, false);
    for (const one of sources) g.light(...one);
    g.end();
    assert.deepEqual(
      [passes.length, writes.length, uploads.length].map((x, i) => x - before[i]!),
      [1, 1, 0],
    );
    return [...frame().slice(AT.flashPoint, AT.flashTint + 3)];
  }
  const together = [distant, lamp, arc, shot, behind];
  const selected = draw(together);
  const spill = [...g.spill!];
  assert.deepEqual(selected, draw([shot]));
  assert.deepEqual(g.spill, [0, 0, 0], 'the first-person baked muzzle is not counted twice');
  assert.deepEqual(selected, draw(together.reverse()));
  assert.deepEqual(g.spill, spill);
  assert.ok(spill[0]! > 0.35 && spill[2]! > 0.1, 'both the arc and the lamp reach the weapon under its own flash');
  assert.deepEqual(draw([lamp, behind, distant]), draw([lamp]));
  assert.ok(g.spill[2] > g.spill[0], 'the nearby blue fixture lights the hands');
  assert.deepEqual(draw([distant, arc, lamp]), draw([arc]));
  assert.ok(g.spill[0] > 0.3 && !g.spill[2], 'warm light reaches the player at half the radius');
  draw([distant]);
  assert.deepEqual(g.spill, [0, 0, 0], 'no spill outside the sphere');
  draw([behind]);
  assert.equal(frame()[AT.flashRange], 0, 'no combat light is wholly behind the camera');
  draw([]);
  assert.deepEqual(g.spill, [0, 0, 0]);
  assert.equal(frame()[AT.flashRange], 0);
});

test('coincident salvos with equal power at either shoulder have a stable winner', async () => {
  const { g, frame } = await made();
  for (const side of [-1, 1]) {
    g.begin(CAM, true);
    for (const x of [side, -side]) g.light(x, 1, -6, '#ff4455', 1, 5, 'blast');
    g.end();
    assert.equal(frame()[AT.flashPoint], -1);
  }
});

test('an explosion can bend leaves only while its light actually wins the frame', () => {
  const flash = new Flash();
  const frame = new Float32Array(FRAME_FLOATS);
  const forward = [0, 0, -1] as const;
  flash.begin(frame);
  flash.offer(CAM, forward, 0, 1, -7, '#ffaa33', 1.3, 6, 'blast');
  flash.finish(frame, CAM, forward);
  assert.equal(flash.blast, true);
  flash.begin(frame);
  assert.equal(flash.blast, false);
  frame.set([0, 1, -6], AT.flashPoint);
  frame.set([1, 0.5, 0.5], AT.flashTint);
  frame[AT.flashRange] = 9;
  flash.offer(CAM, forward, 0, 1, -24, '#ffaa33', 0.2, 4, 'blast');
  flash.finish(frame, CAM, forward);
  assert.equal(flash.blast, false);
});

test('three independent positions shrink with the rendering budget and reset on the next frame', async () => {
  const { g, frame, passes, writes, uploads } = await made();
  const ranges = [AT.flashRange, AT.secondRange, AT.thirdRange];
  const positions = [AT.flashPoint, AT.secondPoint, AT.thirdPoint];
  const lights = [shot, arc, lamp];
  for (const tier of [2, 0, 1, 2] as const) {
    g.begin({ ...CAM, visualTier: tier }, true);
    for (const source of [behind, distant, lamp, shot, arc, shot]) g.light(...source);
    g.end();
    const data = frame();
    assert.equal(data[AT.visualTier], tier);
    for (const [i, light] of lights.entries()) {
      assert.equal(data[ranges[i]!], i <= tier ? light[5] : 0);
      if (i <= tier)
        assert.deepEqual(
          [...data.slice(positions[i], positions[i]! + 3)],
          [light[0], light[1], light[2]].map(Math.fround),
        );
    }
  }
  g.begin(CAM, true);
  g.end();
  assert.equal(frame()[AT.visualTier], 2);
  assert.deepEqual(
    ranges.map((r) => frame()[r]),
    [0, 0, 0],
  );
  assert.deepEqual([passes.length, writes.length, uploads.length], [5, 5, 0]);
});

test('an offer repeated more strongly displaces its old copy without evicting the next light', async () => {
  const { g, frame } = await made();
  for (const order of [1, -1]) {
    g.begin(CAM, true);
    for (const side of [order, 0, -order]) g.light(side, CAM.y, -6, '#ff6600', 1, 4, 'blast');
    g.light(-order, CAM.y, -6, '#ff6600', 2, 4, 'blast');
    g.end();
    assert.deepEqual(
      [AT.flashPoint, AT.secondPoint, AT.thirdPoint].map((i) => frame()[i]),
      [-order, 0, order],
    );
    assert.equal(g.spill![0], 1, 'overlapping blast spill is bounded');
  }
});
