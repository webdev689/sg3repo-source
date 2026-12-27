import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { callClock } from '../ordnance/clock.ts';
import { edges, screenOf } from '../scene/screen.ts';
import { fragClock } from '../../platform/itemFacts.ts';
import { brace } from './brace.ts';
import { handsOf, type Hands, type HandTable, type Throw } from './hands.ts';
import { drawThrow, throwLean } from './throws.ts';

const table = JSON.parse(
  readFileSync(new URL('../../../../tools/stargrim/hand_cels.json', import.meta.url), 'utf8'),
) as HandTable;
const sheet = { width: 2, height: 1 } as ImageBitmap;
const hands: Hands = { table, made: 'skin', sheet };
const letsGo = { frag: fragClock.release, beacon: callClock.release } as const;

/** A pen that keeps where each piece is taken from and put. */
function pen() {
  const pieces: number[][] = [];
  const ctx = { drawImage: (_: unknown, ...at: number[]) => pieces.push(at) };
  return [ctx as unknown as OffscreenCanvasRenderingContext2D, pieces] as const;
}

/** What a screen of a shape is drawn, `age` seconds into a throw: how far down the crosshair of the hands' picture is,
 *  and each piece's place on the sheet. */
function drawn(width: number, height: number, thrown: Throw, age: number) {
  const e = edges(screenOf({ width, height, ratio: 1 }));
  const [ctx, pieces] = pen();
  drawThrow(ctx, e, hands, thrown, age);
  const cel = table[thrown].skin.findLast(([from]) => from <= age * 1000 + 1e-6);
  const level = pieces.length ? pieces[0]![5]! - 4 * (cel![1] as readonly number[])[1]! : NaN;
  return { level, pieces, e };
}

test('the hand is seen open from the very moment the rules let go', () => {
  for (const thrown of ['frag', 'beacon'] as const) {
    const open = table[thrown].skin.find(([from]) => from === Math.round(letsGo[thrown] * 1000))!;
    const corners = open.slice(1).map((piece) => (piece as readonly number[]).slice(4));
    const seen = (age: number) => drawn(1600, 900, thrown, age).pieces.map((at) => at.slice(0, 2));
    assert.deepEqual(seen(letsGo[thrown]), corners);
    assert.notDeepEqual(seen(letsGo[thrown] - 0.001), corners);
  }
});

test('the view is wound up one way and thrown the other, and is level while the beacon is aimed', () => {
  for (const [thrown, side] of [
    ['frag', 1],
    ['beacon', -1],
  ] as const) {
    const roll = (age: number) => Math.sign(throwLean(hands, thrown, age)?.[0] ?? 0);
    assert.deepEqual([0, 0.24, letsGo[thrown] - 0.1, letsGo[thrown], 1.1].map(roll), [0, 0, side, -side, 0]);
  }
});

test('nothing is drawn before the hands come up, nor once they have gone', () => {
  for (const thrown of ['frag', 'beacon'] as const) {
    assert.equal(drawn(1600, 900, thrown, 0).pieces.length, 0);
    assert.equal(drawn(1600, 900, thrown, 1.1).pieces.length, 0);
  }
});

test('on a tall screen the hands come up from its foot, and let go level with the eye', () => {
  for (const thrown of ['frag', 'beacon'] as const) {
    const at = (age: number) => drawn(900, 900, thrown, age);
    const { e } = at(0.3);
    assert.ok(e.h > 432, 'the screen is taller than the picture');
    assert.equal(at(0.3).level, e.h - 216);
    for (const since of [-0.05, 0, 0.05]) assert.equal(at(letsGo[thrown] + since).level, 216 + e.y);
    assert.equal(at(letsGo[thrown] + 0.27).level, e.h - 216);
    assert.equal(drawn(1600, 900, thrown, letsGo[thrown]).level, 216);
  }
});

