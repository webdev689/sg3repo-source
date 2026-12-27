import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { ART } from '../platform/art.ts';
import { counters } from '../platform/market.ts';
import { finish, marks } from '../platform/marketSigns.ts';
import { expandCourt } from './districts.ts';
import { marketSigns, refreshDisplays } from './marketSigns.ts';
import type { City } from './raumData.ts';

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

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('every plate the market paints is on show somewhere in the city', () => {
    const file = gunzipSync(readFileSync(join(stage, ART['raum/scene'][0])));
    const length = file.readUInt32LE();
    const city = JSON.parse(file.toString('utf8', 4, 4 + length)) as City;
    const offset = 4 + 4 * Math.ceil(length / 4);
    const vertices = new Float32Array(file.buffer, file.byteOffset + offset, (file.byteLength - offset) / 4);
    const mesh = expandCourt(city, vertices, () => [0, 0, 1, 1]);
    const plates = new Map(Object.entries(city.tex).map(([name, [x, y]]) => [`${x} ${y}`, name]));
    const painted = new Set<string>();
    const pen = new Proxy(
      {},
      {
        // Each plate is painted from its own corner of the atlas.
        get: (_pen, act) => (x: number, y: number) => act === 'translate' && painted.add(plates.get(`${x} ${y}`)!),
        set: () => true,
      },
    );
    marketSigns(pen as OffscreenCanvasRenderingContext2D, city.tex);
    assert.ok(painted.size >= 3 * counters.length);
    for (let i = 0; i < mesh.length; i += 36) {
      if (mesh[i + 11] !== 12 && mesh[i + 11] !== 13) continue;
      const middle = (side: number) => ((mesh[i + side]! + mesh[i + side + 12]! + mesh[i + side + 24]!) / 3) * 2048;
      const [across, down] = [middle(9), middle(10)];
      for (const name of painted) {
        const [x, y, w, h] = city.tex[name]!;
        if (across > x && across < x + w && down > y && down < y + h) painted.delete(name);
      }
    }
    assert.deepEqual([...painted], []);
  });
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
