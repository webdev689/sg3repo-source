import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Picture } from '../render/g.ts';
import { supplyRack } from './supplyRack.ts';

const sheet = {} as Picture;
/** The crates of a rack are drawn after its hatch and frame, each as many vertices as another. */
const size = (left: number, all: number) => supplyRack(sheet, left, all).vertices.length;

test('a crate goes from the rack with each supply taken, the highest first', () => {
  const crate = size(1, 8) - size(0, 8);
  for (let left = 2; left <= 8; left++) assert.equal(size(left, 8) - size(left - 1, 8), crate);
  const top = (left: number) => {
    const { vertices } = supplyRack(sheet, left, 12);
    const crates = vertices.subarray(size(0, 12));
    return Math.max(...crates.filter((_value, i) => i % 8 === 1));
  };
  assert.ok(top(12) > top(8) && top(8) > top(4));
  assert.equal(supplyRack(sheet, 3, 8), supplyRack(sheet, 3, 8), 'made once');
});

test('it stands on the tail, inside the hull and over its deck, and every face has its paint', () => {
  const { vertices } = supplyRack(sheet, 12, 12);
  for (let i = 0; i < vertices.length; i += 8) {
    const [x, y, z, , , , u, v] = vertices.subarray(i, i + 8);
    assert.ok(Math.abs(x!) < 0.8 && y! > 1.44 && y! < 2.5 && z! < 2.42, `${x} ${y} ${z}`);
    assert.ok(u! > 0 && u! < 1 && v! > 0 && v! < 1);
  }
});
