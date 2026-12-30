import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldG } from '../render/g.ts';
import { FieldWear } from './fieldDamage.ts';
import { planHold } from './holdPlan.ts';
import { provinces } from './provinces.ts';
import { generateRegion, type Region } from './regions.ts';
import { operationScene } from './scene.ts';

test('a crater near a corner reaches the adjacent channel, without rebuilding dry ground on every tick', () => {
  const region = generateRegion(provinces[1], 1041);
  const damage = new FieldWear(region, []);
  const crater = { x: 5, z: 5, radius: 1, depth: 0.36 };
  const place = (depth: number) => damage.take({ parts: [], craters: [{ ...crater, depth }] }, 1);
  place(crater.depth);
  const by = (x: number, z: number) => [{ x, z, x1: x + 4, z1: z }],
    water = by(-6, -4);
  // 128 m squares in a 2048 m survey. (8,8) holds the crater, (7,7) is across the corner.
  const cuts = damage.tileCuts(136),
    stream = damage.streamKey(119, water);
  assert.deepEqual(cuts, [crater]);
  assert.ok(stream);
  assert.equal(damage.tileKey(119), '');
  assert.equal(damage.streamKey(136, by(60, 60)), '', 'a stream far from the crater stays as it is');
  assert.equal(damage.streamKey(102, water), '');
  place(crater.depth);
  assert.equal(damage.tileCuts(136), cuts);
  place(0.42);
  assert.notEqual(damage.streamKey(119, water), stream);
  damage.take({ parts: [], craters: [] }, 2);
  assert.equal(damage.streamKey(119, water), '');
  place(0.3);
  damage.reset();
  assert.equal(damage.streamKey(119, water), '');
  assert.equal(damage.tileCuts(136), undefined);
});

test('fortifying a city with the same seed invalidates the shared geometry and sunlight', () => {
  function keys(region: Region) {
    const cam = { x: 0, y: 60, z: 0, pitch: 0, yaw: 0 };
    let terrain = '',
      light = '';
    const g: Pick<FieldG, 'cam' | 'begin' | 'cache' | 'tri' | 'sprite' | 'end'> = {
      cam,
      begin(c) {
        this.cam = c;
        terrain = c.atmosphere?.terrainKey ?? '';
        light = c.atmosphere?.sunKey ?? '';
      },
      cache() {},
      tri() {},
      sprite() {},
      end() {},
    };
    operationScene(region)(g as FieldG, cam, 0, 0);
    assert.ok(terrain && light);
    return { terrain, light };
  }
  const open = keys(generateRegion(provinces[5], 3384, 'Fallen city'));
  const keep = keys(generateRegion(provinces[5], 3384, 'Fallen city', 1024, planHold));
  assert.notEqual(open.terrain, keep.terrain);
  assert.notEqual(open.light, keep.light);
});