test("a skin tone changes the skin's own colours and nothing the hand holds", async () => {
  const rgba = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(255);
  const [skin, band] = [table.tones[2]!.split(' ')[5]!, 'f5b34a'];
  let painted: number[] = [];
  Object.assign(globalThis, {
    OffscreenCanvas: class {
      getContext = () => ({
        drawImage() {},
        getImageData: () => ({ data: new Uint8ClampedArray([...rgba(skin), ...rgba(band)]) }),
      });
    },
    createImageBitmap: (image: { data: Uint8ClampedArray }) => {
      painted = [...image.data];
      return Promise.resolve(sheet);
    },
  });
  await handsOf(table, sheet, 4);
  assert.deepEqual(painted, [...rgba(table.tones[4]!.split(' ')[5]!), ...rgba(band)]);
  assert.deepEqual(await handsOf(table, sheet, 6), { table, made: 'steel', sheet });
});

const climbs = ['climb', 'mantle'] as const;

/** Where `made` hands are put at a tick of a climb whose edge is at `x`, `y`, piece by piece, and the foot of the
 *  screen, of the shape given. */
function braced(
  made: Hands['made'],
  kind: (typeof climbs)[number],
  tick: number,
  [x, y]: readonly [number, number],
  [width, height]: readonly [number, number] = [1600, 900],
) {
  const [ctx, pieces] = pen();
  const e = edges(screenOf({ width, height, ratio: 1 }));
  brace(ctx, { kind, tick } as Parameters<typeof brace>[1], { x, y, depth: 0.6, k: 700 }, { ...hands, made }, e);
  return { foot: e.h, pieces: pieces.map((piece) => piece.slice(4)) };
}

test('each picture of a climb is held by the edge it was drawn on, from the tick it starts', () => {
  for (const kind of climbs)
    for (const made of ['skin', 'steel'] as const)
      for (const [i, [from, ...cel]] of table[kind][made].entries())
        for (const tick of [from, (table[kind][made][i + 1]?.[0] ?? from + 1) - 1]) {
          const sill = table[kind].sill[i]!;
          assert.deepEqual(
            braced(made, kind, tick, [400, 240]).pieces,
            cel.map(([x, y, w, h]) => [400 + 4 * x, 240 + 4 * (y - sill), 4 * w, 4 * h]),
            `${made} ${kind} at ${tick}`,
          );
        }
});

test('no climb shows where its arms end, whatever the shape of the screen and wherever the eye looks', () => {
  for (const shape of [
    [568, 320],
    [1920, 1080],
    [1024, 768],
    [900, 900],
    [2560, 1080],
    [3440, 1440],
  ] as const)
    for (const kind of climbs)
      for (const made of ['skin', 'steel'] as const)
        for (const [from] of table[kind][made])
          for (const y of [-900, 0, 100, 200, 300, 900]) {
            const { foot, pieces } = braced(made, kind, from, [384, y], shape);
            const short = foot - Math.min(...pieces.map(([, top, , tall]) => top! + tall!));
            const on = shape.join(' x ');
            assert.ok(short <= 0, `${made} ${kind} at ${from}, edge at ${y}: ${short} above the foot of ${on}`);
          }
});

test('the hands stay on the edge they hold as the eye moves, and are gone before the gun is back', () => {
  const at = (kind: 'climb' | 'mantle', tick: number, x: number, y: number, depth = 0.6) => {
    const [ctx, pieces] = pen();
    const e = edges(screenOf({ width: 1600, height: 900, ratio: 1 }));
    brace(ctx, { kind, tick } as Parameters<typeof brace>[1], { x, y, depth, k: 700 }, hands, e);
    return pieces.map((piece) => [piece[4]!, piece[5]!]);
  };
  for (const kind of climbs) {
    const held = at(kind, 9, 384, 300);
    assert.equal(held.length, 2);
    assert.deepEqual(
      at(kind, 9, 404, 280),
      held.map(([x, y]) => [x! + 20, y! - 20]),
    );
    // Far off the screen, the hands stop at its edge.
    assert.deepEqual(at(kind, 9, 9000, 9000), at(kind, 9, 700, 400));
    assert.equal(at(kind, 9, 384, 300, 0).length, 0);
    assert.equal(at(kind, kind === 'climb' ? 44 : 24, 384, 300).length, 0);
  }
});
