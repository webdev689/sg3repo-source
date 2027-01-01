import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { UnionHud } from './unionRoom.ts';
import { conversationPrompt, directory, promptBounds, street } from './courtHud.ts';
import { cityGuide, wardAt } from './courtGuide.ts';
import { destinations, memorialTarget, routeOrder, unionTarget } from './courtDirectory.ts';
import { courtCaption } from './courtCaption.ts';
import { gestureBoxes, HomeInput } from './homeInput.ts';
import { kit } from '../platform/kitSurface.ts';
import { factions } from '../../../shared/crew/portrait.ts';

type Ink = OffscreenCanvasRenderingContext2D;

function recording(t: TestContext) {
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
  const opacity: number[] = [];
  const fonts: string[] = [];
  const stack: number[] = [];
  const ink = {
    globalAlpha: 1,
    save() {
      stack.push(ink.globalAlpha);
    },
    restore() {
      ink.globalAlpha = stack.pop()!;
    },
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
    fillText: (text: string) => {
      labels.push(text);
      opacity.push(ink.globalAlpha);
      fonts.push(ink.font);
    },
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

  return { images, labels, opacity, fonts, glyphs, signal, ink };
}

test('a stop carries its directory art through the compass, turn cue and speaking prompt', (t) => {
  const { images, labels, glyphs, signal, ink } = recording(t);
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

test('the Union deck uses the ship location rail, full tag, refreshed sigil and Court speech strip', (t) => {
  const { images, labels, opacity, fonts, glyphs, signal, ink } = recording(t);
  const house = {
    name: 'The Last Watch Beyond Europa',
    tag: 'WAVE',
    sigil: { base: 5, mark: 11, tint: 1, pattern: 3, accent: 0, metal: 2, frame: 3 },
    ship: { foundry: 'Jovian' as const, planet: 'raum', level: 1, paint: 0, light: 1, props: [] },
  };
  const vendor = { id: 'ship-steward', name: 'Steward Pell', role: 'Unionmaster', outfit: 24, lines: [], track: [] };
  const art: ImageBitmap[] = [];
  const hud = new UnionHud();
  const view = { width: 1280, height: 720, ratio: 1 };
  const city = { view, target: -1, cursor: -1 };
  const frame = { city, touch: false, padMode: false, time: 5, steady: true, use: false };
  const avoid = hud.draw(ink, view.width, view.height, frame, house, signal, art, 'Unionmaster', vendor);
  assert.match(labels[0]!, /^THE LAST.+… \[WAVE\]$/);
  assert.equal(opacity[0], 1);
  assert.equal(fonts[0], '11.5px Space, sans-serif');
  assert.ok(labels.includes('STEWARD PELL'));
  assert.ok(glyphs.join('').includes('RAUM / UNION DECK'));
  assert.ok(glyphs.join('').includes('UNIONMASTER'));
  assert.ok(glyphs.join('').includes('SPEAK'));
  assert.equal(avoid.length, 2);
  assert.deepEqual(avoid[1], promptBounds(city, view.width));
  const [badge, speaker] = images;
  assert.ok(badge && speaker);
  images.length = 0;
  directory(ink, view.width, view.height, { ...city, cursor: unionTarget }, frame, art);
  assert.equal(images[1 + routeOrder.indexOf(unionTarget)], speaker);
  images.length = 0;
  hud.draw(ink, view.width, view.height, { ...frame, padMode: true }, { ...house }, signal, art, 'Sit');
  assert.equal(images[0], badge);
  assert.deepEqual(labels.slice(-2), ['A', 'Sit']);
  images.length = glyphs.length = labels.length = 0;
  house.sigil.metal++;
  hud.draw(ink, view.width, view.height, { ...frame, touch: true }, house, signal, art, 'Unionmaster', vendor);
  assert.notEqual(images[0], badge);
  assert.ok(glyphs.join('').includes('TAP'));
  hud.clear();
  city.view = { width: 632, height: 400, ratio: 2 };
  labels.length = opacity.length = 0;
  const boxes = hud.draw(ink, 632, 400, { ...frame, steady: false }, house, signal, art);
  assert.match(labels[0]!, /… \[WAVE\]$/);
  assert.ok(opacity[0] > 0 && opacity[0] < 1);
  assert.equal(boxes.length, 1);
  assert.ok(boxes[0]!.x + boxes[0]!.w < 632);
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
