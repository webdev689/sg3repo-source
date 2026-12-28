import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beginFieldMotion, fieldMotion } from './hudMotion.ts';
import { setFrame, type Ctx, type Frame } from './scene/frame.ts';
import { drawCompass } from './scene/compass.ts';
import { groundLabel } from './scene/draw.ts';
import { drawPrompt } from './scene/prompt.ts';
import { drawOrbitals, orbitalHit, orbitalLayout } from './scene/quickOrbitals.ts';
import { edges, REF_SCREEN } from './scene/screen.ts';
import { touchButtons, touchHud } from './scene/touch.ts';
import { traversalHud } from './scene/traversal.ts';
import { strip } from './scene/strip.ts';

function overlay() {
  const text = new Map<string, number>();
  const positions: number[] = [];
  const art: number[] = [];
  const stack: number[] = [];
  const pen = {
    globalAlpha: 1,
    save: () => {
      stack.push(pen.globalAlpha);
    },
    restore: () => {
      pen.globalAlpha = stack.pop()!;
    },
    fillText: (word: string, x: number) => {
      positions.push(x);
      text.set(word, pen.globalAlpha);
    },
    drawImage: () => {
      art.push(pen.globalAlpha);
    },
    measureText: (word: string) => ({ width: word.length * 6 }),
    createLinearGradient: () => ({ addColorStop() {} }),
  };
  const ctx = new Proxy(pen, {
    get: (obj, key) => obj[key as keyof typeof pen] ?? (() => undefined),
  }) as unknown as Ctx;
  const frame = {
    ctx,
    screen: REF_SCREEN,
    prefs: { steady: false },
    run: { step: 'throw', t: 0, dead: 0, support: { available: [true], cooldown: [0] } },
    profile: {},
  } as unknown as Frame;
  function draw(t: number, paint?: () => void) {
    text.clear();
    positions.length = 0;
    art.length = 0;
    frame.run.t = t;
    setFrame(frame);
    beginFieldMotion(frame);
    paint?.();
    fieldMotion.end();
    assert.equal(stack.length, 0);
    assert.equal(pen.globalAlpha, 1);
  }
  return { frame, ctx, draw, text, art, positions };
}

test('the field compass, timer and prompt ease in, update in place and retire on the codex frame', () => {
  const { ctx, draw, text } = overlay();
  const show = (reading: string) => () => {
    drawCompass(ctx, edges(REF_SCREEN), 0, []);
    strip('HOLD FOR', reading, 0.7);
    drawPrompt(ctx, 'E   Reset breaker', { left: 223, right: 584, top: 365, center: 384, touch: false });
  };
  const visible = (alpha: number) => {
    for (const key of ['N', 'HOLD FOR', 'Reset breaker']) assert.equal(text.get(key), alpha);
  };
  draw(1, show('5 S'));
  visible(0.25);
  draw(1.2, show('4 S'));
  visible(1);
  assert.equal(text.get('4 S'), 1);
  assert.ok(!text.has('5 S'));
  draw(1.23);
  const fading = text.get('4 S')!;
  assert.ok(fading > 0 && fading < 1);
  visible(fading);
  draw(1.34);
  assert.equal(text.size, 0);
});

test('an orbital row stops accepting taps before its exit finishes and a rapid reversal keeps one row', () => {
  for (const mode of ['touch', 'keys', 'pad'] as const) {
    const { ctx, frame, draw, art } = overlay();
    const { run, profile } = frame;
    const edge = edges(frame.screen);
    const touch = mode === 'touch';
    const at = orbitalLayout(edge, touch, [1]);
    const list = (open: boolean) => () => {
      drawOrbitals(ctx, { glyphs: {} }, run, profile, edge, mode, open, {} as OffscreenCanvas);
      const slot = orbitalHit({ ...run, profile }, edge, at.left + 30, at.top + at.height + 12, touch, open);
      assert.equal(slot, open ? 1 : null);
    };
    draw(0, list(true));
    assert.deepEqual(art, [0.25]);
    draw(0.2, list(true));
    assert.deepEqual(art, [1]);
    draw(0.23, list(false));
    const closing = art[0]!;
    assert.ok(closing > 0 && closing < 1);
    draw(0.24, list(true));
    assert.deepEqual(art, [closing]);
    frame.prefs.steady = true;
    draw(0.25, list(false));
    assert.deepEqual(art, []);
    draw(0.26, list(true));
    assert.deepEqual(art, [1]);
  }
});

