import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { edges, screenOf } from '../scene/screen.ts';
import type { HandTable } from './hands.ts';

const table = JSON.parse(
  readFileSync(new URL('../../../../tools/stargrim/hand_cels.json', import.meta.url), 'utf8'),
) as HandTable;
const sheet = { name: 'the hands' };
/** A pen that keeps each picture and each texel it is given, and where. */
function pen() {
  const drawn: { of: unknown; at: number[] }[] = [],
    texels: { colour: unknown; at: number[] }[] = [];
  const nothing = () => ({ addColorStop() {} });
  const own: Record<string, unknown> = {
    canvas: { width: 176, height: 112 },
    globalAlpha: 1,
    drawImage: (of: unknown, ...at: number[]) => drawn.push({ of, at }),
    fillRect: (...at: number[]) => texels.push({ colour: own.fillStyle, at }),
    translate: (...at: number[]) => (own.moved = at),
  };
  const ctx = new Proxy(own, { get: (_, key: string): unknown => own[key] ?? nothing });
  return { ctx: ctx as unknown as OffscreenCanvasRenderingContext2D, own, drawn, texels };
}
const lights = pen();
const hands = { table, made: 'skin' as 'skin' | 'steel', sheet };
Object.assign(globalThis, { wristTest: { live: { tone: 2, hands }, lights } });
registerHooks({
  resolve(specifier, context, next) {
    if (specifier !== './sheets.ts' || !context.parentURL?.endsWith('/arms/wrist.ts')) return next(specifier, context);
    const code =
      'const t=globalThis.wristTest;export const live=t.live,getTone=()=>2,prepare=async()=>{},page=()=>t.lights.ctx';
    return { url: 'data:text/javascript,' + encodeURIComponent(code), shortCircuit: true };
  },
});
const { wristView } = await import('./wrist.ts');
const { unitOrigin } = await import('../wrist.ts');

/** What is drawn so far up, so long after the arm set out: the hands' pieces, where the light goes, how faint it all
 *  is, and the needle's tip, from the middle of the glass. */
function view(
  progress: number,
  time: number,
  { tap = -1, closing = false, steady = false, armOnly = false, yaw = 0 } = {},
) {
  const { ctx, own, drawn } = pen();
  lights.texels.length = 0;
  wristView(ctx, 2, yaw, progress, time, tap, closing, steady, armOnly);
  const pieces = drawn.filter(({ of }) => of === sheet).map(({ at }) => at);
  const light = drawn.find(({ of }) => of !== sheet)?.at;
  const tip = lights.texels.filter(({ colour }) => colour === '#ffb454').map(({ at }) => at);
  return { pieces, light, faint: own.globalAlpha, tip };
}
const [, ...finger] = table.tap.skin[0]!;

test('the watch lights once the arm is up, and a finger taps it awake, then again at each touch of the map', () => {
  assert.equal(view(0.1, 0.05).pieces.length, 0, 'the arm is still under the screen');
  assert.equal(view(0.3, 0.15).light, undefined);
  const alone = view(1, 0.2);
  assert.ok(alone.light);
  assert.equal(view(1, 0.28).pieces.length, alone.pieces.length + finger.length);
  assert.equal(view(1, 2).pieces.length, alone.pieces.length);
  assert.equal(view(1, 9, { tap: 0.05 }).pieces.length, alone.pieces.length + finger.length);
  for (const quiet of [{ closing: true }, { steady: true }, { armOnly: true }])
    assert.equal(view(1, 0.28, quiet).pieces.length, alone.pieces.length);
});

test('the glass stands under the light of the map, and its needle points the way the player faces', () => {
  const [x, y, turn] = table.arm.glass.at(-1)!;
  for (const made of ['skin', 'steel'] as const) {
    hands.made = made;
    // The arm on its way up, the arm up, and the finger on the glass: all of one picture, whose glass is at 384, 384.
    for (const [progress, time, ...acts] of [
      [0.3, 0.1, table.arm[made][0]!],
      [1, 0.28, table.arm[made][1]!, table.tap[made][0]!],
      [1, 0.36, table.arm[made][1]!, table.tap[made][1]!],
    ] as const)
      assert.deepEqual(
        view(progress, time).pieces,
        acts.flatMap(([, ...cel]) =>
          cel.map(([left, top, w, h, u, v]) => [
            ...[u, v, w, h, 384 + 3 * (left - x), 384 + 3 * (top - y)],
            ...[3 * w, 3 * h],
          ]),
        ),
        `${made} at ${progress}, ${time}`,
      );
  }
  hands.made = 'skin';
  for (const yaw of [0, 1, 2.5, -1.2]) {
    const { light, tip } = view(1, 2, { yaw, armOnly: true });
    const [across, down] = lights.own.moved as [number, number];
    assert.deepEqual([light![0]! + 3 * across, light![1]! + 3 * down], [384, 384], 'the light comes out of the glass');
    assert.ok(tip.length, 'the needle shows');
    const [i, j] = [0, 1].map((axis) => tip.reduce((sum, at) => sum + at[axis]!, 0)) as [number, number];
    const off = Math.atan2(i, -j) - yaw - turn;
    assert.ok(Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.2, `facing ${yaw}: ${off} off`);
  }
});

test('reduced motion fades the raised arm in where it stands', () => {
  const [part, whole] = [view(0.3, 0.1, { steady: true }), view(1, 2)];
  assert.deepEqual(part.pieces, whole.pieces);
  assert.deepEqual([part.faint, whole.faint], [0.3, 1]);
});

test('both arms come in from under the foot of the screen, whatever its shape', () => {
  for (const [width, height, bottom] of [
    [568, 320, 0],
    [1920, 1080, 0],
    [1024, 768, 20],
    [900, 900, 0],
    [900, 900, 20],
    [3440, 1440, 0],
  ] as const) {
    const e = edges(screenOf({ width, height, ratio: 1, safe: [0, 0, bottom, 0] }));
    const [, top] = unitOrigin(e);
    if (width > 1.3 * height) assert.equal(top, (e.t + e.b) / 2, `off the middle of ${width} x ${height}`);
    for (const made of ['skin', 'steel'] as const) {
      hands.made = made;
      for (const [progress, time] of [
        [0.3, 0.1],
        [1, 0.28],
        [1, 0.36],
      ] as const)
        for (const at of view(progress, time).pieces) {
          const foot = top + at[5]! + at[7]!;
          assert.ok(foot >= e.h, `${made} at ${progress}, ${time}: ends at ${foot} of ${e.h} on ${width} x ${height}`);
        }
    }
    hands.made = 'skin';
  }
});
