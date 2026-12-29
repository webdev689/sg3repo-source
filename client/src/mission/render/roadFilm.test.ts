import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldPlants } from '../field/arches.ts';
import { flora, species } from '../field/kit.ts';
import { plant } from '../field/understory.ts';
import { crownCell, crownSheet, crownStart } from './foliage.ts';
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

test('the game and survey replace only the three arch entries and close both source bitmaps', () => {
  const old = globalThis.OffscreenCanvas;
  const saved = flora.splice(0);
  let closed = 0;
  const image = (width: number, height: number) => ({ width, height, close: () => closed++ }) as unknown as ImageBitmap;
  const herbs = image(640, 576);
  const trees = image(768, 576);
  const copied: unknown[][] = [];
  globalThis.OffscreenCanvas = class {
    readonly getContext = () => ({ drawImage: (...args: unknown[]) => copied.push(args) });
  } as unknown as typeof OffscreenCanvas;
  try {
    fieldPlants(herbs, trees);
    assert.equal(closed, 2);
    assert.equal(flora.length, 12);
    assert.equal(new Set(flora).size, 10);
    assert.deepEqual(copied, [
      [trees, 0, 0],
      ...species.filter((_, i) => i % 4 !== 0).map(({ rect }) => [herbs, ...rect, 0, 0, rect[2], rect[3]]),
    ]);
    assert.equal(flora[0], flora[4]);
    assert.equal(flora[0], flora[8]);
    assert.throws(() => fieldPlants(herbs, image(384, 384)), /tree sheet/);
    assert.equal(closed, 4);
  } finally {
    flora.splice(0, flora.length, ...saved);
    globalThis.OffscreenCanvas = old;
  }
});

test('trees keep the same authored crop across detail settings, small plants, terrain grades and shadows', () => {
  const source = picture('trees', crownSheet[2], crownSheet[3]);
  const saved = flora.splice(
    0,
    flora.length,
    ...species.map((s, i) => (i % 4 === 0 ? source : picture(s.id, s.rect[2], s.rect[3]))),
  );
  const seen = new Set<number>();
  try {
    const stand = (film: boolean) => {
      setSurfacePass(film);
      const recorded: number[][] = [];
      for (const kind of [0, 4, 8])
        for (let n = 0; n < 64; n++)
          for (const height of [2, 9]) {
            plant(
              {
                sprite(sheet, x, y, z, w, h, _deck, sway) {
                  assert.equal(sheet, source);
                  assert.equal(x, n);
                  assert.equal(z, -21);
                  assert.equal(y, 4 - height * 0.03);
                  assert.ok(w > 0 && h === height && typeof sway === 'object');
                  assert.equal(sway.tint, 0x827561);
                  assert.equal(sway.dx, 0.3);
                  assert.equal(sway.dz, -0.2);
                  const index = sway.cell! - crownStart;
                  assert.equal(Math.floor(index / 4), kind / 4);
                  seen.add(index);
                  recorded.push([index, w, Number(sway.mirror)]);
                },
              },
              kind,
              n,
              4,
              -21,
              height,
              0x827561,
              0.3,
              -0.2,
            );
          }
      return recorded;
    };
    assert.deepEqual(stand(false), stand(true));
    assert.equal(seen.size, 12);
    for (const index of seen)
      assert.deepEqual(crownCell(index), [17 + 192 * (index % 4), 5 + 192 * Math.floor(index / 4), 158, 182]);
    assert.ok(FIELD_CAST.includes('st=crownAt(slot,local)'));
    assert.ok(FIELD_SHADER.includes('coords=crownAt(at.cell,uv)'));
  } finally {
    flora.splice(0, flora.length, ...saved);
    setSurfacePass(true);
  }
});

test('the last tree mip keeps three texels per cell, one texture and one draw for twelve trees', async () => {
  const { g, passes, uploads } = await made();
  const page = picture('trees', 768, 576);
  g.begin(CAM, true);
  for (let i = 0; i < 12; i++)
    g.sprite(page, i, 0, -14, 5, 7, undefined, { cell: crownStart + i, mirror: false, tint: 0xffffff });
  g.end();
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0]![1].mipLevelCount, 7);
  assert.deepEqual(
    passes
      .at(-1)!
      .filter((s) => 'draw' in s)
      .slice(1),
    [{ draw: 72, first: 0 }],
  );
});
