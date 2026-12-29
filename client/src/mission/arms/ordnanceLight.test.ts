import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { ART } from '../../platform/art.ts';
import { Board, MADE, openOrdnance, tableOf, type Place } from './ordnanceArt.ts';
import { prepareOrdnanceLight } from './ordnanceLight.ts';

// A receiver strip and the smaller crop drawn over it when it turns. Pack a
// second row with every kind of protected pixel and no inventory icons.
function strip() {
  const protectedRow = [
    0,
    1,
    MADE.skin << 4,
    MADE.gauge << 4,
    MADE.hot << 4,
    MADE.amber << 4,
    MADE.dial << 4,
    MADE.brass << 4,
    MADE.rubber << 4,
    255,
  ];
  const w = protectedRow.length;
  const place = (x: number, y: number) => [0, 0, w, 2, x, y];
  const gun = (x: number, y: number) => {
    const hand = { ready: place(x, y), aim: place(x, y), load0: place(x, y), spin1: [2, 0, w - 2, 1, x + 2, y] };
    return { cels: { skin: hand, steel: hand } };
  };
  const row = Array.from({ length: 16 }, (_, n) => n.toString(16).padStart(2, '0') + '0000').join(' ');
  const table = {
    page: [w, 2],
    guns: { Gatling: gun(117, 85), Flamethrower: gun(130, 95), Lobber: gun(130, 88) },
    hands: [row],
    ramp: Array<string>(11).fill(row),
    icons: [],
  };
  const header = new TextEncoder().encode(JSON.stringify(table));
  const from = 4 + header.length;
  const bytes = new Uint8Array(from + w * 6);
  new DataView(bytes.buffer).setUint32(0, from, true);
  bytes.set(header, 4);
  bytes.fill(10, from, from + w);
  bytes[from + 1] = (MADE.plate << 4) | 10;
  bytes.set(
    protectedRow.map((value, i) => (i < 2 || value === 255 ? value : value | 10)),
    from + w,
  );
  // The chamber and the hot grip use gauge bytes. Leave their control values alone.
  bytes.fill(128, from + 3 * w + 7, from + 3 * w + 9);
  bytes[from + 6 * w - 1] = 255;
  const copy = bytes.slice();
  const art = openOrdnance(bytes.buffer);
  assert.deepEqual(bytes, copy);
  return { art, w };
}

test('held light follows the rotor crop while rolling reloads preserve every live material', () => {
  const { art, w } = strip();
  for (const gun of Object.values(art.guns))
    for (const cels of Object.values(gun.cels)) {
      const tile = art.held!.get(cels.ready!)!;
      assert.notEqual(tile[0], art.pixels[0]);
      assert.equal(tile[1]! >> 4, MADE.plate);
      assert.deepEqual(tile.subarray(w), art.pixels.subarray(w, 2 * w));
      assert.deepEqual(art.held!.get(cels.spin1!), tile.subarray(2, w));
      assert.ok(art.held!.has(cels.aim!));
      const load = art.held!.get(cels.load0!)!;
      assert.deepEqual(load.subarray(w), art.pixels.subarray(w, 2 * w));
      assert.equal(load[1], (MADE.plate << 4) | 11);
    }
});

test('the live board uses prepared material bytes under a clipped kick and through reload', () => {
  const { art } = strip();
  const board = new Board(4, 1);
  const cels = art.guns.Gatling.cels.skin;
  const draw = (place: Place) => {
    board.lay(art, place, -119, -85, () => {});
    return Array.from(board.out.filter((_, i) => i % 4 === 0));
  };
  assert.deepEqual(draw(cels.ready!), [11, 9, 9, 9]);
  assert.deepEqual(draw(cels.spin1!), draw(cels.ready!));
  assert.deepEqual(draw(cels.load0!), [11, 11, 11, 11]);
  board.reloading = true;
  board.lay(art, cels.load0!, -123, -86, () => {});
  assert.deepEqual([...board.protectedMask], [1, 1, 1, 0], 'dial, brass round and hot hose remain registered');
});

test('the broken highlight turns with the shoulder even if two poses share a source tile', () => {
  const w = 40;
  const pixels = new Uint8Array(3 * w * w);
  pixels.fill(10, 0, w * w);
  const a: Place = [0, 0, w, w, 0, 0],
    b: Place = [...a];
  const empty = { ms: [], full: 0, cels: { skin: {}, steel: {} }, ports: {} };
  const gun = {
    ...empty,
    cels: { skin: { load0: a, load1: b }, steel: {} },
    ports: {
      load0: { mouth: [4, 8], dial: [47, -4], deep: 1, rim: 5, roll: 0 },
      load1: { mouth: [19, 4], dial: [31, 47], deep: 1, rim: 5, roll: -Math.PI / 2 },
    },
  } as const;
  const lit = prepareOrdnanceLight({
    page: [w, w],
    pixels,
    guns: { Gatling: gun, Flamethrower: empty, Lobber: empty },
  });
  const flat = lit.get(a)!,
    turned = lit.get(b)!;
  // The same narrow strip along the bevel, first horizontal, then vertical.
  const strip = flat.slice(6 * w, 7 * w);
  assert.deepEqual(
    strip,
    Uint8Array.from(strip, (_, y) => turned[y * w + 21]!),
  );
  assert.ok(strip.includes(14) && strip.includes(12));
  assert.ok(flat[11 * w + 27]! < 8);
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  test('every heavy reload lights moving metal for both hands, protects live bytes and returns to ready', () => {
    const raw = inflateSync(readFileSync(resolve(stage, ART['mission/ordnance/arms'][0])));
    const bytes = Uint8Array.from(raw);
    const { table, from } = tableOf(bytes.buffer);
    const [width, height] = table.page;
    const plane = width * height;
    const pixels = bytes.subarray(from, from + 3 * plane);
    const lit = prepareOrdnanceLight({ ...table, pixels });
    for (const [name, gun] of Object.entries(table.guns)) {
      for (const cels of Object.values(gun.cels)) {
        const ready = cels.ready!;
        const plate = lit.get(ready)!;
        for (let tick = 0; tick < gun.ms.length; tick++) {
          const place = cels['load' + tick]!;
          const tile = lit.get(place)!;
          const [x, y, w, h] = place;
          const home = tick === gun.ms.length - 1;
          if (home) assert.deepEqual(place.slice(2), ready.slice(2));
          let changed = 0,
            protectedChanges = 0,
            seams = 0;
          for (let j = 0; j < h; j++) {
            let at = (y + j) * width + x;
            let rest = (ready[1] + j) * width + ready[0];
            for (let i = 0; i < w; i++, at++, rest++) {
              const before = pixels[at]!,
                after = tile[j * w + i]!,
                made = before >> 4;
              if (before !== after) {
                changed++;
                if (
                  pixels[at + plane] ||
                  after >> 4 !== made ||
                  (made !== MADE.steel && made !== MADE.plate && made !== MADE.brass && made !== MADE.rubber)
                )
                  protectedChanges++;
              }
              if (
                home &&
                before === pixels[rest] &&
                pixels[at + plane] === pixels[rest + plane] &&
                after !== plate[j * w + i]
              )
                seams++;
            }
          }
          assert.ok(changed > 0, name + ' unlit reload ' + tick);
          assert.equal(protectedChanges, 0, name + ' live material ' + tick);
          assert.equal(seams, 0, name + ' handoff to ready');
        }
      }
    }
    assert.deepEqual(Buffer.from(bytes.buffer), raw, 'source sheet stays intact');
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
