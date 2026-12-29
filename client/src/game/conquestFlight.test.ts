import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConquestPass } from '../gpu/conquestPass.ts';
import { ChartFlight, screenBounds } from './conquestFlight.ts';
import { projection } from './conquestDisplay.ts';
import { ChartMotion, zoomStep } from './conquestMotion.ts';
import { kit } from './conquestSurface.ts';
import { ChartPaint } from './conquestPaint.ts';
import { chart } from './conquestJourneyForTests.ts';
import { tableAnchor } from './conquestTable.ts';
import { drawOrbit, orbitAnchor } from './conquestOrbit.ts';
import { plot } from './conquestHud.ts';
import type { ChartState } from './conquestTypes.ts';

const width = 1280,
  height = 720;
type Depth = ChartState['level'];
const near = (a: number, b: number, limit = 0.0001) => assert.ok(Math.abs(a - b) < limit, a + ' should approach ' + b);

function camera() {
  const { state } = chart();
  state.at = state.world;
  const flight = new ChartFlight();
  const visit = (level: Depth, time: number, present = true) =>
    flight.frame({ ...state, level, time }, width, height, false, present);
  const anchor = (level: Depth, time: number) => {
    const view = { ...state, level, time };
    const body = (level < 2 ? tableAnchor : orbitAnchor)(view, plot(view, width, height), view.world);
    assert.ok(body);
    return { x: body.x + body.w / 2, y: body.y + body.h / 2, radius: body.w / 2 };
  };
  return { visit, anchor, flight, state };
}

test('every adjacent and direct flight begins and ends on the displayed disc in both directions', () => {
  for (const first of [0, 1, 2, 3] as const)
    for (const last of [0, 1, 2, 3] as const) {
      if (first === last) continue;
      const { visit, anchor } = camera();
      const duration = (first === 3 || last === 3 ? 0.54 : 0.44) + 0.038 * (Math.abs(last - first) - 1);
      assert.equal(visit(first, 0), undefined);
      const start = anchor(first, 0);
      const source = visit(last, 0.1);
      assert.ok(source);
      const origin = source.layers.at(-1)?.lens.globe;
      assert.ok(origin);
      near(start.x, origin.x);
      near(start.y, origin.y);
      near(start.radius, origin.radius);
      assert.ok(source.layers.every((layer) => !layer.lens.active));
      const middle = visit(last, 0.1 + duration * 0.5);
      assert.ok(middle);
      const a = middle.layers[0]?.lens.globe,
        b = middle.layers.at(-1)?.lens.globe;
      assert.ok(a && b);
      near(a.x, b.x);
      near(a.y, b.y);
      near(a.lon, b.lon);
      near(a.lat, b.lat);
      near(a.radius, Math.sqrt(start.radius * anchor(last, 0.1 + duration * 0.5).radius));
      near(middle.sky.orbit, first === 3 || last === 3 ? 0.5 : 0);
      near(middle.sky.sector, first === 0 || last === 0 ? 0.5 : 1);
      const finalTime = 0.1 + duration - 0.000001;
      const end = anchor(last, finalTime);
      const destination = visit(last, finalTime);
      assert.ok(destination);
      const lens = destination.layers.at(-1)?.lens;
      assert.ok(lens?.globe && lens.active);
      near(lens.globe.x, end.x);
      near(lens.globe.y, end.y);
      near(lens.globe.radius, end.radius);
      near(lens.x, 0);
      near(lens.y, 0);
      near(lens.scale, 1);
      assert.equal(visit(last, finalTime + 0.001), undefined);
    }
});

test('the landing grid and its rotating surface share a coordinate frame, even through a longitude wrap', () => {
  const { state, visit, anchor } = camera();
  state.lon = -Math.PI + 0.03;
  state.lat = 0.53;
  visit(2, 35);
  visit(3, 35.01);
  for (const time of [35.12, 35.25, 35.39, 35.51]) {
    const surface = visit(3, time)?.layers.at(-1);
    assert.ok(surface?.lens.globe);
    const { lens, view } = surface,
      globe = lens.globe;
    assert.ok(globe);
    const mark = anchor(3, time);
    near(mark.x * lens.scale + lens.x, globe.x);
    near(mark.y * lens.scale + lens.y, globe.y);
    near(mark.radius * lens.scale, globe.radius);
    near(view.lat, globe.lat);
    near(view.lon, globe.lon);
    assert.ok(Math.cos(globe.lon) < -0.75);
  }
});

