import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { metalTones } from './reloadLight.ts';

const rgba = (rgb: number[]) => (0xff000000 | rgb[0]! | (rgb[1]! << 8) | (rgb[2]! << 16)) >>> 0;

test('a moving receiver keys the kit’s exact three surface ramps and ready light', () => {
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
    const tones = metalTones();
    assert.deepEqual(
      native.map((c) => tones.get(c)?.flat ?? c),
      new Uint32Array(expected.buffer),
    );
  }
});
