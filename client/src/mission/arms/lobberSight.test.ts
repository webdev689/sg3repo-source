import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { ART } from '../../platform/art.ts';
import { finishDrumCounter } from './lobber.ts';
import { carrySight, coversRung, finishCarrySight } from './lobberSight.ts';
import { Board, MADE, MINT, RED, tableOf, type OrdnanceArt, type Port } from './ordnanceArt.ts';
import type { Stand } from './ordnanceHeld.ts';

const ready: Port = { mouth: [107.5, 68], deep: 0.889, rim: 5.22, roll: 0, glass: [128.3, 75.5], hub: [119.9, 96.8] };
const frame: Stand = {
  port: ready,
  cels: {},
  view: 'ready',
  aimed: false,
  reload: undefined,
  dx: 0,
  dy: 0,
  since: 1,
  time: 0,
  fresh: false,
};
const art = { ramp: [Array.from({ length: 16 }, (_, i) => [i, i, i])] } as unknown as OrdnanceArt;

test('the two hooks are open at rest, the range digits and the raised ladder keep their own ink', () => {
  const p = carrySight(ready)!;
  assert.ok(Math.abs(p.hx - 117.6) < 0.1 && Math.abs(p.hy - 69.3) < 0.1);
  assert.ok(coversRung(p, 117, 60));
  assert.ok(!coversRung(p, 108, 61));
  assert.equal(carrySight({ ...ready, ladder: [81, 110] }), undefined);
  const rgba = new Uint8ClampedArray(384 * 216 * 4);
  const texels = new Uint32Array(rgba.buffer);
  for (let y = 147; y < 159; y++) texels.fill(0xff1f1b0d, 384 * y + 248, 384 * y + 266);
  const mark = 0xffe2f58a;
  for (let y = 148; y < 158; y++) texels.fill(mark, 384 * y + 250, 384 * y + 264);
  finishCarrySight(rgba, 384, 0, frame, art);
  for (let y = 148; y < 158; y++) assert.ok(texels.slice(384 * y + 250, 384 * y + 264).every((v) => v === mark));
  for (let y = 115; y < 135; y++) {
    assert.equal(texels[y * 384 + 235], 0);
    assert.ok(texels[y * 384 + 224] && texels[y * 384 + 246]);
  }
  const blank = new Uint8ClampedArray(rgba.length);
  finishCarrySight(blank, 384, 0, { ...frame, view: 'load39', reload: 2.7 }, art);
  for (let i = 3; i < blank.length; i += 4) assert.equal(blank[i], rgba[i]);
});

test('the rotating drum counter keeps its strokes, tracks the spare and stays on the visible lens', () => {
  const board = new Board(20, 20);
  board.material.fill(MADE.gauge << 4);
  for (const roll of [0, -0.589, -0.59, -0.571, -0.537, -0.518, -0.467, -0.499, -0.463]) {
    const at = { ...frame, port: { ...ready, hub: [9, 10] as const, turned: roll }, dx: 1, dy: 1 };
    for (const fresh of [false, true]) {
      const ink = fresh ? MINT : RED;
      const draw = () => {
        const rgba = new Uint8ClampedArray(48 * 40 * 4);
        finishDrumCounter(rgba, 48, 2, { ...at, fresh }, board, 0);
        return rgba;
      };
      const data = draw();
      const cells = new Set<number>();
      for (let i = 0; i < data.length; i += 4)
        if (data[i]) {
          assert.deepEqual(Array.from(data.slice(i, i + 3)), ink);
          const pos = i / 4,
            x = (pos % 48) - 4,
            y = Math.floor(pos / 48);
          assert.ok(x >= 13 && x <= 25 && y >= 16 && y <= 28);
          cells.add(pos);
        }
      assert.ok(cells.size >= 40 && cells.size <= 58);
      const run = [cells.values().next().value!];
      cells.delete(run[0]!);
      for (const i of run) for (const d of [-49, -48, -47, -1, 1, 47, 48, 49]) if (cells.delete(i + d)) run.push(i + d);
      assert.equal(cells.size, 0);
      board.material.fill(MADE.steel << 4);
      assert.ok(!draw().some(Boolean));
      board.material.fill(MADE.gauge << 4);
    }
  }
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('the aperture clears the baked ladder in every Lobber exposure and both hand sheets', () => {
    const raw = Uint8Array.from(inflateSync(readFileSync(resolve(stage, ART['mission/ordnance/arms'][0]))));
    const { table, from } = tableOf(raw.buffer),
      [w, h] = table.page;
    const gun = table.guns.Lobber;
    for (const cels of Object.values(gun.cels)) {
      for (const [view, port] of Object.entries(gun.ports)) {
        if (view === 'aim') continue;
        const p = carrySight(port)!;
        const [x0, y0, width, height, left, top] = cels[view]!;
        for (let j = 0; j < height; j++)
          for (let i = 0; i < width; i++) {
            const x = left + i,
              y = top + j;
            const a = x + 0.5 - p.hx,
              b = y + 0.5 - p.hy;
            const forward = a * p.sn + b * p.cs;
            if (Math.abs(a * p.cs - b * p.sn) > 2 || forward >= -2.5 || forward < -10) continue;
            const at = from + (y0 + j) * w + x0 + i;
            if (raw[at + 2 * w * h] === 255) continue;
            assert.ok(raw[at]! >> 4 < 2 && coversRung(p, x, y), view + ' blocked at ' + x + ',' + y);
          }
      }
    }
  });
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
