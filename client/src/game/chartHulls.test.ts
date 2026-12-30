import assert from 'node:assert/strict';
import { test } from 'node:test';
import { factions } from '../../../shared/crew/portrait.ts';
import type { ConquestPass } from '../gpu/conquestPass.ts';
import { chartHull, fleetIcon } from './chartHulls.ts';
import { ChartPaint } from './conquestPaint.ts';

test('five distinct cached ship outlines fit the smallest chart markers with bow up', () => {
  const profiles = ['icon-ship', ...factions.map((faction) => fleetIcon({ faction, hull: [1, 0, 0] })!)].map((key) => {
    const profile = chartHull(key)!;
    assert.equal(profile, chartHull(key));
    const { outline, triangles } = profile;
    assert.ok(triangles.length > 6 && triangles.length <= 84);
    assert.deepEqual(new Set(outline), new Set(triangles));
    assert.equal(outline[0]![1], -0.5);
    assert.equal(outline[outline.length / 2]![1], 0.5);
    for (const [x, y] of outline) assert.ok(Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5, key);
    const span = outline.map(([x]) => x);
    assert.ok((Math.max(...span) - Math.min(...span)) * 11 >= 4, key);
    return JSON.stringify(triangles);
  });
  assert.equal(new Set(profiles).size, 5);
  assert.equal(chartHull('icon-forward'), undefined);
});

test('the chart rotates the projected ship about its centre and preserves signal opacity without a sprite', () => {
  const key = 'icon-ship';
  const ship = chartHull(key)!;
  const paint = new ChartPaint({}, { worlds: [], sectors: [], systems: [], factions: [] });
  paint.begin({ width: 160, height: 90, ratio: 1 }, { x: 0, y: 0, w: 160, h: 90 }, 0, false);
  paint.image(key, 80, 45, 11, 15, '#aabbcc80', Math.PI / 2);
  let submitted = false;
  paint.submit(
    {
      draw(_target: GPUTexture, _view: unknown, values: Float32Array, count: number) {
        submitted = true;
        assert.equal(count, ship.triangles.length);
        const bits = new Uint32Array(values.buffer);
        for (const [i, [x, y]] of ship.triangles.entries()) {
          assert.ok(Math.abs(values[i * 6]! - (80 - y * 15)) < 1e-5);
          assert.ok(Math.abs(values[i * 6 + 1]! - (45 + x * 11)) < 1e-5);
          assert.equal(bits[i * 6 + 4], 0x80ccbbaa);
          assert.equal(values[i * 6 + 5], 0);
        }
      },
    } as unknown as ConquestPass,
    {} as GPUTexture,
  );
  assert.ok(submitted);
});
