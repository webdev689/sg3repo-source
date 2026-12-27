import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conversationPrompt, directory, street } from './courtHud.ts';
import { CourtGuide, goals, wardAt } from './courtGuide.ts';
import { destinations } from './courtDirectory.ts';
import { counters } from '../platform/market.ts';

type Ink = OffscreenCanvasRenderingContext2D;

test('a tracked shop carries its directory art through the compass, turn cue and speaking prompt', (t) => {
  const images: OffscreenCanvas[] = [];
  const labels: string[] = [];
  // Capture the callsign and Signal reads separately so a menu font can't pass for the field font.
  const glyphs: string[] = [];
  const signal = {
    glyphs: new Proxy(
      {},
      {
        get(_target, key) {
          glyphs.push(String(key));
          return undefined;
        },
      },
    ),
  };
  const ink = {
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    translate() {},
    scale() {},
    fill() {},
    stroke() {},
    fillRect() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: (text: string) => ({ width: text.length * 5 }),
    fillText: (text: string) => labels.push(text),
    drawImage: (image: OffscreenCanvas) => images.push(image),
  } as unknown as Ink;
  const saved = globalThis.OffscreenCanvas;
  t.after(() => {
    globalThis.OffscreenCanvas = saved;
  });
  globalThis.OffscreenCanvas = class {
    readonly inner: OffscreenCanvas[] = [];
    getContext = (type: string) => {
      assert.equal(type, '2d');
      return { ...ink, drawImage: (img: OffscreenCanvas) => this.inner.push(img) };
    };
  } as unknown as typeof OffscreenCanvas;

  const view = { width: 1280, height: 720, ratio: 1 };
  const mode = { touch: false, padMode: false };
  const art: ImageBitmap[] = [];
  const shop = counters.indexOf('tailor');
  const target = goals.length + shop;
  const city = { view, target, cursor: -1 };
  const goal = { x: 16.5, z: 3.5 };
  const stops = destinations.map((_destination, i) =>
    i === target ? { goal, speaker: { x: 19.2, z: 3.29 } } : { goal: goals[i] ?? { x: -14, z: 3 } },
  );
  const guide = new CourtGuide(() => true, stops);
  const walk = (x: number, z: number, yaw: number, selected = target) => {
    images.length = labels.length = glyphs.length = 0;
    street(ink, view.width, { ...city, target: selected }, mode, art, { x, z, yaw }, wardAt(x, z), guide, signal);
  };
  directory(ink, view.width, view.height, { ...city, cursor: shop }, mode, art);
  const slot = images[1 + shop]!;
  const glyph = (slot as unknown as { inner: OffscreenCanvas[] }).inner[0];
  assert.ok(glyph);
  walk(0, 20, 0);
  assert.ok(glyphs.join('').includes('PAWN'));
  assert.equal(images.at(-1), glyph);
  const arrivals = images[0];
  walk(0, 8, 0, -1);
  assert.ok(labels.includes('CENTRAL SQUARE'));
  assert.equal(images.length, 1);
  assert.notEqual(images[0], arrivals);
  walk(14.42, -3.29, 0, -1);
  assert.ok(labels.includes('SORTING FLOOR'));
  assert.notEqual(images[0], slot);
  walk(goal.x, goal.z, 0);
  assert.ok(labels.includes('PAWN'));
  assert.ok(glyphs.join('').includes('TURN'));
  assert.equal(images.at(-1), glyph);
  walk(goal.x, goal.z, Math.PI / 2);
  assert.equal(images.length, 1);
  assert.ok(!glyphs.join('').includes('PAWN'));
  conversationPrompt(
    ink,
    view.width,
    city,
    mode,
    art,
    {
      id: 'vendor-3',
      name: 'Noa Rae',
      role: '',
      outfit: 0,
      lines: [],
      track: [],
    },
    signal,
  );
  assert.ok(labels.includes('NOA RAE'));
  assert.equal(images.at(-1), slot);
  assert.ok(glyphs.join('').includes('PAWN'));
});
