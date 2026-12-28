import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flora } from '../field/kit.ts';
import { plant } from '../field/understory.ts';
import { crownSize, crownStart } from './foliage.ts';
import { FIELD_CAST } from './fieldShadows.ts';
import { CAM, made, picture } from './rendererForTests.ts';
import { crewSheets, rutProfiles, setSurfacePass, tileProfile } from './roadFilm.ts';
import { FIELD_SHADER, WORLD_SHADER } from './shader.ts';

test('switching off surface detail also clears profiles on already baked paving and crew', () => {
  const road = picture('road', 128, 2048);
  const crew = picture('crew', 21, 8);
  rutProfiles.set(road, [2, 0.25, 0.5]);
  crewSheets.add(crew);
  try {
    setSurfacePass(false);
    assert.equal(tileProfile(road), undefined);
    assert.equal(tileProfile(crew), undefined);
  } finally {
    setSurfacePass(true);
  }
  assert.equal(tileProfile(road), rutProfiles.get(road));
  assert.deepEqual(tileProfile(crew), [1, -21, 8]);
});

test('only registered paving carries the wet profile, without another texture or extra vertices', async () => {
  const { g, passes, uploads } = await made();
  const road = picture('road', 128, 2048);
  const decal = picture('other', 128, 2048);
  const profile = [2, 14 / 64, 34 / 64] as const;
  rutProfiles.set(road, profile);
  g.begin(CAM, true);
  for (const [image, depth] of [
    [road, undefined],
    [decal, undefined],
    [road, 6],
  ] as const)
    g.tile(image, [-1, 0, -8], [1, 0, -8], [1, 0, -9], [-1, 0, -9], undefined, depth);
  g.end();
  const v = passes.at(-1)!.find((s) => 'vertices' in s)!.vertices.data;
  for (let i = 0; i < 6; i++) assert.deepEqual([...v.slice(i * 8 + 3, i * 8 + 6)], profile);
  for (let i = 12; i < 18; i++) assert.deepEqual([...v.slice(i * 8 + 3, i * 8 + 6)], [1, 1, 1]);
  // A projection can reuse a registered texture. Its depth must override the road tag.
  for (let i = 6; i < 12; i++) assert.deepEqual([...v.slice(i * 8 + 3, i * 8 + 6)], [-6, 1, 0]);
  assert.equal(uploads.filter(([p]) => p === road || p === decal).length, 2);
  for (const shader of [FIELD_SHADER, WORLD_SHADER]) assert.ok(shader.includes('col=roadFilm('));
});

test('the original arch supplies four rooted silhouettes in one sheet, with matching shadow crops', () => {
  const source = picture('green-arch', ...crownSize);
  const old = globalThis.OffscreenCanvas;
  const saved = flora.splice(0, 1, source);
  const cells = new Set<number>();
  const pages = new Set<OffscreenCanvas>();
  let samples = 0;
  let bakes = 0;
  const pen = new Proxy({}, { get: () => () => {} });
  globalThis.OffscreenCanvas = class {
    readonly getContext = (kind: string) => {
      assert.equal(kind, '2d');
      bakes++;
      return pen;
    };
  } as unknown as typeof OffscreenCanvas;
  try {
    const stand = (film: boolean) => {
      setSurfacePass(film);
      for (let n = 0; n < 64; n++) {
        plant(
          {
            sprite(sheet, x, y, z, w, h, _deck, sway) {
              assert.equal(x, n);
              assert.equal(z, -21);
              assert.equal(y, 4 - 9 * 0.03);
              assert.ok(w > 0 && h === 9 && typeof sway === 'object');
              samples++;
              if (!film) {
                assert.equal(sheet, source);
                assert.equal(sway.cell, undefined);
              } else {
                pages.add(sheet);
                cells.add(sway.cell!);
              }
            },
          },
          0,
          n,
          4,
          -21,
          9,
        );
      }
    };
    stand(false);
    assert.equal(bakes, 0);
    stand(true);
    assert.equal(bakes, 1);
    assert.equal(samples, 128);
    assert.equal(pages.size, 1);
    assert.deepEqual(cells, new Set([0, 1, 2, 3].map((n) => n + crownStart)));
    assert.ok(FIELD_CAST.includes('st=crownAt(slot,local)'));
    assert.ok(FIELD_SHADER.includes('coords=crownAt(at.cell,uv)'));
  } finally {
    flora.splice(0, 1, ...saved);
    globalThis.OffscreenCanvas = old;
    setSurfacePass(true);
  }
});
