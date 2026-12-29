import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { skinned } from '../../platform/armory.ts';
import { lightReload } from './reloadLight.ts';

const rgba = (rgb: number[]) => (0xff000000 | rgb[0]! | (rgb[1]! << 8) | (rgb[2]! << 16)) >>> 0;

test('a moving receiver keys the kit’s exact three surface ramps and ready light, leaving trim and lamps alone', () => {
  const kit = (file: string) =>
    readFileSync(new URL('../../../../tools/guns/page/src/' + file, import.meta.url), 'utf8');
  const bases = runInNewContext(
    [kit('finish.js'), kit('skin.js'), '[STEEL, CLARET_METAL, JOVIAN_METAL, SATURNIAN_METAL]'].join('\n'),
  ) as number[][][][];
  const finish = createRequire(import.meta.url)('../../../../tools/guns/finishLight.cjs') as (
    data: Uint8ClampedArray,
    surface: { k: number[]; s: number[]; z: number[] },
    id: string,
  ) => void;
  for (const base of bases) {
    const native = Uint32Array.from(base.flat().map(rgba));
    const expected = new Uint8ClampedArray(native.slice().buffer);
    const k = base.flatMap((row, i) => row.map(() => i));
    const s = base.flatMap((row) => row.map((_, i) => i * 2));
    finish(expected, { k, s, z: k.map(() => 1) }, '');
    // One row, no edge transfer. A sight has its own pane and receives no reload pass.
    for (const skin of [undefined, 'dusk', 'solar', 'glacier'] as const) {
      const pixels = native.slice();
      lightReload(new Uint8ClampedArray(pixels.buffer), pixels.length, skin);
      assert.deepEqual(
        pixels,
        new Uint32Array(expected.buffer).map((c) => (skin ? skinned(c, skin) : c)),
      );
    }
  }
});

test('a half-texel lip catches light, its recess drops a step, and the finish follows that light', () => {
  const row = [0xff0b0605, 0xff645043, 0xff645043, 0xff222222, 0xff8a7668, 0xff8a7668, 0];
  const face = [0xff0b0605, 0xff645043, 0xff645043, 0x48434241, 0xff31221a, 0xff31221a, 0];
  for (const skin of [undefined, 'dusk', 'solar', 'glacier'] as const) {
    const coat = (c: number) => (skin ? skinned(c, skin) : c) >>> 0;
    const pixels = Uint32Array.from([...row, ...face]);
    lightReload(new Uint8ClampedArray(pixels.buffer), row.length, skin);
    assert.deepEqual(
      [...pixels.slice(row.length)],
      [coat(0xff0b0605), coat(0xff907a68), coat(0xff6a5443), coat(0x48434241), coat(0xff362117), coat(0xff22120b), 0],
    );
  }
});
