import assert from 'node:assert/strict';
import { test } from 'node:test';
import { counters } from '../platform/market.ts';
import { finish, marks } from '../platform/marketSigns.ts';
import { marketSigns, refreshDisplays } from './marketSigns.ts';

// Isolate one of the atlas rectangles at its native resolution.
function decal(key: string, width: number, height: number) {
  const pixels = Array.from({ length: height }, () => Array<string>(width).fill(''));
  const pen = {
    save() {},
    restore() {},
    translate() {},
    beginPath() {},
    rect() {},
    clip() {},
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      for (let row = y; row < y + h; row++) pixels[row]?.fill(this.fillStyle, x, x + w);
    },
  };
  marketSigns(pen as unknown as OffscreenCanvasRenderingContext2D, { [key]: [0, 0, width, height] });
  return pixels;
}

test('each counter carries the same eleven-pixel insignia as its menu badge', () => {
  for (const [index, id] of counters.entries()) {
    const panel = decal('market.counter' + index, 144, 30);
    const ink = id === 'convenience' ? '#ffebc2' : finish[id][3];
    const rows = [];
    for (let y = 4; y < 26; y += 2) {
      let row = 0;
      for (let x = 0; x < 11; x++) if (panel[y]![61 + 2 * x] === ink) row |= 1 << x;
      rows.push(row);
    }
    assert.deepEqual(rows, marks[id], id);
  }
});

test('the Black Market advertises weapon stock and Pawn advertises material trades', () => {
  for (const [id, words, centre, top] of [
    ['black', 'WEAPONS • PARTS', 84, 27],
    ['tailor', 'MATERIALS • TRADE', 108, 26],
  ] as const) {
    const fascia = decal('market.awning' + counters.indexOf(id), 216, 40);
    const [base, , , accent] = finish[id];
    const ink = id === 'black' ? base : accent;
    const start = Math.floor(centre - (words.length * 6 - 1) / 2);
    for (const [i, letter] of [...words].entries()) {
      const x = start + i * 6;
      const cell = fascia.slice(top, top + 7).flatMap((row) => row.slice(x, x + 5));
      assert.ok(
        cell.every((color) => color === base || color === accent || (id === 'tailor' && color === '#3d223e')),
        letter,
      );
      assert.equal(cell.includes(ink), letter !== ' ', letter);
    }
  }
});

test('only three businesses receive decals and a private trade cannot repaint the public stock', () => {
  assert.deepEqual(counters, ['black', 'convenience', 'tailor']);
  assert.ok(decal('market.awning3', 216, 40).every((row) => row.every((value) => !value)));
  const key = 'market.back' + counters.indexOf('tailor');
  const pixels = decal(key, 224, 128);
  assert.equal(pixels[3]![111], finish.tailor[3]);
  const queue = {
    copyExternalImageToTexture() {
      assert.fail('private stock cannot go onto the shared atlas');
    },
  } as unknown as GPUQueue;
  refreshDisplays(
    queue,
    {} as GPUTexture,
    { [key]: [0, 0, 224, 128] },
    { outfit: null, glyph: null, uniform: '', emblem: '' },
  );
});
