import { panels, relayColors } from '../platform/relay.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { ART } from '../platform/art.ts';
import { finishCan } from '../platform/finishCan.ts';
import { movingSkins } from '../../../shared/armory.ts';
import { itemName } from '../../../shared/crew/cargo.ts';
import { atelierPlot } from './marketPlan.ts';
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
  const panel = decal('market.counter' + atelierPlot, 144, 30);
  const rows = [];
  for (let y = 4; y < 26; y += 2) {
    let row = 0;
    for (let x = 0; x < 11; x++) if (panel[y]![61 + 2 * x] === finish.atelier[3]) row |= 1 << x;
    rows.push(row);
  }
  assert.deepEqual(rows, marks.atelier);
});

test('the Atelier advertises the daily cosmetic rotation at the terminal', () => {
  const words = 'DAILY COSMETICS';
  const fascia = decal('market.awning' + atelierPlot, 216, 40);
  const start = Math.floor(108 - (words.length * 6 - 1) / 2);
  for (const [i, letter] of [...words].entries()) {
    const x = start + i * 6;
    const cell = fascia.slice(25, 32).flatMap((row) => row.slice(x, x + 5));
    assert.equal(cell.includes(finish.atelier[3]), letter !== ' ', letter);
  }
});

test('the daily display uploads both tins together, drawing the animated label from its inventory paths', (context) => {
  const oldCanvas = globalThis.OffscreenCanvas;
  const oldPath = globalThis.Path2D;
  context.after(() => {
    globalThis.OffscreenCanvas = oldCanvas;
    globalThis.Path2D = oldPath;
  });
  const layers: string[] = [];
  const swatch = {} as OffscreenCanvas;
  let uploads = 0;
  let field = 0;
  const pen = {
    fillStyle: '',
    fillRect() {},
    save() {},
    restore() {},
    translate(x: number, y: number) {
      assert.deepEqual([x, y], [177, 84]);
    },
    scale(x: number, y: number) {
      assert.deepEqual([x, y], [32 / 48, 32 / 48]);
    },
    fill({ path }: { path: string }) {
      layers.push(`<path fill="${this.fillStyle}" d="${path}"/>`);
    },
    drawImage(image: OffscreenCanvas, ...rect: number[]) {
      assert.equal(image, swatch);
      assert.deepEqual(rect, [128, 84, 32, 32]);
      field++;
    },
  };
  globalThis.Path2D = class {
    readonly path: string;
    constructor(path: string) {
      this.path = path;
    }
  } as unknown as typeof Path2D;
  globalThis.OffscreenCanvas = class {
    readonly getContext = () => pen;
  } as unknown as typeof OffscreenCanvas;
  const queue = { copyExternalImageToTexture: () => uploads++ } as unknown as GPUQueue;
  for (const id of movingSkins) {
    const animated = { id, name: itemName(id) };
    refreshDisplays(
      queue,
      {} as GPUTexture,
      { ['market.back' + atelierPlot]: [0, 0, 224, 128] },
      { outfit: null, glyph: null, swatch, uniform: '', emblem: '', finishName: 'Glacier', animated },
    );
    assert.deepEqual(layers.splice(0), finishCan(id).match(/<path [^>]+>/g));
  }
  assert.equal(field, movingSkins.length);
  assert.equal(uploads, movingSkins.length);
});

test('each original faction desk keeps its rim and points to trade and recruits', () => {
  const words = 'TRADE / RECRUITS';
  for (const i of [0, 1, 2, 3]) {
    const plaque = decal('st' + i + '-service', 150, 21);
    for (const row of [0, 1, 19, 20]) assert.ok(plaque[row]!.every((color) => !color));
    const start = Math.floor((150 - (words.length - 1) * 8 - 5) / 2);
    for (const [col, letter] of [...words].entries()) {
      const x = start + col * 8;
      const glyph = plaque.slice(7, 14).flatMap((row) => row.slice(x, x + 5));
      assert.equal(glyph.includes('#ffebc2'), letter !== ' ', letter);
    }
  }
});

test('retired shop plates stay untouched, including during restocks', () => {
  const queue = {
    copyExternalImageToTexture() {
      assert.fail('removed shops cannot display new stock');
    },
  } as unknown as GPUQueue;
  for (const i of [0, 2, 3]) {
    assert.ok(decal('market.awning' + i, 216, 40).every((row) => row.every((value) => !value)));
    refreshDisplays(
      queue,
      {} as GPUTexture,
      { ['market.back' + i]: [0, 0, 224, 128] },
      { outfit: null, glyph: null, swatch: null, uniform: '', emblem: '', finishName: '' },
    );
  }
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
    assert.equal(painted.size, 8);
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

test('all four services keep their own light, silhouette and readable label on the original terminal decal', () => {
  const pixels = decal('market.back0', 224, 128);
  const icons = new Set<string>();
  for (const [i, name] of panels.entries()) {
    const x = 4 + (i % 2) * 110,
      y = i < 2 ? 32 : 80,
      light = relayColors[i]!;
    const tile = pixels.slice(y, y + 44).map((row) => row.slice(x, x + 106));
    assert.equal(tile[8]![0], light);
    const mask = tile
      .slice(4, 27)
      .map((row) =>
        row
          .slice(36, 71)
          .map((tone) => Number(tone === light))
          .join(''),
      )
      .join('/');
    assert.ok(mask.includes('1'));
    icons.add(mask);
    const start = Math.floor(53 - ((name.length - 1) * 7 + 5) / 2);
    for (const [j, glyph] of [...name].entries()) {
      const left = start + j * 7;
      assert.equal(
        tile.slice(30, 37).some((row) => row.slice(left, left + 5).includes(light)),
        glyph !== ' ',
        name,
      );
    }
  }
  assert.equal(icons.size, 4, 'all services remain distinguishable without color');
});
