import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  finishes,
  interiorCode,
  interiorOf,
  interiors,
  splitInterior,
  validInterior,
} from '../../platform/interiors.ts';
import { coated, cut, guttered, steels } from './interior.ts';

/** A plate of bare steel 128 pixels to a side, with one amber lamp on it at the first pixel. */
const plate = () => {
  const bare = new Uint8ClampedArray(128 * 128 * 4);
  for (let at = 0; at < bare.length; at += 4) bare.set([84, 92, 96, 255], at);
  bare.set([250, 160, 40, 255], 0);
  return bare;
};
const mean = (tile: Uint8ClampedArray, ink: number) =>
  tile.reduce((sum, value, at) => (at % 4 === ink ? sum + value : sum), 0) / (tile.length / 4);

test('each of the 32 interiors has one code, and one there is no such thing as is the command room’s', () => {
  const codes = interiors.flatMap((_steel, color) =>
    finishes.map((finish, place) => {
      const code = interiorCode(color, place);
      assert.ok(validInterior(code));
      assert.deepEqual(splitInterior(code), { color, finish: place });
      assert.equal(interiorOf(code).finish, finish);
      return code;
    }),
  );
  assert.equal(new Set(codes).size, 32);
  for (const wrong of [-1, 0.5, 32, NaN, undefined]) assert.deepEqual(splitInterior(wrong), { color: 0, finish: 0 });
});

test('the first interior is the bare steel, and a finish alone keeps its color', () => {
  const bare = plate();
  assert.equal(coated(bare, 128, 'wall', 0), bare);
  assert.equal(coated(bare, 128, 'wall'), bare);
  for (const finish of [1, 2, 3]) {
    const pressed = coated(bare, 128, 'wall', interiorCode(0, finish));
    const [red, blue] = [mean(pressed, 0), mean(pressed, 2)];
    assert.ok(Math.abs(red / blue - 84 / 96) < 0.02, 'as blue as it was');
    assert.ok(new Set(pressed.filter((_value, at) => at % 4 === 1)).size > 6, 'with a relief');
  }
});

test('a color takes the panels more than the deck and the frames, and leaves the lamps', () => {
  const red = interiorCode(6, 0);
  const share = (key: string) => {
    const tile = coated(plate(), 128, key, red);
    return mean(tile, 0) / mean(tile, 2);
  };
  assert.ok(share('wall') > share('floor') && share('floor') > share('plate') && share('plate') > 1);
  assert.deepEqual([...coated(plate(), 128, 'wall', red).subarray(0, 4)], [250, 160, 40, 255]);
});

test('every finish meets itself at a tile’s edges', () => {
  for (const key of Object.keys(steels))
    for (const finish of finishes.keys()) {
      const tile = coated(plate().fill(100), 128, key, interiorCode(2, finish));
      const at = (x: number, y: number) => tile[((y & 127) * 128 + (x & 127)) * 4 + 1]!;
      const step = (from: number, to: number, y: number) => Math.abs(at(from, y) - at(to, y));
      const [inside, over] = [[] as number[], [] as number[]];
      for (let y = 0; y < 128; y++) {
        over.push(step(127, 128, y));
        for (let x = 0; x < 127; x++) inside.push(step(x, x + 1, y));
      }
      assert.ok(Math.max(...over) <= Math.max(...inside), `${key}, ${finishes[finish]!.id}`);
    }
});

test('a tile is cut from its sheet and its edge repeated round it', () => {
  (globalThis as { ImageData?: unknown }).ImageData ??= class {
    readonly data: Uint8ClampedArray;
    readonly width: number;
    readonly height: number;
    constructor(width: number, height: number) {
      [this.width, this.height, this.data] = [width, height, new Uint8ClampedArray(width * height * 4)];
    }
  };
  const sheet = Uint8ClampedArray.from({ length: 4 * 3 * 4 }, (_none, at) => Math.floor(at / 4));
  const tile = cut(sheet, 4, { x: 1, y: 1, w: 2, h: 2 });
  assert.deepEqual(
    [0, 4, 8, 12].map((at) => tile[at]),
    [5, 6, 9, 10],
  );
  const { data, width, height } = guttered(tile, 2, 2, 1);
  assert.deepEqual([width, height], [4, 4]);
  assert.deepEqual(
    Array.from({ length: 16 }, (_none, at) => data[at * 4]),
    [5, 5, 6, 6, 5, 5, 6, 6, 9, 9, 10, 10, 9, 9, 10, 10],
  );
});
