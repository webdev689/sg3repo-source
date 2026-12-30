import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Camera, FieldG, Point } from '../render/g.ts';
import { FINISH } from '../render/geometry.ts';
import { paintField } from './ecology.ts';
import { FieldWear } from './fieldDamage.ts';
import { capture } from './meshForTests.ts';
import { provinces } from './provinces.ts';
import { generateRegion } from './regions.ts';
import { operationScene } from './scene.ts';
import { siteFrame } from './siteKit.ts';
import { planOf } from './townPlan.ts';

const op = generateRegion(provinces[1], 1041),
  town = op.landmarks.find(({ kind }) => kind === 'village')!,
  walls = 'ops-landmark' + op.landmarks.indexOf(town),
  wear = new FieldWear(op),
  draw = operationScene(op, paintField(op), wear);
const eye = (x: number, z: number): Camera => ({ x, y: op.height(x, z) + 1.7, z, yaw: 0, pitch: 0 });
const idle: Partial<FieldG> = { cam: eye(0, 0), begin() {}, tri() {}, sprite() {}, end() {}, cache() {} };

test('orders in a ruined town clear its leaning crystal spires and change its cached mesh at both distances', (t) => {
  // The same batch also paints the approach road. Supply only its missing canvas in Node.
  const original = globalThis.OffscreenCanvas;
  t.after(() => {
    globalThis.OffscreenCanvas = original;
  });
  globalThis.OffscreenCanvas = class {
    readonly getContext = () => ({
      createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: () => undefined,
    });
  } as unknown as typeof OffscreenCanvas;
  const ruin = op.landmarks.find(({ kind }) => kind === 'overrun')!,
    key = 'ops-landmark' + op.landmarks.indexOf(ruin),
    square = planOf(ruin).square!,
    { p } = siteFrame(ruin.x, ruin.y, ruin.z, ruin.angle, ruin.seed),
    [x, , z] = p(square.x, 0, square.z - 4),
    here = { x, z },
    paint = paintField(op);
  function inspect(reserved: boolean, away: number) {
    const points: Point[] = [];
    let revision = '';
    const g: Partial<FieldG> = {
      ...idle,
      box() {},
      rod() {},
      patch() {},
      quad(a, b, c, d, colour) {
        if (typeof colour === 'number' && colour >>> 24 === FINISH.crystal) points.push(a, b, c, d);
      },
      tri(a, b, c, colour) {
        if (typeof colour === 'number' && colour >>> 24 === FINISH.crystal) points.push(a, b, c);
      },
      cache(name, build, stamp) {
        if (name !== key) return;
        revision = stamp!;
        build();
      },
    };
    const draw = operationScene(op, paint, wear, reserved ? [here] : []);
    draw(g as FieldG, { ...eye(x, z + away), y: ruin.y + 36, pitch: -0.18 }, 35, 0);
    return { revision, points };
  }
  const inside = ([u, , v]: Point) => Math.hypot(x - u, z - v) <= 12;
  for (const away of [20, 370]) {
    const before = inspect(false, away),
      after = inspect(true, away);
    assert.ok(before.points.some(inside), 'the clearing goes through a real spire');
    assert.notEqual(before.revision, after.revision);
    assert.ok(after.points.length, 'the outlying spires survive');
    assert.ok(!after.points.some(inside));
    const known = new Set(before.points.map((p) => p.join()));
    assert.ok(after.points.every((p) => known.has(p.join())));
  }
});

/** Walks these places, and tells each batch of the town that was made over again on the way. */
function madeAgain(way: readonly Camera[]): string[] {
  const shown = new Map<string, string>(),
    again: string[] = [];
  const cache: FieldG['cache'] = (key, _draw, revision = '') => {
    if (!key.startsWith(walls) && !key.startsWith('ops-room')) return;
    if (shown.has(key) && shown.get(key) !== revision) again.push(key);
    shown.set(key, revision);
  };
  for (const cam of way) draw({ ...idle, cache } as FieldG, cam, 35, 0);
  return again;
}

test('a walk through a town makes its walls and its ground once, and a step aside and back makes nothing twice', () => {
  const across = Array.from({ length: 121 }, (_, i) => eye(town.x - 60 + i, town.z + 3)),
    again = madeAgain(across);
  assert.ok(!again.includes(walls), again.join());
  assert.ok(again.length > 0, 'rooms on the way are fitted out');
  for (let i = 0; i < 118; i += 2) {
    const [here, aside] = [across[i]!, across[i + 2]!],
      twice = madeAgain([here, aside, here, aside, here]);
    assert.equal(new Set(twice).size, twice.length, `${i} m on: ${twice.join()}`);
  }
});

test('a house on its way down shows its rooms to those beside it, and only its walls from over the street', () => {
  const lots = planOf(town).lots,
    i = lots.findIndex(({ kind }) => kind === 'cottage'),
    { x, z, spin } = lots[i]!,
    { p } = siteFrame(town.x, town.y, town.z, town.angle, town.seed);
  const triangles = (cam: Camera) => {
    const count = () => capture((mesh) => draw({ ...idle, ...mesh } as FieldG, cam, 35, 0)).length / 24;
    wear.down.clear();
    const before = count();
    wear.down.set(`village-lot-${i}`, { stage: 1, was: 0, at: 34.5, dx: 1, dz: 0 });
    return count() - before;
  };
  const before = (gap: number) => {
    const [u, , v] = p(x + Math.sin(spin) * gap, 0, z + Math.cos(spin) * gap);
    return eye(u, v);
  };
  const [near, far] = [triangles(before(8)), triangles(before(45))];
  assert.ok(far > 100 && near > 3 * far, `${near} triangles beside it, ${far} from over the street`);
});
