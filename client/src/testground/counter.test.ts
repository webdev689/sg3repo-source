import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIRST_PERSON, type Quad, readIndex } from '../forge/looks.ts';
import { COUNTER, counterMarks, counterOn, digitBars, onQuad } from './counter.ts';

const PHOTON = [0.4, 0.9, 1] as const;
/** A glass seen square on, 40 canvas pixels wide and 20 tall. */
const SQUARE: Quad = [100, 50, 140, 50, 140, 70, 100, 70];

test('each count lights its two digits’ bars, a leading zero kept, held to what two digits show', () => {
  assert.deepEqual(digitBars(12), ['0110000', '1101101']);
  assert.deepEqual(digitBars(5), ['1111110', '1011011']);
  assert.deepEqual(digitBars(0), ['1111110', '1111110']);
  assert.deepEqual(digitBars(87), ['1111111', '1110000']);
  assert.deepEqual(digitBars(140), digitBars(99));
  assert.deepEqual(digitBars(-3), digitBars(0));
});

test('a point is laid on the glass by its corners: top left, top right, bottom right, bottom left', () => {
  const leaning: Quad = [10, 20, 50, 24, 48, 40, 12, 36];
  assert.deepEqual(onQuad(leaning, 0, 0), [10, 20]);
  assert.deepEqual(onQuad(leaning, 1, 0), [50, 24]);
  assert.deepEqual(onQuad(leaning, 1, 1), [48, 40]);
  assert.deepEqual(onQuad(leaning, 0, 1), [12, 36]);
  assert.deepEqual(onQuad(leaning, 0.5, 0.5), [30, 30]);
});

test('the count’s lit bars are laid inside the glass, the tens left of the ones, in the photon given', () => {
  const marks = counterMarks(SQUARE, 12, PHOTON);
  assert.equal(marks.length, 2 + 5);
  for (const mark of marks) {
    assert.equal(mark.kind, 'bar');
    if (mark.kind !== 'bar') continue;
    assert.deepEqual(mark.colour, [...PHOTON, 1]);
    const digitWide = (40 * (1 - 2 * COUNTER.margin - COUNTER.gap)) / 2;
    assert.ok(Math.abs(mark.width - digitWide * COUNTER.thick) < 1e-9);
    for (const [x, y] of [mark.from, mark.to]) assert.ok(x > 100 && x < 140 && y > 50 && y < 70, `${x}, ${y}`);
  }
  const ends = (mark: (typeof marks)[number]) => (mark.kind === 'bar' ? [mark.from[0], mark.to[0]] : []);
  const ones = marks.slice(0, 2).flatMap(ends);
  const twos = marks.slice(2).flatMap(ends);
  assert.ok(Math.max(...ones) < Math.min(...twos), 'the tens digit, a one, stands left of the two');
  assert.equal(counterMarks(SQUARE, 88, PHOTON).length, 14);
});

test('a glass seen narrow keeps its bars thin for its narrow digits, so a two does not close into a loop', () => {
  // The rifle's glass at the hip, four canvas pixels a design pixel: long down the receiver, narrow across it.
  const hip: Quad = [1056, 517, 1141, 502, 1256, 578, 1154, 597];
  const across = (Math.hypot(85, -15) + Math.hypot(102, 19)) / 2;
  const digitWide = (across * (1 - 2 * COUNTER.margin - COUNTER.gap)) / 2;
  for (const mark of counterMarks(hip, 12, PHOTON)) {
    if (mark.kind !== 'bar') return assert.fail('bars');
    assert.ok(mark.width <= digitWide * COUNTER.thick + 1e-9, `${mark.width} of a digit ${digitWide} wide`);
  }
});

test('a glass seen turned carries its digits with it', () => {
  const flipped: Quad = [140, 70, 100, 70, 100, 50, 140, 50];
  const plain = counterMarks(SQUARE, 47, PHOTON);
  const turned = counterMarks(flipped, 47, PHOTON);
  plain.forEach((mark, index) => {
    const other = turned[index];
    if (mark.kind !== 'bar' || other?.kind !== 'bar') return assert.fail('bars');
    assert.ok(
      Math.abs(240 - other.from[0] - mark.from[0]) < 1e-9 && Math.abs(120 - other.from[1] - mark.from[1]) < 1e-9,
    );
  });
});

test('the counter shows where a frame marks its glass, and nothing where it is hidden or the index has none', () => {
  // A fragment of the first-person index in the shape the forge writes: a glass a frame in design pixels, or null.
  const index = readIndex({
    moves: {
      rifle_shot: {
        cell: [251, 127],
        frames: 2,
        root: [-165, -73],
        counter: [[150, 160, 160, 160, 160, 165, 150, 165], null],
      },
      rifle_ready: { cell: [239, 113], frames: 1, root: [-177, -87] },
    },
    layers: { rifle: ['rifle_shot', 'rifle_ready'] },
  });
  const moves = index.bodies[FIRST_PERSON]?.moves;
  const [shot, ready] = [moves?.rifle_shot, moves?.rifle_ready];
  if (!shot || !ready) return assert.fail('the fragment reads');
  // Four canvas pixels a design pixel, the picture lifted two.
  const onCanvas = (point: readonly number[]) => [(point[0] ?? 0) * 4, ((point[1] ?? 0) - 2) * 4] as const;
  const shown = counterOn(shot, 0, onCanvas, 12, PHOTON);
  assert.deepEqual(shown, counterMarks([600, 632, 640, 632, 640, 652, 600, 652], 12, PHOTON));
  assert.deepEqual(counterOn(shot, 1, onCanvas, 12, PHOTON), []);
  assert.deepEqual(counterOn(ready, 0, onCanvas, 12, PHOTON), []);
});
