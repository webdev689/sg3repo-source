import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pantherHeading } from './escorts.ts';
import { SKY_WORLDS } from '../../platform/skyCatalog.ts';
import type { Camera, FieldG, Point } from '../render/g.ts';
import { generateOperation } from './layout.ts';
import { provinces } from './provinces.ts';
import { forecast, operationScene } from './scene.ts';

const camera: Camera = { x: 0, y: 48, z: 0, yaw: 0, pitch: 0 };

test('each world retains its chart sky as the front passes and visibility falls', () => {
  const terrain = generateOperation(provinces[1], 1041);
  for (const province of provinces) {
    const op = { ...terrain, province };
    const clear = forecast(op, camera, 0, 0),
      storm = forecast(op, camera, 7, 1);
    assert.equal(storm.moons, SKY_WORLDS.find((w) => w.id === province.id)!.moons);
    assert.equal(clear.moons, storm.moons);
    assert.ok(storm.visibility < clear.visibility);
    assert.notEqual(storm.haze, clear.haze);
    if (province.id === 'tern') assert.equal(storm.visibility, 220);
    assert.deepEqual(forecast(op, camera, 13), forecast(op, { ...camera, yaw: 1 }, 13));
    assert.notEqual(forecast(op, camera, 1).front, forecast(op, camera, 55).front);
  }
});

test('turning in place keeps snowflakes in the overlapping part of both views', () => {
  const op = generateOperation(provinces[1], 1041),
    draw = operationScene(op);
  function snow(yaw: number) {
    const vertices: Point[] = [];
    const g: Pick<FieldG, 'cam' | 'begin' | 'cache' | 'sprite' | 'end' | 'tri'> = {
      cam: camera,
      begin(c: Camera) {
        this.cam = c;
      },
      cache() {},
      sprite() {},
      end() {},
      tri(a: Point) {
        vertices.push(a);
      },
    };
    draw(g as FieldG, { ...camera, yaw }, 9, 1);
    return vertices.filter(([x, , z]) => -z > 1 && x * Math.sin(0.6) - z * Math.cos(0.6) > 1);
  }
  const before = snow(0);
  assert.ok(before.length > 40);
  assert.deepEqual(before, snow(0.6));
});

test('portrait, wide and downward views retain tiles beneath the camera and preserve the identity of the terrain', () => {
  const op = generateOperation(provinces[0], 7314);
  const draw = operationScene(op);
  function coverage(width: number, height: number, pitch: number, yaw: number, locked: boolean) {
    const tiles = new Map<string, string>();
    let key = '';
    const g: Pick<FieldG, 'cam' | 'begin' | 'cache' | 'tri' | 'sprite' | 'end' | 'viewport'> = {
      cam: camera,
      begin(c) {
        this.cam = c;
        key = c.atmosphere?.terrainKey ?? '';
        if (locked) assert.equal(c.atmosphere?.weather?.lightning, 0);
      },
      cache(k, _draw, _rev, kind) {
        if (k.startsWith('ops-cell') && kind !== 'light') tiles.set(k, kind ?? 'both');
      },
      viewport() {
        return [width, height];
      },
      tri() {},
      sprite() {},
      end() {},
    };
    draw(g as FieldG, { ...camera, x: 1, y: 210, z: 1, pitch, yaw }, 35, 0.34, -1, locked);
    return { tiles, key };
  }
  const a = coverage(390, 844, -1.565, 0, true);
  const b = coverage(1710, 650, -1.565, Math.PI, false);
  const c = coverage(800, 450, -1.565, Math.PI, false);
  assert.ok(a.key.length > 0);
  assert.equal(a.key, b.key);
  for (const k of ['ops-cell65', 'ops-cell66', 'ops-cell77', 'ops-cell78']) {
    assert.equal(a.tiles.get(k), 'both');
    assert.equal(b.tiles.get(k), 'both');
  }
  for (const k of c.tiles.keys()) assert.ok(b.tiles.has(k), k);
});

test('Panther views hold their silhouette at a sector boundary and advance across the wrap', () => {
  const angle = Math.PI / 12;
  assert.equal(pantherHeading(0.49 * angle), 0);
  assert.equal(pantherHeading(0.53 * angle, 0), 0);
  assert.equal(pantherHeading(0.57 * angle, 0), 1);
  assert.equal(pantherHeading(0.47 * angle, 1), 1);
  assert.equal(pantherHeading(-0.49 * angle, 23), 23);
  assert.equal(pantherHeading(23.58 * angle, 23), 0);
  assert.equal(pantherHeading(-0.57 * angle, 0), 23);
});