test('rapid reversals start at the presented pose and keep the number of fields bounded', () => {
  const { visit } = camera();
  visit(2, 0);
  visit(3, 0.1);
  let time = 0.356;
  let first: Depth = 3;
  for (let i = 0; i < 25; i++) {
    const shown = visit(first, time);
    const a = shown?.layers.at(-1)?.lens.globe;
    assert.ok(a);
    first = first === 3 ? 2 : 3;
    const next = visit(first, time);
    const b = next?.layers.at(-1)?.lens.globe;
    assert.ok(next && b);
    near(a.x, b.x);
    near(a.y, b.y);
    near(a.radius, b.radius);
    near(a.lon, b.lon);
    assert.ok(next.layers.length <= 3);
    assert.ok(next.layers.every(({ lens }) => lens.opacity >= 0 && lens.opacity <= 1));
    time += 0.068;
  }
  assert.equal(visit(first, time + 1), undefined);
});

test('preparing targets cannot start a flight or erase the last displayed pose', () => {
  const { visit } = camera();
  visit(0, 0);
  visit(1, 0.12, false);
  assert.equal(visit(0, 0.15), undefined);
  visit(2, 0.23, false);
  const shown = visit(2, 0.31);
  assert.equal(shown?.progress, 0);
  const before = visit(2, 0.48);
  visit(3, 0.52, false);
  const current = visit(2, 0.55);
  assert.ok(before && current && current.progress > before.progress);
});

test('viewport changes, reduced motion, reports and clock resets settle the chart immediately', () => {
  for (const action of ['resize', 'reduce', 'report', 'clock']) {
    const { visit, flight, state } = camera();
    visit(1, 1);
    visit(2, 1.1);
    const time = action === 'clock' ? 0 : 1.2;
    const w = action === 'resize' ? 390 : width;
    const next = { ...state, level: 2 as const, time, details: action === 'report' };
    assert.equal(flight.frame(next, w, height, action === 'reduce', true), undefined);
    assert.equal(flight.frame({ ...next, time: time + 0.01, details: false }, w, height, false, true), undefined);
  }
});

test('a moving plane transforms polygon and rectangle picks, leaves outgoing fields inert and restores the HUD', () => {
  const { state } = chart();
  const paint = new ChartPaint({}, state.data);
  paint.begin({ width, height, ratio: 1 }, { x: 0, y: 0, w: width, h: height }, 0, false);
  const lens = { x: 300, y: 50, scale: 2, opacity: 0.8, active: true };
  paint.plane(lens, () => {
    paint.polygon('sector', [
      [0, 0],
      [120, 0],
      [120, 100],
      [0, 100],
    ]);
    paint.hit('body', 10, 10, 16, 16);
    paint.plane({ ...lens, active: false }, () => paint.hit('hidden', 0, 0, 120, 100));
    paint.hit('second', 40, 20, 10, 10);
  });
  paint.hit('hud', 0, 0, 10, 10);
  assert.equal(paint.pick(18, 18), '');
  assert.equal(paint.pick(5, 5), 'hud');
  assert.equal(paint.pick(329, 83), 'body');
  assert.equal(paint.pick(385, 93), 'second');
  assert.equal(paint.pick(450, 110), 'sector');
  assert.equal(paint.pick(541, 110), '');
});

test('safe areas, opacity and transform are applied once in the real GPU vertex stream', () => {
  const { state } = chart();
  const paint = new ChartPaint({}, state.data);
  paint.begin({ width, height, ratio: 1, safe: [10, 0, 0, 7] }, { x: 0, y: 0, w: width - 7, h: height - 10 }, 0, false);
  paint.plane({ x: 40, y: 20, scale: 2, opacity: 0.5, active: true }, () => paint.rect(2, 4, 10, 30, '#ffffff80'));
  let checked = false;
  const pass: Pick<ConquestPass, 'draw'> = {
    draw(_texture, _size, values, count) {
      const bits = new Uint32Array(values.buffer);
      assert.equal(count, 6);
      near(values[0]!, 51);
      near(values[1]!, 38);
      assert.equal(bits[4]! >>> 24, 64);
      checked = true;
    },
  };
  paint.submit(pass as ConquestPass, {} as GPUTexture);
  assert.ok(checked);
});

test('rapid wheel steps and a changed pivot inherit the visible zoom and pan', () => {
  const { state } = chart();
  const motion = new ChartMotion();
  const show = (time: number) => motion.view({ ...state, time }, false, width, height);
  show(0);
  zoomStep(state, 1);
  near(show(0.1).zoom, 1);
  const first = show(0.18);
  assert.ok(first.zoom > 1 && first.zoom < 1.23);
  zoomStep(state, 1);
  near(show(0.18).zoom, first.zoom);
  near(show(0.4).zoom, 1.46);
  state.level = 2;
  state.panX = 37;
  state.panY = -25;
  const prior = show(0.41);
  const target = state.data.worlds.find((world) => world.id === 'tern')!;
  state.world = target;
  state.zoomTarget = target.id;
  const next = show(0.42);
  const box = plot(next, width, height);
  const old = orbitAnchor(prior, box, target)!,
    start = orbitAnchor(next, box, target)!;
  near(old.x, start.x, 1.01);
  near(old.y, start.y, 1.01);
  near(show(0.7).panX, 37);
});

