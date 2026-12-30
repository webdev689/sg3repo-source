import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withFieldSeed } from '../field/kit.ts';
import type { FieldG } from '../render/g.ts';
import { groundTile, paintField } from './ecology.ts';
import { dugCell, dugSquares, type DugCell } from './dugGround.ts';
import { FieldWear } from './fieldDamage.ts';
import { provinces } from './provinces.ts';
import { generateRegion } from './regions.ts';
import { operationScene } from './scene.ts';

const op = generateRegion(provinces[0], 7314);
const pit = (x: number, z: number, radius = 5) => ({ x, z, radius, depth: 1.4, lip: 0.3 });

const pen = { tri() {}, quad() {}, rod() {}, sprite() {}, contact() {}, cast() {}, tile() {}, patch() {}, box() {} };

test('a shell makes only the squares it digs again', () => {
  const wear = new FieldWear(op, []),
    draw = operationScene(op, undefined, wear);
  const kept = new Map<string, string>();
  let made: string[] = [];
  const g: Partial<FieldG> = {
    ...pen,
    cam: { x: 0, y: 48, z: 0, yaw: 0, pitch: -1.5 },
    ...{ begin() {}, end() {}, ground() {} },
    cache(key, build, revision = '') {
      if (!/^ops-(cell|dug)/.test(key) || kept.get(key) === revision) return;
      kept.set(key, revision);
      made.push(key);
      build();
    },
  };
  const dig = (...craters: ReturnType<typeof pit>[]) => {
    wear.take({ parts: [], craters }, 1);
    made = [];
    draw(g as FieldG, g.cam!, 35, 0);
    return made.filter((key) => key.startsWith('ops-dug')).sort();
  };
  assert.deepEqual(dig(), []);
  const [first, second] = [pit(16, 16), pit(80, 16)];
  assert.deepEqual(dig(first), ['ops-dug0/0']);
  assert.deepEqual(dig(first, second), ['ops-dug2/0'], 'the first crater is not made again');
  assert.deepEqual(dig(first, second), []);
  assert.deepEqual(dig(first, second, pit(18, 20)), ['ops-dug0/0'], 'one dug into another is');
});

test('a tile and the squares kept apart from it are the triangles of the whole tile', () => {
  const paint = paintField(op),
    cuts = [pit(16, 16), pit(33, 60, 8), { ...pit(80, 20, 1), tx: 40, tz: 90 }];
  const tile = (apart: boolean) => {
    const triangles: string[] = [],
      dug: DugCell[] = [];
    const g = { ...pen, ground: (...corners: unknown[]) => void triangles.push(JSON.stringify(corners)) } as unknown;
    const aside = apart ? (cell: DugCell) => void dug.push(cell) : undefined;
    withFieldSeed(1, () => groundTile(g as FieldG, op, paint, 256, 256, 32, false, cuts, true, aside));
    const squares = dugSquares(dug, '');
    for (const { within } of squares) for (const cell of within) dugCell(g as FieldG, op, cell);
    return { triangles: triangles.sort(), squares: squares.length };
  };
  const [whole, parted] = [tile(false), tile(true)];
  assert.ok(whole.triangles.length > 2000 + 200 * 20 && parted.squares > 3);
  assert.deepEqual(parted.triangles, whole.triangles);
});

test('a square of dug ground is another when its soil is, though its craters are the same', () => {
  const soil = (sun: number) => ({ light: [1, 1, 1] as [number, number, number], slope: 0, sun });
  const cell = (sun: number): DugCell => ({
    x: 4,
    z: 8,
    near: [pit(5, 9)],
    corners: [soil(1), soil(1), soil(sun), soil(1)],
  });
  const [a, b, c] = [1, 1, 0.5].map((sun) => dugSquares([cell(sun)], 'here')[0]!.revision);
  assert.equal(a, b);
  assert.notEqual(a, c);
});
