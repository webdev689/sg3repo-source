import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lightCel } from './ignition.ts';
import { drawDrum } from './lobber.ts';
import { Board, type OrdnanceArt } from './ordnanceArt.ts';
import { chambers, pressure, rotaryFlash } from './ordnanceDetails.ts';

test('the drum counts down, and a missing tank or drum never reads full', () => {
  const board = new Board();
  const lit = (red: number) => board.out.filter((v, i) => i % 4 === 0 && v === red).length;
  for (let n = 6; n >= 0; n--) {
    chambers(board, 96, 90, n);
    assert.equal(lit(255), n);
  }
  chambers(board, 96, 90, undefined);
  assert.equal(lit(60), 0);
  pressure(board, 120, 70, 1, true);
  assert.equal(lit(255), 5);
  pressure(board, 120, 70, 0.15, true);
  assert.equal(lit(240), 1);
  pressure(board, 120, 70, 1, false);
  assert.equal(lit(240) + lit(255), 0);
});

test('barrel light leaves the far end of the weapon and the holes in it alone', () => {
  const a = new Uint8ClampedArray(192 * 4);
  a.set([88, 80, 88, 255]);
  a.set([88, 80, 88, 255], 160 * 4);
  lightCel(a, 'Gatling', 2, [0, 0]);
  assert.ok(a[0]! > 88);
  assert.equal(a[160 * 4], 88);
  assert.deepEqual([...a.slice(4, 8)], [0, 0, 0, 0]);
});

test('the rotary flash has two exposures and then goes dark', () => {
  const size = (grade: number) => {
    let area = 0;
    const pen = { fillRect: (_x: number, _y: number, w: number, h: number) => (area += w * h) };
    rotaryFlash(pen as unknown as OffscreenCanvasRenderingContext2D, 107, 64, 4, grade);
    return area;
  };
  assert.ok(size(2) > size(1) && size(1) > 0);
  assert.equal(size(0), 0);
});

test('the ladder kicks under the impact bead, which needs a round and a valid range', () => {
  const moves = { Idle: [[0, 0, -1]], ADS: [[0, 0, -1]] };
  const art = {
    moves,
    lobber: moves,
    ports: { lobSight: { mouth: [96, 85], rim: 8, ladder: [85, 107] } },
    ramp: Array.from({ length: 10 }, () => Array.from({ length: 8 }, () => [60, 60, 60])),
  } as unknown as OrdnanceArt;
  const bead = (rounds: number, far: number, since: number) => {
    const board = new Board();
    board.lay = () => {};
    const sight = { far, rungs: [{ far: 10, y: 54 }], mark: 54, armed: true };
    const pose = { clip: 'ADS', frame: 0, aim: 1, steady: false, phase: 0, heat: 0 };
    drawDrum(board, art, { ...pose, rounds, since, sight });
    const i = (54 * 192 + 96) * 4;
    return [...board.out.slice(i, i + 4)];
  };
  assert.deepEqual(bead(4, 10, 1), [255, 255, 255, 255]);
  assert.deepEqual(bead(4, 10, 0.04), [255, 255, 255, 255]);
  assert.deepEqual(bead(0, 10, 1), [0, 0, 0, 0]);
  assert.deepEqual(bead(4, Infinity, 1), [0, 0, 0, 0]);
});
