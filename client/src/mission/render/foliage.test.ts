import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gradeKey, leafCell, plantSheet } from './foliage.ts';
import { AT } from './frameUniform.ts';
import { CAM, drawnFrom, made, picture, type Step } from './rendererForTests.ts';
import { scree } from '../field/understory.ts';
import { FINISH } from './geometry.ts';

const vertices = (steps: readonly Step[]) => steps.find((s) => 'vertices' in s)!.vertices.data;

test('all leaf crops have an independent two-pixel margin at the edge and across both banks', () => {
  const cells = new Set<string>();
  for (let i = 0; i < 32; i++) {
    const [x, y, w, h] = leafCell(i);
    assert.equal(x % 64, 2);
    assert.equal(y % 64, 2);
    assert.equal(w, 60);
    assert.equal(h, 60);
    assert.ok(x + w + 2 <= plantSheet[2] && y + h + 2 <= plantSheet[3]);
    cells.add([x, y].join());
  }
  assert.equal(cells.size, 32);
});

test('a rolled view cannot move a planted mark, and slope packing preserves all corner coordinates', async () => {
  const { g, passes, frame } = await made();
  const sheet = picture('herb', 256, 512);
  const grade = (x: number, z: number) => 0.28 * (x - 5) - 0.47 * (z + 4);
  const byte = (x: number) => (x > 127 ? x - 256 : x);
  let baseline: number[] | undefined;
  for (const yaw of [0, 0.34, 1.5, -0.86]) {
    g.begin({ ...CAM, skyTime: 3.21, steadyLeaves: yaw > 0, yaw, roll: yaw * 0.45 }, true);
    g.sprite(sheet, 5, 0.9, -4, 0.74, 0.35, undefined, { dx: 0.28, dz: -0.47, tint: 0x908070, cell: 31, mirror: true });
    g.contact(5, 1, -4, 0.16, 0.16, 0.45, undefined, grade, 'blade');
    g.end();
    assert.equal(frame()[AT.steadyLeaves], Number(yaw > 0));
    assert.equal(frame()[AT.skyTime], Math.fround(3.21));
    const data = vertices(passes.at(-1)!);
    const current = [...data.slice(0, 96)];
    if (baseline) assert.deepEqual(current, baseline);
    baseline = current;
    for (let n = 0; n < 6; n++) {
      const u = data[8 * n + 6]!,
        v = data[8 * n + 7]!,
        bits = Math.floor(v / 2);
      assert.equal(u, 64 + [0, 1, 1, 0, 1, 0][n]!);
      assert.equal(v % 2, [0, 0, 1, 0, 1, 1][n]);
      assert.equal(byte(bits & 255), 28);
      assert.equal(byte(bits >> 8), -47);
      assert.equal(data[8 * n + 5], 0x908070);
      const at = 48 + n * 8;
      assert.ok(Math.abs(data[at + 1]! - (1 + grade(data[at]!, data[at + 2]!))) < 0.000001);
      assert.equal(data[at + 4], 1);
      assert.equal(data[at + 5], -1);
    }
  }
  assert.equal(gradeKey(0, 0), 0);
  assert.equal(gradeKey(-2, 12), gradeKey(-1.27, 1.27));
});

test('each stone has four joined facets and the same buried peak at the far edge, with no extra draws per stone', async () => {
  const { g, passes } = await made();
  const count = 64;
  g.begin(CAM, true);
  for (let i = 0; i < count; i++) scree(g, i, 4, -8, 0.3, 0x958a77, i, 0.14, -0.26);
  g.end();
  const steps = passes.at(-1)!;
  // The sky comes between what is solid and the marks laid over it.
  assert.deepEqual(
    steps.filter((s) => 'draw' in s),
    [
      { draw: count * 12, first: 0 },
      { draw: 3, first: 0 },
      { draw: count * 6, first: count * 12 },
    ],
  );
  const data = vertices(steps);
  const heights = new Set<number>();
  for (let i = 0; i < count; i++) {
    const first = i * 96,
      top = data.slice(first + 16, first + 24);
    const [x, y, z] = top;
    const surface = 4 + 0.14 * (x! - i) - 0.26 * (z! + 8);
    assert.ok(y! > surface && y! - top[7]! < surface);
    heights.add(Math.round(1000 * (y! - surface)));
    for (let n = 0; n < 4; n++) {
      const face = first + n * 24;
      assert.equal(data[face + 6], FINISH.stone);
      assert.equal(data[face + 7], 0);
      assert.deepEqual(data.slice(face + 16, face + 19), top.slice(0, 3));
      assert.deepEqual(data.slice(face + 22, face + 24), top.slice(6, 8));
      const next = first + ((n + 1) % 4) * 24;
      assert.deepEqual(data.slice(face + 8, face + 11), data.slice(next, next + 3));
    }
    assert.equal(data[count * 96 + 48 * i + 4], 2);
  }
  assert.ok(heights.size > 18);
});

test('the 32 ground-cover cells use one upload, one draw and no mip smaller than a cell per texel', async () => {
  const { g, passes, uploads, copies } = await made();
  const page = picture('understory', 256, 512);
  for (let turn = 0; turn < 2; turn++) {
    g.begin({ ...CAM, yaw: turn }, true);
    g.cache('bed', () => {
      for (let cell = 0; cell < 32; cell++)
        g.sprite(page, cell, 0, -7, 0.5, 0.25, undefined, { cell, mirror: cell % 2 === 0, tint: 0xe1d2c3 });
    });
    g.end();
    const steps = passes.at(-1)!;
    assert.deepEqual(steps.filter((s) => 'draw' in s).slice(1), [{ draw: 32 * 6, first: 0 }]);
    const saved = steps.find((s) => 'vertices' in s);
    assert.ok(saved);
    const data = drawnFrom(saved.vertices);
    for (let i = 0; i < 32; i++) {
      const start = i * 48;
      assert.deepEqual(
        [...data.slice(start + 3, start + 8)],
        [i % 2 === 0 ? -0.5 : 0.5, -0.25, 0xe1d2c3, 2 * (i + 1), 0],
      );
      assert.equal(data[start + 14], 2 * (i + 1) + 1);
      assert.equal(data[start + 23], 1);
    }
  }
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0]![1].mipLevelCount, 7);
  assert.equal(copies.length, 6);
});
