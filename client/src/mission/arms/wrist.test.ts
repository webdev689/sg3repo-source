import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { HandTable } from './hands.ts';

const table = JSON.parse(
  readFileSync(new URL('../../../../tools/stargrim/hand_cels.json', import.meta.url), 'utf8'),
) as HandTable;
const sheet = { name: 'the hands' };
/** A pen that keeps each picture it is given, and where. */
function pen() {
  const drawn: { of: unknown; at: number[] }[] = [];
  const nothing = () => ({ addColorStop() {} });
  const own: Record<string, unknown> = {
    canvas: { width: 176, height: 112 },
    globalAlpha: 1,
    drawImage: (of: unknown, ...at: number[]) => drawn.push({ of, at }),
  };
  const ctx = new Proxy(own, { get: (_, key: string): unknown => own[key] ?? nothing });
  return { ctx: ctx as unknown as OffscreenCanvasRenderingContext2D, drawn };
}
const lights = pen();
Object.assign(globalThis, { wristTest: { live: { tone: 2, hands: { table, made: 'skin', sheet } }, lights } });
registerHooks({
  resolve(specifier, context, next) {
    if (specifier !== './sheets.ts') return next(specifier, context);
    const code =
      'const t=globalThis.wristTest;export const live=t.live,getTone=()=>2,prepare=async()=>{},page=()=>t.lights.ctx';
    return { url: 'data:text/javascript,' + encodeURIComponent(code), shortCircuit: true };
  },
});
const { wristView } = await import('./wrist.ts');

/** What is drawn so far up, so long after the arm set out: the hands' pieces, and whether the glass is lit. */
function view(progress: number, time: number, { tap = -1, closing = false, steady = false, armOnly = false } = {}) {
  const { ctx, drawn } = pen();
  wristView(ctx, 2, 0, progress, time, tap, closing, steady, armOnly);
  const pieces = drawn.filter(({ of }) => of === sheet).map(({ at }) => at);
  return { pieces, lit: drawn.some(({ of }) => of !== sheet) };
}
const [, ...finger] = table.tap.skin[0]!;

test('the watch lights once the arm is up, and a finger taps it awake, then again at each touch of the map', () => {
  assert.equal(view(0.1, 0.05).pieces.length, 0, 'the arm is still under the screen');
  assert.equal(view(0.3, 0.15).lit, false);
  const alone = view(1, 0.2);
  assert.ok(alone.lit);
  assert.equal(view(1, 0.28).pieces.length, alone.pieces.length + finger.length);
  assert.equal(view(1, 2).pieces.length, alone.pieces.length);
  assert.equal(view(1, 9, { tap: 0.05 }).pieces.length, alone.pieces.length + finger.length);
  for (const quiet of [{ closing: true }, { steady: true }, { armOnly: true }])
    assert.equal(view(1, 0.28, quiet).pieces.length, alone.pieces.length);
});
