// The long walk's set pieces: what moves holds still when the player asks for it, and the squad's marks point the way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { G, Picture, Point } from '../render/g.ts';
import { runs } from '../passages.ts';
import { creases } from './ductMount.ts';
import { ossuary } from './walkOssuary.ts';
import { pumps } from './walkPumps.ts';
import { quarantine } from './walkQuarantine.ts';
import { triage } from './walkTriage.ts';
import { searchMark } from './walkMarks.ts';
import { squadArrow } from './walkStamps.ts';
import { walkLife, walkPieces } from './walk.ts';

globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({ fillRect() {}, fillText() {} });
} as unknown as typeof OffscreenCanvas;

const pieces = [triage, pumps, quarantine, ossuary];

/** Everything drawn, each call as its own line. */
function sketch() {
  const calls: string[] = [];
  const note =
    (kind: string) =>
    (...args: unknown[]) =>
      void calls.push(kind + JSON.stringify(args));
  const cam = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0 };
  const g = Object.fromEntries(
    ['quad', 'tri', 'rod', 'box', 'tile', 'glow', 'light', 'sprite'].map((k) => [k, note(k)]),
  );
  return { g: { ...g, cam } as unknown as G, calls };
}

test('every set piece stands inside its own passage and is drawn once, however the passage is cut', () => {
  for (const [id, run] of runs.entries()) {
    const { g, calls } = sketch();
    for (const { z } of pieces[id]!) assert.ok(z <= run[0]!.z && z > run.at(-1)!.z, `${id} ${z}`);
    for (const piece of pieces[id]!) piece.draw(g);
    const alone = calls.splice(0).sort();
    for (let j = 1; j < run.length; j++) walkPieces(g, id, run[j - 1]!.z, run[j]!.z);
    assert.ok(alone.length > 100);
    assert.deepEqual(calls.sort(), alone);
  }
});

test('reduced motion holds every moving piece still, and all four passages move without it', () => {
  for (const [id, run] of runs.entries()) {
    const seen = (t: number, steady: boolean) => {
      const { g, calls } = sketch();
      for (let z = run[0]!.z; z > run.at(-1)!.z; z -= 6) {
        g.cam.z = z;
        walkLife(g, id, t, z, steady);
      }
      return calls;
    };
    const rest = seen(0, true);
    assert.ok(rest.length > 0);
    for (const t of [0.4, 3.9, 61.2]) assert.deepEqual(seen(t, true), rest, `${id} at ${t}`);
    assert.notDeepEqual(seen(3.9, false), seen(4.6, false), `${id}`);
  }
});

test('no lamp on the walk flashes more than three times in a second', () => {
  for (const [id, run] of runs.entries())
    for (let z = run[0]!.z; z > run.at(-1)!.z; z -= 6) {
      // The brightness of all the glows there, each 60th of a second for eight seconds.
      const levels = Array.from({ length: 480 }, (_, i) => {
        let sum = 0;
        const { g } = sketch();
        g.cam.z = z;
        g.glow = (_x, _y, _z, size, _c, a = 1) => void (sum += size * a);
        g.light = () => undefined;
        walkLife(g, id, i / 60, z, false);
        return sum;
      });
      const top = Math.max(...levels);
      for (let from = 0; from + 60 <= levels.length; from += 10) {
        let flashes = 0,
          low = levels[from]!,
          lit = false;
        for (const level of levels.slice(from, from + 60)) {
          if (!lit && level - low > top * 0.2) {
            lit = true;
            flashes++;
          }
          if (lit && level < low + top * 0.1) lit = false;
          low = Math.min(low, level);
        }
        assert.ok(flashes <= 3, `${id} at ${z}: ${flashes}`);
      }
    }
});

test('each arrow the squad sprayed points on toward the vault, on either wall', () => {
  for (const [at, side] of [
    [416, 1],
    [263.2, -1],
    [84.2, -1],
  ] as const) {
    const arrows: Point[][] = [];
    const { g } = sketch();
    g.tile = (img: Picture, ...p: unknown[]) => {
      if (img === squadArrow()) arrows.push(p.slice(0, 4) as Point[]);
    };
    searchMark(g, at, side, 0);
    // The picture's head is at its right edge: the second corner lies further along the walk than the first.
    assert.equal(arrows.length, 1);
    assert.ok(arrows[0]![1]![2] < arrows[0]![0]![2], `${at}`);
    assert.deepEqual(creases(arrows[0]![0]![2], arrows[0]![1]![2]), [], 'on one flat stretch');
  }
});
