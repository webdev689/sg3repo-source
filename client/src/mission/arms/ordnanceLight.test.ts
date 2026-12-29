import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Board, MADE, openOrdnance, type Place } from './ordnanceArt.ts';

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

test('held light follows the original camera through a rotor crop and skips live materials and reloads', () => {
  const { art, w } = strip();
  for (const gun of Object.values(art.guns))
    for (const cels of Object.values(gun.cels)) {
      const tile = art.held!.get(cels.ready!)!;
      assert.notEqual(tile[0], art.pixels[0]);
      assert.equal(tile[1]! >> 4, MADE.plate);
      assert.deepEqual(tile.subarray(w), art.pixels.subarray(w, 2 * w));
      assert.deepEqual(art.held!.get(cels.spin1!), tile.subarray(2, w));
      assert.ok(art.held!.has(cels.aim!));
      assert.ok(!art.held!.has(cels.load0!));
    }
});

test('the live board uses the prepared material bytes under a clipped kick and the original bytes on reload', () => {
  const { art } = strip();
  const board = new Board(4, 1);
  const cels = art.guns.Gatling.cels.skin;
  const draw = (place: Place) => {
    board.lay(art, place, -119, -85, () => {});
    return Array.from(board.out.filter((_, i) => i % 4 === 0));
  };
  assert.deepEqual(draw(cels.ready!), [11, 9, 9, 9]);
  assert.deepEqual(draw(cels.spin1!), draw(cels.ready!));
  assert.deepEqual(draw(cels.load0!), [10, 10, 10, 10]);
});
