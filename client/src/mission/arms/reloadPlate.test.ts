import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { metalTones } from './reloadLight.ts';
import { openRelief, reloadPlate } from './reloadPlate.ts';
import { rigs } from './reloadTransforms.ts';
import { reloadCamera } from './reloadCamera.ts';

const area = 384 * 232;
const encode = (data: Uint8Array) => deflateSync(data).toString('base64');
const steel = [...metalTones()].filter(([, tone]) => tone.row === 0);
const flat = (level: number) => steel[level]![1].flat;

test('fine film follows the exposure index and tile anchor, leaving contacts, translucent glass, inks and other solids alone', async () => {
  const film = new Uint8Array(area * 2);
  const start = area + 384 * 44 + 12;
  film.set([14, 9, 15, 15, 22, 15, 15, 15], start);
  const relief = { film: encode(film), poses: [1, 0, 1] };
  const opened = await openRelief(relief);
  const c = steel[3]![0];
  const pixels = Uint32Array.of(c, c, c, c, c, 0x7fafafaf, 0, 0xff00ffff);
  reloadPlate(new Uint8ClampedArray(pixels.buffer), 8, 6, 22, Uint8Array.of(0, 1, 0, 0), opened, relief.poses[2]);
  assert.deepEqual(Array.from(pixels), [flat(5), flat(2), flat(3), flat(3), flat(3), 0x7fafafaf, 0, 0xff00ffff]);
});

test('a pack without film uses the same material keys as a ready surface', async () => {
  assert.equal(await openRelief(), undefined);
  const pixels = new Uint32Array(8).fill(steel[3]![0]);
  reloadPlate(new Uint8ClampedArray(pixels.buffer), 4, 0, 0, new Uint8Array(2));
  assert.ok(pixels.every((c) => c === flat(3)));
});

test('reject incomplete or misindexed films before exposing them to the compositor', async () => {
  const film = encode(new Uint8Array(area));
  for (const pose of [-1, 0.5, 1]) await assert.rejects(openRelief({ film, poses: [pose] }), /reload film/);
  await assert.rejects(openRelief({ film: encode(new Uint8Array(area - 1)), poses: [0] }), /reload film/);
});

test('a projection exists for every pose of both clocks and preserves the rest position when shared', () => {
  assert.equal(Object.keys(rigs).length, 20);
  const end = reloadCamera('Furrow', 19)!;
  assert.deepEqual(end(208, 162, 0.32), [208, 162]);
  for (const [name, rig] of Object.entries(rigs)) {
    for (const i of rig.index.keys()) {
      const project = reloadCamera(name, i);
      assert.ok(project);
      const [x, y] = project(254, 169, 0.36);
      assert.ok(Number.isFinite(x) && Number.isFinite(y));
    }
    assert.equal(reloadCamera(name, -1), undefined);
    assert.equal(reloadCamera(name, rig.index.length), undefined);
  }
});
