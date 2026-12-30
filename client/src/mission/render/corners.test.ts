import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shared } from './corners.ts';
import { FLOATS } from './geometry.ts';
import { made, CAM, drawnFrom } from './rendererForTests.ts';

test('each different vertex is kept once, and every one is drawn as it was, in its order', () => {
  const seeded = (i: number) => Math.fround(Math.sin(i * 12.9898) * 43758.5453);
  for (const kinds of [1, 7, 900, 70_000]) {
    const count = 3 * kinds,
      own = new Float32Array(count * FLOATS);
    // Each comes three times over, spread through the rest; one float in eight tells it from the next.
    for (let i = 0; i < count; i++)
      for (let k = 0; k < FLOATS; k++) own[i * FLOATS + k] = k === 5 ? seeded((i * 101) % kinds) : k;
    const { corners, which } = shared(own.slice());
    assert.equal(corners.length / FLOATS, new Set(Array.from({ length: kinds }, (_, i) => seeded(i))).size);
    assert.equal(which.BYTES_PER_ELEMENT, kinds < 65_536 ? 2 : 4);
    for (let i = 0; i < own.length; i++)
      if (corners[which[i >> 3]! * FLOATS + (i & 7)] !== own[i]) assert.fail(`float ${i} of ${kinds} kinds`);
  }
  const signs = shared(new Float32Array([0, 0, 0, 0, 0, 0, 0, 0, -0, 0, 0, 0, 0, 0, 0, 0]));
  assert.deepEqual([...signs.which], [0, 1], 'told apart to the bit');
});

test('a hill keeps a corner for six it is drawn with, and a frame is packed as it is', async () => {
  const { g, passes } = await made();
  const at = (x: number, z: number) => [x, Math.sin(x + z), -z - 4] as const,
    soil = (x: number, z: number) => ({ light: [x / 99, z / 99, 0.5] as const, slope: 0.5, sun: x / 99 });
  const hill = () => {
    for (let x = 0; x < 40; x++)
      for (let z = 0; z < 40; z++) {
        const corner = [x, z] as const,
          far = [x + 1, z + 1] as const;
        for (const side of [[x + 1, z] as const, [x, z + 1] as const])
          g.ground(at(...corner), at(...side), at(...far), soil(...corner), soil(...side), soil(...far));
      }
  };
  g.begin(CAM, true);
  g.cache('hill', hill);
  hill();
  g.end();
  const [kept, frame] = passes.at(-1)!.flatMap((step) => ('vertices' in step ? [step.vertices] : []));
  assert.ok(frame!.size === 40 * 40 * 6 * 32 && kept!.size < frame!.size / 4, `${kept!.size} of ${frame!.size}`);
  assert.deepEqual(drawnFrom(kept!), frame!.data);
});
