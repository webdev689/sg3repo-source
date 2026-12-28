import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deckLight, polishedDeck } from './deckLight.ts';
import { VERTEX_BYTES, type Group } from './frame.ts';
import { HANGAR, Kit } from './kit.ts';
import { hangarPieces } from './hangarPieces.ts';
import { makeMaterials } from './pixels.ts';

const atlas = {
  size: [512, 512] as const,
  tiles: Object.fromEntries(
    [
      'plate',
      'litAmber',
      'litWhite',
      'litGreen',
      'black',
      'hull',
      'edge',
      'caution',
      'copper',
      'brass',
      'rubber',
      'vent',
      'amber',
      'grate',
      'hullA',
      'hullB',
      'plateEdge',
      'service',
      'brushed',
      'paint',
      'paintDark',
      'glass',
    ].map((key, i) => [key, { x: (i % 6) * 80 + 4, y: Math.floor(i / 6) * 80 + 4, w: 64, h: 64 }]),
  ),
};
const colours = makeMaterials(1, 'steel', 'X', false, 43, {}, {}).colors;
const fixed: Group = { zone: 'hangar', slot: 'fixed', name: 'deck', tier: 0, first: 0, count: 0 };

test('a fixed amber lamp lights its deck alone, preserving the original shadow and all UV, geometry and glow bytes', () => {
  const surface = new Kit(atlas, HANGAR);
  surface.block([0, 0, 0], [5, 0.2, 1], 'plate');
  const lamp = new Kit(atlas, HANGAR);
  lamp.lamp([0, 0.55, 0], [0.3, 0.05, 0.25], 'litAmber');
  const a = new Uint8Array(surface.finish()),
    b = new Uint8Array(lamp.finish());
  const count = a.length / VERTEX_BYTES;
  const illuminate = (zone: string, slot: string) => {
    const bytes = new Uint8Array([...a, ...b]);
    const groups = [
      { ...fixed, count },
      { ...fixed, zone, slot, first: count, count: b.length / VERTEX_BYTES },
    ];
    deckLight({ atlas, buffer: bytes.buffer, groups }, colours);
    assert.deepEqual(bytes.subarray(a.length), b);
    return bytes.subarray(0, a.length);
  };
  assert.deepEqual(illuminate('passage', 'fixed'), a);
  assert.deepEqual(illuminate(fixed.zone, 'bays'), a);
  const lit = illuminate(fixed.zone, 'fixed');
  const x = new Float32Array(lit.buffer);
  let warm = 0;
  for (let byte = 0; byte < a.length; byte += VERTEX_BYTES) {
    assert.deepEqual(lit.subarray(byte, byte + 16), a.subarray(byte, byte + 16));
    assert.equal(lit[byte + 19], a[byte + 19]);
    if (Math.abs(x[byte / 4]!) > 1.8) assert.equal(lit[byte + 16], a[byte + 16]);
    if (lit[byte + 16]! - a[byte + 16]! > lit[byte + 18]! - a[byte + 18]!) warm++;
  }
  assert.ok(warm > 0);
});

test('the actual upgrade lights affect their own hangar parts without adding vertices', () => {
  for (const { draw, name } of hangarPieces) {
    const kit = new Kit(atlas, HANGAR);
    draw(kit);
    const buffer = kit.finish();
    const before = buffer.slice(0);
    const groups = [{ ...fixed, slot: 'bays', count: buffer.byteLength / VERTEX_BYTES }];
    deckLight({ atlas, buffer, groups }, colours);
    assert.equal(buffer.byteLength, before.byteLength);
    assert.ok(!Buffer.from(buffer).equals(Buffer.from(before)), name);
  }
});

test('the deck reserves reflection codes for metal and glass and keeps lit tiles intact', () => {
  const kit = new Kit(atlas, HANGAR);
  for (const key of ['rubber', 'copper', 'glass', 'litWhite']) kit.block([0, 0, 0], [1, 1, 1], key);
  const buffer = kit.finish();
  const bytes = new Uint8Array(buffer);
  const before = bytes.slice();
  polishedDeck({ buffer, atlas });
  const perTile = bytes.length / 4;
  for (const [i, code] of [0, 1, 2, 255].entries()) {
    for (let b = i * perTile; b < (i + 1) * perTile; b += VERTEX_BYTES) {
      assert.deepEqual(bytes.subarray(b, b + 19), before.subarray(b, b + 19));
      assert.equal(bytes[b + 19], code);
    }
  }
});
