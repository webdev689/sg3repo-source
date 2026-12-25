import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pantherHeading } from './escorts.ts';
import { SKY_WORLDS } from '../../platform/skyCatalog.ts';
import type { Camera, FieldG, Point } from '../render/g.ts';
import { gridOf } from './land.ts';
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
        if (k.startsWith('ops-cell') && kind !== 'light' && kind !== 'unseen') tiles.set(k, kind ?? 'both');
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

test('a step aside and back rebuilds no ground twice, and a walk away and back brings its detail again', () => {
  const op = generateOperation(provinces[0], 7314);
  const draw = operationScene(op);
  const looks = new Map<string, string[]>();
  const g: Partial<FieldG> = {
    ...{ cam: camera, begin() {}, tri() {}, sprite() {}, end() {} },
    cache(key, _draw, revision = '') {
      const seen = looks.get(key) ?? [];
      looks.set(key, seen);
      if (key.startsWith('ops-cell') && seen.at(-1) !== revision) seen.push(revision);
    },
  };
  // From high up, looking down, where the whole of the region is asked for, a line of cells lies 542 m to the east.
  const at = (x: number) => draw(g as FieldG, { ...camera, x, y: 900, pitch: -1.5 }, 35, 0);
  const changed = () => [...looks.values()].map(({ length }) => length - 1).filter((times) => times > 0);
  const [line] = Array.from({ length: 200 }, (_, x) => x).filter((x) => {
    looks.clear();
    for (const step of [x, x + 3]) at(step);
    return changed().length > 0;
  });
  assert.ok(line !== undefined);
  looks.clear();
  for (let i = 0; i < 20; i++) at(line + 3 * (i % 2));
  assert.deepEqual(
    [...new Set(changed())].filter((times) => times > 1),
    [],
  );
  looks.clear();
  for (const x of [line - 40, line + 40, line - 40]) at(x);
  assert.ok(changed().every((times) => times <= 2) && changed().includes(2));
});

test('the ground behind the eye is made a square a frame, nearest first, until turning round makes nothing', () => {
  const op = generateOperation(provinces[0], 7314),
    draw = operationScene(op);
  const looks = new Map<string, string>();
  let made: { id: number; unseen: boolean }[] = [];
  const g: Partial<FieldG> = {
    ...{ cam: camera, begin() {}, tri() {}, sprite() {}, end() {} },
    cache(key, _draw, revision = '', usage) {
      if (!key.startsWith('ops-cell') || looks.get(key) === revision) return;
      looks.set(key, revision);
      made.push({ id: Number(key.slice(8)), unseen: usage === 'unseen' });
    },
  };
  const frame = (yaw: number) => {
    made = [];
    draw(g as FieldG, { ...camera, yaw }, 35, 0);
    return made;
  };
  assert.ok(frame(0).length > 10 && made.every(({ unseen }) => !unseen), 'what is in view is all there at once');
  const behind: number[] = [];
  while (frame(0).length) {
    assert.deepEqual([made.length, made[0]!.unseen], [1, true]);
    behind.push(made[0]!.id);
    assert.ok(behind.length <= 256);
  }
  assert.ok(behind.length > 10);
  const { count, extent } = gridOf(op),
    wide = (count - 1) / 32,
    middle = (n: number) => (n + 0.5) * 128 - extent,
    far = behind.map((id) => Math.hypot(middle(id % wide), middle(Math.floor(id / wide))));
  assert.deepEqual(
    far,
    far.toSorted((a, b) => a - b),
  );
  for (let turn = 1; turn < 40; turn++) assert.equal(frame((turn * Math.PI) / 20).length, 0);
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
