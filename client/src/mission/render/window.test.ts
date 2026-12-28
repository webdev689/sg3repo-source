import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAM, made, picture } from './rendererForTests.ts';

test('a sealed gallery stages two new pictures per frame and opens without another upload', async () => {
  const { g, uploads, passes } = await made();
  const tiles = Array.from({ length: 5 }, (_, i) => picture('wall' + i));
  let built = 0;
  function draw() {
    built++;
    for (const tex of tiles) g.tile(tex, [-1, 3, -12], [1, 3, -12], [1, 1, -12], [-1, 1, -12]);
  }
  for (const count of [2, 4, 5]) {
    g.begin({ ...CAM, gallery: true }, false);
    g.cache('sealed', draw, 'mission', 'unseen');
    g.end();
    assert.equal(uploads.length, count);
    assert.deepEqual(
      passes
        .at(-1)!
        .filter((s) => 'pipeline' in s)
        .map((s) => s.pipeline),
      [4],
    );
  }
  g.begin({ ...CAM, gallery: true }, false);
  g.cache('sealed', draw, 'mission', 'visible');
  g.end();
  assert.equal(built, 1);
  assert.equal(uploads.length, 5);
  assert.ok(passes.at(-1)!.some((s) => 'pipeline' in s && s.pipeline === 1));
});

test('offscreen terrain outside a gallery still prepares only its geometry', async () => {
  const { g, uploads } = await made();
  g.begin(CAM, true);
  g.cache(
    'field',
    () => g.tile(picture('ground'), [-1, 3, -12], [1, 3, -12], [1, 1, -12], [-1, 1, -12]),
    'field',
    'unseen',
  );
  g.end();
  assert.equal(uploads.length, 0);
});
