import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { ART } from '../../platform/art.ts';
import { Board, MADE, tableOf, type OrdnanceArt, type Place } from './ordnanceArt.ts';
import { trimOrdnance } from './ordnanceFinish.ts';
import { changeLoad, layWeapon } from './ordnanceReload.ts';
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
  test('heavy reloads keep free parts intact and use a single drawing through contact and lock', () => {
    const raw = inflateSync(readFileSync(resolve(reference, ART['mission/ordnance/arms'][0])));
    const { table, from } = tableOf(Uint8Array.from(raw).buffer);
    const [w, h] = table.page;
    // Exercise the real blitter with the stock planes. Material identity is
    // independent of palette and scene lighting.
    const ramp = table.ramp.map(() => Array.from({ length: 16 }, () => [0, 0, 0] as const));
    const art: OrdnanceArt = {
      ...table,
      pixels: raw.subarray(from, from + 3 * w * h),
      ramp,
      hands: [ramp[0]!],
      icons: {},
    };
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
        const first = sample(OFF + (commit - OFF) * 0.4);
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
        assert.ok(top + first.loose!.dy >= 108, gun + ' old load still visible');
        const connected = [occupied.values().next().value!];
        occupied.delete(connected[0]!);
        for (const pixel of connected)
          for (const stride of [1, -1, 191, -191, 192, -192, 193, -193])
            if (occupied.delete(pixel + stride)) connected.push(pixel + stride);
        assert.equal(occupied.size, 0, gun + ' stray pixels on hand or spare');
        let moving = false,
          seated = false;
        const approach = new Set<string>();
        const release = new Set<string>();
        for (let tick = 0; tick < 600; tick++) {
          const t = OFF + ((commit - OFF) * tick) / 600;
          const state = sample(t);
          if (!state.loose) {
            assert.notEqual(gun, 'Gatling');
            assert.notEqual(state.view, first.view);
            assert.ok(cels[state.view]);
            if (moving) seated = true;
            assert.equal(state.fresh, seated);
            (seated ? approach : release).add(state.view);
            continue;
          }
          assert.equal(seated, false, gun + ' split into two layers after contact');
          moving = true;
          assert.equal(state.loose.front, gun !== 'Gatling');
          assert.equal(state.view, first.view);
          assert.equal(state.loose.place, place);
          const { dx, dy } = state.loose;
          assert.ok(Number.isInteger(dx) && Number.isInteger(dy) && dy >= -8);
          const pose = [dx, dy].join(',');
          if (gun !== 'Gatling' && !poses.has(pose)) {
            const board = new Board();
            layWeapon(board, art, { ...state, cels, aimed: false, reload: t, since: 0, time: t }, () => {});
            for (const px of connected) {
              const u = px % 192,
                v = Math.floor(px / 192);
              if (u + dx < 0 || u + dx >= 192 || v + dy < 0 || v + dy >= 108) continue;
              const src = from + (b + v - place[5]) * w + a + u - left;
              assert.equal(board.material[px + dx + dy * 192], raw[src], gun + ' obscured its moving part at ' + pose);
            }
          }
          poses.add(pose);
          if (gun === 'Lobber') {
            const hub = weapon.ports.load21!.hub!;
            assert.deepEqual(
              state.port.hub!.map((v, j) => Math.round((v + (j ? state.dy : state.dx)) * 10)),
              hub.map((v, j) => Math.round((v + (j ? dy : dx)) * 10)),
            );
            assert.equal(state.port.roll, weapon.ports[state.view]!.roll, 'the folded sight stays with its gun');
          }
        }
        if (gun === 'Gatling') {
          assert.equal(poses.size, 16);
          continue;
        }
        assert.ok(poses.size >= 10, gun + ' incomplete travel');
        const drum = gun === 'Lobber';
        assert.deepEqual(
          [...release],
          (drum ? [27, 25, 24, 22] : [25, 24, 10]).map((n) => 'load' + n),
        );
        assert.deepEqual(
          [...approach],
          (drum ? [22, 23, 24, 25, 27, 29] : [10, 24, 25, 29]).map((n) => 'load' + n),
        );
        const last = sample(commit - 0.0001),
          lock = sample(commit);
        for (const key of ['mouth', drum ? 'hub' : 'seat'] as const) {
          const [x, y] = last.port[key]!,
            [u, v] = lock.port[key]!;
          assert.ok(
            Math.hypot(x + last.dx - u - lock.dx, y + last.dy - v - lock.dy) < 3.5,
            gun + ' jumps at the latch',
          );
        }
      }
    }
  });
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