test('a changed safe area and a frozen final frame discard the old labels', () => {
  const { frame, draw, text } = overlay();
  const show = () => strip('HOLD FOR', '5 S', 0.5);
  draw(2, show);
  frame.screen = { ...REF_SCREEN, safe: [1, 4, 3, 8] };
  draw(2.02);
  assert.equal(text.size, 0);
  draw(2.03, show);
  frame.run.dead = 1;
  draw(2.04);
  assert.equal(text.size, 0);
});

test('touch controls replace a shared action in place and retire only its ink when the action leaves', () => {
  const { frame, draw, text } = overlay();
  frame.touchMode = true;
  frame.touches = new Map();
  Object.assign(frame.run, { p: {}, ammo: {}, ordnance: 'ready' });
  const support = frame.run.support!;
  Object.assign(support, { selected: 1 });
  draw(1, touchHud);
  assert.equal(text.get('CAST'), 0.25);
  draw(1.2, touchHud);
  assert.equal(text.get('CAST'), 1);
  Object.assign(support, { selected: 0, crate: { near: true } });
  draw(1.21, touchHud);
  assert.equal(text.get('USE'), 1);
  assert.ok(!text.has('CAST'));
  Object.assign(support, { crate: null });
  draw(1.24, touchHud);
  assert.ok(!touchButtons().some(([name]) => name === 'USE'));
  assert.ok(text.get('USE')! > 0 && text.get('USE')! < 1);
  draw(1.4, touchHud);
  assert.ok(!text.has('USE'));
  assert.equal(text.get('JUMP'), 1);
});

test('a vehicle name follows the camera while fading and never lingers after leaving the view', () => {
  const { draw, text, positions } = overlay();
  const label = (x: number, shown: boolean) => () => groundLabel('vehicle', 'Panther', x, 160, shown);
  draw(1, label(220, true));
  assert.equal(text.get('Panther'), 0.25);
  draw(1.2, label(240, true));
  assert.equal(text.get('Panther'), 1);
  draw(1.23, label(320, false));
  assert.ok(text.get('Panther')! > 0 && text.get('Panther')! < 1);
  assert.deepEqual(positions, [321]);
  draw(1.24);
  assert.deepEqual(positions, []);
  draw(1.25, label(150, true));
  assert.equal(text.get('Panther'), 0.25);
});

test('returning USE to the CAST position leaves no second painted target', () => {
  const { frame, draw, positions } = overlay();
  frame.touchMode = true;
  frame.touches = new Map();
  Object.assign(frame.run, { step: 'pad', p: {}, ammo: {}, ordnance: 'ready' });
  const support = frame.run.support!;
  Object.assign(support, { selected: 3, crate: { near: true } });
  draw(0, touchHud);
  draw(0.2, touchHud);
  assert.deepEqual(
    positions,
    touchButtons().map((b) => b[1]),
  );
  assert.ok(touchButtons().some(([name]) => name === 'CAST'));
  Object.assign(support, { selected: 0 });
  draw(0.22, touchHud);
  assert.deepEqual(
    positions,
    touchButtons().map((b) => b[1]),
  );
});

test('closing orbital rows stay behind subsequent captions and clear on a frozen pause frame', () => {
  const { frame, ctx, draw, art } = overlay();
  const list = (open: boolean) =>
    drawOrbitals(
      ctx,
      { glyphs: {} },
      frame.run,
      frame.profile,
      edges(frame.screen),
      'touch',
      open,
      {} as OffscreenCanvas,
    );
  draw(0, () => list(true));
  draw(0.2, () => list(true));
  draw(0.22, () => {
    list(false);
    // The radio caption can now occupy the whole width up to the Pause button.
    assert.equal(art.length, 1);
  });
  assert.equal(art.length, 1);
  draw(0.23, () => list(true));
  frame.run.paused = true;
  draw(0.23, () => list(false));
  assert.deepEqual(art, []);
});

test('a relay behind the camera cannot finish its entrance until projected into view', () => {
  const { frame, draw, text } = overlay();
  let depth = -1;
  Object.assign(frame.run, { step: 'breach', p: { x: 0, z: 196, motion: {} }, aim: 0, sites: [] });
  frame.g = { project: () => ({ depth, x: 340, y: 200 }) } as unknown as Frame['g'];
  draw(1, traversalHud);
  draw(1.25, traversalHud);
  assert.equal(text.size, 0);
  depth = 6;
  draw(1.27, traversalHud);
  assert.equal(text.get('BOOST RELAY  9 M'), 0.25);
  draw(1.5, traversalHud);
  assert.equal(text.get('BOOST RELAY  9 M'), 1);
  depth = -1;
  draw(1.52, traversalHud);
  assert.equal(text.size, 0);
});
