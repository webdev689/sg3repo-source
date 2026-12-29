import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { ART } from '../../platform/art.ts';
import { Board, MADE, tableOf, type OrdnanceArt, type Place } from './ordnanceArt.ts';
import { trimOrdnance } from './ordnanceFinish.ts';
import { changeLoad } from './ordnanceReload.ts';
import { OFF } from './ordnanceHeld.ts';
import { guns } from './guns.ts';

test('the fine edging is confined to connected metal runs, and the steel hand keeps its outline', () => {
  const board = new Board(16, 4);
  const src = new Uint32Array(16 * 4 * 4).fill(0xff503834);
  board.material.fill(10, 18, 23);
  board.material[20] = 10;
  board.protectedMask[20] = 1;
  board.material[25] = 12;
  board.material[29] = (MADE.skin << 4) | 10;
  const dst = src.slice();
  trimOrdnance(board, new Uint8ClampedArray(dst.buffer), 32, 0);
  assert.notEqual(dst[64 + 6], src[64 + 6]);
  assert.deepEqual(dst.slice(64 + 8, 64 + 10), src.slice(64 + 8, 64 + 10));
  assert.deepEqual(dst.slice(64 + 18, 64 + 20), src.slice(64 + 18, 64 + 20));
  assert.deepEqual(dst.slice(64 + 26, 64 + 28), src.slice(64 + 26, 64 + 28));
  board.tone = 6;
  trimOrdnance(board, new Uint8ClampedArray(dst.buffer), 32, 0);
  assert.notEqual(dst[64 + 26], src[64 + 26]);
});

test('a moving hand and its loose part share one registered crop, without the receiver behind it', () => {
  const width = 8;
  const pixels = new Uint8Array(width * 3);
  const ramp = [Array.from({ length: 16 }, (_, i) => [i, 0, 0])];
  pixels.set([1, 2, 3, 4, 5, 6, 7, 8]);
  const art = { pixels, ramp, hands: [], page: [width, 1] } as unknown as OrdnanceArt;
  const slot: Place = [0, 0, width, 1, 2, 0];
  const board = new Board(16, 1);
  board.lay(art, slot, 4, 0, () => {}, 6);
  assert.deepEqual([...board.out.filter((_, i) => i % 4 === 0)], [0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 0, 0, 0, 0, 0, 0]);
});

const reference = process.env.STARGRIM_REFERENCE;
if (reference)
  test('all heavy changes hold the receiver, keep hand and spare together, and seat on the correct tick', () => {
    const raw = inflateSync(readFileSync(resolve(reference, ART['mission/ordnance/arms'][0])));
    const { table, from } = tableOf(Uint8Array.from(raw).buffer);
    const [w, h] = table.page;
    for (const gun of ['Gatling', 'Flamethrower', 'Lobber'] as const) {
      const weapon = table.guns[gun],
        { commit, reload } = guns[gun]!;
      for (const cels of Object.values(weapon.cels)) {
        const sample = (t: number) => changeLoad(gun, weapon, cels, t, OFF, commit, reload)!;
        assert.equal(sample(OFF - 0.0001).loose, undefined);
        assert.equal(sample(OFF).fresh, false);
        assert.equal(sample(commit - 0.0001).fresh, true);
        assert.equal(sample(commit).loose, undefined);
        assert.equal(sample(commit).fresh, true);
        assert.equal(sample(reload - 0.001).view, 'load39');
        const poses = new Set<string>();
        const first = sample(OFF);
        const { place, right } = first.loose!;
        const [a, b, width, height, left] = place;
        const occupied = new Set<number>();
        let hands = 0,
          object = 0;
        for (let j = 0; j < height; j++)
          for (let i = 0; i < width && left + i < right; i++) {
            const at = from + (b + j) * w + a + i;
            if (raw[at + 2 * w * h] === 255) continue;
            occupied.add((place[5] + j) * 192 + left + i);
            if (raw[at]! >> 4 === MADE.skin) hands++;
            else object++;
          }
        assert.ok(hands > 100 && object > 500, gun + ' missing support contact');
        const top = Math.floor(Math.min(...occupied) / 192);
        assert.ok(top + sample(OFF + (commit - OFF) * 0.4).loose!.dy >= 108, gun + ' old load still visible');
        const connected = [occupied.values().next().value!];
        occupied.delete(connected[0]!);
        for (const pixel of connected)
          for (const stride of [1, -1, 191, -191, 192, -192, 193, -193])
            if (occupied.delete(pixel + stride)) connected.push(pixel + stride);
        assert.equal(occupied.size, 0, gun + ' stray pixels on hand or spare');
        for (let tick = 0; tick < 600; tick++) {
          const t = OFF + ((commit - OFF) * tick) / 600;
          const state = sample(t);
          assert.equal(state.view, first.view);
          assert.equal(state.loose!.place, place);
          const { dx, dy } = state.loose!;
          assert.ok(Number.isInteger(dx) && Number.isInteger(dy) && dy >= -8);
          poses.add([dx, dy].join(','));
          if (gun === 'Lobber') {
            const hub = weapon.ports.load21!.hub!;
            assert.deepEqual(
              state.port.hub!.map((v, j) => Math.round((v + (j ? state.dy : state.dx)) * 10)),
              hub.map((v, j) => Math.round((v + (j ? dy : dx)) * 10)),
            );
          }
        }
        assert.equal(poses.size, gun === 'Lobber' ? 17 : 16, gun + ' incomplete travel');
      }
    }
  });