test('a reversal inherits the displayed label without reactivating its commands', () => {
  const { state } = chart();
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] }, state.data);
  const draw = (level: Depth, opacity: number, progress: number, old?: ReturnType<typeof projection>) => {
    paint.begin({ width, height, ratio: 1 }, { x: 0, y: 0, w: width, h: height }, 0, false);
    return projection(paint, { ...state, level }, width, height, undefined, opacity, progress, old);
  };
  const first = draw(0, 1, 1);
  const inFlight = draw(1, 0, 0.22, first);
  assert.ok(inFlight.heading > 0 && inFlight.heading < 1);
  const retreat = draw(0, 0, 0, inFlight);
  near(retreat.heading, inFlight.heading);
  near(retreat.label, inFlight.label);
  assert.equal(paint.pick(70, 37), '');
  const changed = draw(1, 0.81, 0.76, first);
  const interrupted = draw(0, 0, 0, changed);
  near(interrupted.label, changed.label);
  assert.equal(interrupted.view.level, 1);
});

test('galaxy and sector highlights hand over exactly once with a continuously visible world', () => {
  for (const [first, last] of [
    [0, 1],
    [1, 0],
  ] as const) {
    const { visit } = camera();
    visit(first, 0);
    for (let i = 0; i < 100; i++) {
      const frame = visit(last, 0.1 + (0.44 * i) / 100);
      assert.ok(frame);
      const visible = frame.layers.filter(({ lens }) => lens.opacity > 0);
      assert.ok(visible.length <= 1);
      if (visible.length) assert.equal(visible[0]!.view.level, i < 49 ? first : last);
      assert.ok(frame.layers.some(({ lens }) => (lens.globe?.opacity ?? 0) > 0.85));
    }
  }
});

test('the returning system reticle, caption and hit area follow a disc larger than the surrounding field', () => {
  const { visit, state } = camera();
  state.zoom = 2.38;
  visit(3, 0);
  state.zoom = 1;
  visit(2, 0.1);
  const layer = visit(2, 0.44)?.layers.at(-1);
  assert.ok(layer);
  const { view, lens } = layer;
  const { globe } = lens;
  assert.ok(globe && lens.active);
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] }, state.data);
  const box = plot(view, width, height);
  const original = orbitAnchor(view, box, state.world)!;
  assert.ok(globe.radius > original.w * 0.5 * lens.scale + 15);
  paint.begin({ width, height, ratio: 1 }, box, 0, false);
  const focus = paint.plane(lens, () => {
    assert.equal(paint.disc(state.data.worlds[0]!, 15), 15);
    return drawOrbit(paint, view, box);
  });
  const projected = screenBounds(focus, lens);
  assert.ok(projected);
  near(projected.x + projected.w / 2, globe.x);
  near(projected.y + projected.h / 2, globe.y);
  near(projected.w, globe.radius * 2);
  near(projected.h, globe.radius * 2);
  assert.equal(paint.pick(globe.x + globe.radius - 1, globe.y), 'planet-' + state.world.id);
  assert.equal(paint.disc(state.world, 15), 15);
});

test('only the visible world can receive a leader line from a chart caption', () => {
  class Guide extends ChartPaint {
    lines: number[][] = [];
    override line(...args: Parameters<ChartPaint['line']>) {
      if (args[4] === kit.gold + '66') this.lines.push([args[2], args[3]]);
      super.line(...args);
    }
  }
  const { state } = chart();
  const paint = new Guide({ 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] }, state.data);
  paint.begin({ width, height, ratio: 1 }, plot(state, width, height), 0, false);
  const previous = projection(paint, state, width, height, { x: 480, y: 260, w: 40, h: 40 });
  assert.deepEqual(paint.lines, [[529, 280]]);
  paint.lines = [];
  projection(paint, { ...state, level: 1 }, width, height, undefined, 0, 0.2, previous);
  assert.deepEqual(paint.lines, []);
  const focus = screenBounds(
    { x: 480, y: 260, w: 40, h: 40 },
    { x: -100, y: 30, scale: 1.5, active: true, opacity: 0.9 },
  );
  projection(paint, { ...state, level: 1 }, width, height, focus, 0.9, 0.8, previous);
  assert.deepEqual(paint.lines, [[689, 450]]);
});
