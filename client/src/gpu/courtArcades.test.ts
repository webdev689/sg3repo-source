import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearMarket } from './courtArcades.ts';
import type { City } from './raumData.ts';

// One support triangle and a few of the original scene's particle cards suffice
// to exercise the clearing without loading the rest of the city.
function market() {
  const card = (name: string, x: number, z: number): City['movers'][number] => ({
    name,
    lit: true,
    pts: [
      [x, 1.9, z],
      [x, 1.9, z - 0.052],
      [x, 2, z - 0.052],
      [x, 2, z],
    ],
    track: [
      [0, 0, 0],
      [0, -0.0542, 0],
    ],
  });
  const support = new Float32Array(36);
  support.set([-13.491, 3, 2.85]);
  support.set([-13.491, 3.1, 2.85], 12);
  support.set([-13.491, 3.7, 4.8], 24);
  const city: City = {
    parts: [{ id: 'High market', first: 0, count: 3, track: [], min: [-23.7, 0, -4.94], max: [23.7, 3.7, 4.94] }],
    glows: [[[-13.491, 3, 2.85], 0.4, [1, 0.8, 0.5], 0.8, null]],
    lights: [],
    flora: [],
    blocks: [
      { x: 25, z: 1, w: 2, d: 1, s: 0, c: 1 },
      ...Array.from({ length: 4 }, (_id, i) => ({
        x: i < 2 ? -17.84 : 17.84,
        z: i % 2 ? 2.86 : -2.86,
        w: 4.03,
        d: 4.75,
        s: 1,
        c: 0,
      })),
    ],
    tex: {},
    cutData: { clips: [], periods: {}, aliases: {}, once: [], samples: '', poses: '' },
    people: ['Ada', 'Jun', 'Tal', 'Noa'].map<City['people'][number]>((name, i) => ({
      id: 'vendor-' + i,
      name,
      role: 'seller',
      outfit: i,
      lines: [],
      track: [[i < 2 ? -17.1 : 17.1, i % 2 ? 2.5 : -2.5, 0, 'idle', 0]],
    })),
    movers: [
      ...[4.476, 4.085, 3.694].map((z) => card('market.spray', -16.151, z)),
      card('market.steam', -15.917, -0.9665),
      card('market.spray', -15.858, -1.0495),
      card('market.spray', 15.817, 1.6475),
    ],
  };
  clearMarket(city, support);
  return { city, support };
}

test('retired sellers leave no work loop, steam or suspended spray and the festoon stays lit', () => {
  const { city, support } = market();
  assert.deepEqual(
    city.blocks.map(({ x }) => x),
    [25],
    'only the four old footprints go',
  );
  assert.deepEqual(city.people, []);
  assert.ok(support[1]! > 4.5 && Math.abs(support[1]! - city.glows[0]![0][1]) < 0.00001);
  assert.ok(city.parts[0]!.max[1] >= support[13]!);
  assert.equal(city.movers.length, 0);
});
