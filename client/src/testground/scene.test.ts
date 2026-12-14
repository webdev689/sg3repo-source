import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { rampOf, readPalette } from '../forge/palette.ts';
import { Camera } from './camera.ts';
import { COURSE, FIELD } from './course.ts';
import { packScene, solids } from './scene.ts';
import { SCENE_FLOATS } from './sceneShader.ts';

const PALETTE = readPalette(JSON.parse(readFileSync(new URL('../../../shared/palette.json', import.meta.url), 'utf8')));

/** The vertices of `floats`: each its place, its normal and its kind (0 the field, 1 a block). */
const verticesOf = (floats: Float32Array) =>
  Array.from({ length: floats.length / 7 }, (_vertex, index) => Array.from(floats.subarray(index * 7, index * 7 + 7)));

test('the field is one flat square, and each block its top and four sides, each lit by its own normal', () => {
  const vertices = verticesOf(solids(COURSE, FIELD));
  assert.equal(vertices.length, 6 + COURSE.length * 5 * 6);
  const field = vertices.slice(0, 6);
  assert.ok(
    field.every(
      ([x, y, z, , , up, kind]) =>
        Math.abs(x!) === FIELD && Math.abs(y!) === FIELD && z === 0 && up === 1 && kind === 0,
    ),
  );
  const [first] = COURSE;
  const top = vertices.slice(6, 12);
  assert.ok(top.every(([, , z, , , up, kind]) => z === first?.top && up === 1 && kind === 1));
  const sides = vertices.slice(12, 36);
  assert.ok(sides.every(([, , , east, south, up]) => up === 0 && Math.hypot(east!, south!) === 1));
});

test("the scene's numbers carry the view, the light and the sky's, the field's and the blocks' ramps", () => {
  const seen = new Camera().seen([0, 8, 1.7], 0, 0.3, 1.5, COURSE, 1);
  const values = packScene(seen, 1.5, PALETTE);
  assert.equal(values.length, SCENE_FLOATS);
  assert.deepEqual(Array.from(values.subarray(0, 16)), Array.from(seen.matrix));
  assert.deepEqual(Array.from(values.subarray(16, 19)), Array.from(new Float32Array(seen.eye)));
  const light = values.subarray(32, 35);
  assert.ok(Math.abs(Math.hypot(...light) - 1) < 1e-6 && light[2]! > 0, 'one light, from above');
  ['indigo', 'slate', 'gunmetal'].forEach((name, ramp) => {
    const [darkest] = rampOf(PALETTE, name);
    const first = 36 + ramp * 16 * 4;
    assert.deepEqual(Array.from(values.subarray(first, first + 4)), [
      ...(darkest ?? []).map((part) => Math.fround(part / 255)),
      1,
    ]);
  });
});
