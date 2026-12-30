import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conversationPrompt, directory, street } from './courtHud.ts';
import { cityGuide, wardAt } from './courtGuide.ts';
import { destinations, memorialTarget, routeOrder } from './courtDirectory.ts';
import { courtCaption } from './courtCaption.ts';
import { gestureBoxes, HomeInput } from './homeInput.ts';
import { kit } from '../platform/kitSurface.ts';
import { factions } from '../../../shared/crew/portrait.ts';

type Ink = OffscreenCanvasRenderingContext2D;

test('a stop carries its directory art through the compass, turn cue and speaking prompt', (t) => {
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
  const shop = 0;
  const target = memorialTarget;
  const city = { view, target, cursor: -1 };
  const guide = cityGuide({ blocks: [], people: [] });
  const goal = guide.goal(target)!;
  const walk = (x: number, z: number, yaw: number, selected = target) => {
    images.length = labels.length = glyphs.length = 0;
    street(ink, view.width, { ...city, target: selected }, mode, art, { x, z, yaw }, wardAt(x, z), guide, signal);
  };
  directory(ink, view.width, view.height, { ...city, cursor: shop }, mode, art);
  const slot = images[1 + shop]!;
  const hall = factions.indexOf('Dorset');
  const hallArt = images[1 + routeOrder.indexOf(hall)]!;
  const glyph = (slot as unknown as { inner: OffscreenCanvas[] }).inner[0];
  assert.ok(glyph);
  walk(0, 20, 0);
  assert.ok(glyphs.join('').includes('SOL MEMORIAL'));
  assert.equal(images.at(-1), glyph);
  const arrivals = images[0];
  walk(0, 8, 0, -1);
  assert.ok(labels.includes('CENTRAL SQUARE'));
  assert.equal(images.length, 1);
  assert.notEqual(images[0], arrivals);
  walk(14.42, -3.29, 0, -1);
  assert.ok(labels.includes('EAST ARCADE'));
  assert.notEqual(images[0], slot);
  walk(goal.x, goal.z, Math.PI);
  assert.ok(labels.includes('SOL MEMORIAL'));
  assert.ok(glyphs.join('').includes('TURN'));
  assert.equal(images.at(-1), glyph);
  walk(goal.x, goal.z, 0);
  assert.equal(images.length, 1);
  assert.ok(!glyphs.join('').includes('SOL MEMORIAL'));
  const envoy = { id: 'envoy-' + hall, name: 'Orin Vale', role: '', outfit: 0, lines: [], track: [] };
  conversationPrompt(ink, view.width, city, mode, art, envoy, signal);
  assert.ok(labels.includes('ORIN VALE'));
  assert.equal(images.at(-1), hallArt);
  assert.ok(glyphs.join('').includes(destinations[hall]!.role.toUpperCase()));
});

test('nearby voices use compact captions across walking layouts', () => {
  const bulletin = 'Leave the east gate open.';
  const line = { text: bulletin, born: 65, end: 70 };
  const labels: [string, string, unknown][] = [];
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
    measureText: (text: string) => ({ width: text.length * 9 }),
    fillText(text: string) {
      labels.push([text, ink.font, ink.fillStyle]);
    },
  } as unknown as Ink;
  const input = new HomeInput();
  for (const [w, h, ratio, touch] of [
    [480, 270, 1, true],
    [390, 844, 1, true],
    [1136, 640, 2, true],
    [1024, 768, 1, true],
    [1536, 864, 1, false],
    [1920, 800, 1, false],
  ] as const) {
    const view = {
      width: w,
      height: h,
      ratio,
      safe: w === 480 ? ([8, 44, 20, 44] as const) : ([0, 22, 18, 22] as const),
    };
    input.reset(touch);
    const visit = input.pull([], null, view, {
      time: 66,
      dt: 0.04,
      steady: true,
      sens: 1,
      alias: 'Kestrel',
      pause() {},
      skip() {},
      mute() {},
    });
    const safe = input.insets(view, w);
    const frame = { ...visit, safe, largeCaptions: true };
    const box = courtCaption(ink, w, h, line, frame);
    assert.ok(box);
    assert.ok(box.x >= safe[3]! && box.x + box.w <= w - safe[1]!);
    assert.ok(box.y >= safe[0]! && box.y + box.h <= h - safe[2]!);
    if (touch)
      for (const button of gestureBoxes(view, false)) {
        assert.ok(
          box.x >= (button.x + button.w) * ratio ||
            box.y >= (button.y + button.h) * ratio ||
            box.y + box.h <= button.y * ratio,
        );
      }
    labels.length = 0;
    box.paint();
    assert.equal(labels[0]?.[0], 'NEARBY');
    assert.equal(labels[0]?.[2], kit.gold);
    assert.ok(labels.slice(1).every(([, font]) => font === '15.5px Space'));
    assert.equal(
      labels
        .slice(1)
        .map(([text]) => text)
        .join(' '),
      bulletin,
    );
    const rescue = 'Keep those doors open until the last shipment clears the gate.';
    const longer = courtCaption(ink, w, h, { ...line, text: rescue }, frame);
    assert.ok(longer && longer.y >= safe[0]! && longer.y + longer.h <= h - safe[2]!);
    labels.length = 0;
    longer.paint();
    assert.equal(
      labels
        .slice(1)
        .map(([text]) => text)
        .join(' '),
      rescue,
    );
    assert.equal(courtCaption(ink, w, h, line, { ...frame, time: 70 }), undefined);
  }
});
