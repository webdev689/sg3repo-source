import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { RAUM_MOON, skyAt } from '../platform/skyCatalog.ts';
import { orbitalView } from './bridge.ts';

test('the window atlas follows the chart order, ring flags and the local system for every orbit', () => {
  const board = readFileSync(new URL('../../../tools/stargrim/conquest-board.tsv', import.meta.url), 'utf8');
  const hosts = board
    .split(/\r?\n/)
    .map((row) => row.split('\t'))
    .filter(([, kind]) => kind === 'hub' || kind === 'world');
  assert.equal(hosts.length, 36);
  for (const [index, row] of hosts.entries()) {
    const view = orbitalView(row[4]!);
    const sky = skyAt(row[2]!)!;
    const siblings = sky.planets.filter((body) => body.resolved);
    assert.equal(view[1], index);
    assert.equal(view[2], Number(row[12] === 'true'));
    assert.equal(view[3], siblings.length + sky.moons.length);
    assert.ok(view[3] <= 6 && view.every(Number.isFinite));
    for (const [i, body] of siblings.entries()) {
      assert.equal(
        view[10 + i * 8],
        hosts.findIndex((other) => other[2] === body.id),
      );
    }
    for (const [i, moon] of sky.moons.entries()) {
      const start = 4 + 8 * (i + siblings.length);
      assert.deepEqual(view.slice(start, start + 4), Float32Array.of(...moon.direction, Math.sin(moon.radius)));
      assert.equal(view[start + 6], -1);
    }
  }
});

test('Raum sees the shared rocky moon and unknown older saves have no invented planet', () => {
  const view = orbitalView(' Raum ');
  assert.deepEqual(view.slice(0, 7), Float32Array.of(0, 0, 0, 1, ...RAUM_MOON.direction));
  assert.deepEqual(orbitalView('Forgotten orbit'), Float32Array.of(0, -1, 0, 0, ...new Float32Array(48)));
});
