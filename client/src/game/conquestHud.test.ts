import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kit } from '../platform/kitSurface.ts';
import { ChartPaint } from './conquestPaint.ts';
import { briefScrollMax, drawHud, layout } from './conquestHud.ts';
import type { ChartState, Face, Paint, World } from './conquestTypes.ts';

const screens = [
  [320, 568],
  [412, 854],
  [500, 280],
  [568, 320],
  [640, 360],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [1024, 1366],
  [1280, 720],
  [1440, 900],
  [1920, 810],
] as const;

function briefing() {
  const faction = { id: 'crimson', short: 'Crimson', name: 'Crimson Foundry', color: '#ff7461' };
  const system = { id: 'vesper', sector: 'haven', name: 'Vesper', palette: 0, brief: '' };
  const sector = { id: 'haven', name: 'Haven Reach', brief: '' };
  const world: World = {
    id: 'nacre',
    name: 'Nacre',
    kind: 'ocean',
    brief: 'One more region will put your faction in control.',
    seed: 3,
    ring: false,
    system: 'vesper',
    regions: Array.from({ length: 7 }, (_value, index) => ({
      id: String(index),
      name: 'Landing ' + index,
      lon: 0,
      lat: 0,
    })),
  };
  const hub = { ...world, name: 'Raum', id: 'raum', regions: [] };
  const state: Partial<ChartState> = {
    data: { worlds: [world, hub], systems: [system], sectors: [sector], factions: [faction] },
    world,
    at: hub,
    system,
    sector,
    site: 3,
    level: 0,
    layer: 'terrain',
    time: 0,
    zoom: 1,
    scroll: 0,
  };
  return state as ChartState;
}

function chart(state: ChartState) {
  // A single 0.6em missing-glyph cell keeps this input test independent of the staged font atlas.
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] }, state.data);
  const labels: Parameters<Paint['text']>[] = [];
  const text = paint.text.bind(paint);
  paint.text = (...args) => {
    labels.push(args);
    text(...args);
  };
  return { paint, labels };
}

test('the chart, briefing and fixed action remain reachable in every camera and layout', () => {
  const state = briefing();
  const { paint, labels } = chart(state);
  for (const [width, height] of screens) {
    const { brief, stage } = layout(width, height);
    const render = (title: string, id: string) => {
      labels.length = 0;
      paint.begin({ width, height, ratio: 1 }, stage, 0);
      drawHud(paint, state, width, height);
      const label = labels.find(([name, , , , tint]) => name === title && tint === kit.actionText);
      assert.ok(label, title);
      const [, x, y, size, , face, , limit = Infinity] = label;
      assert.equal(face, 'signal');
      const end = x + Math.min(limit, paint.width(title, size, face));
      assert.ok(end > x && y - size / 2 >= brief.y && y + size / 2 <= height);
      assert.equal(paint.pick(x, y), id);
      assert.equal(paint.pick(end - 1, y), id);
      assert.equal(paint.pick(brief.x + brief.w * 0.72, height - 40), id);
    };
    state.level = 0;
    render('EXPLORE VESPER', 'open-system');
    assert.equal(paint.pick(24, stage.y / 2), 'bridge');
    assert.equal(paint.pick(width - 32, stage.y / 2), 'index');
    assert.equal(paint.pick(stage.w * 0.5, stage.y + 26), 'layer-power');
    assert.equal(paint.pick(stage.w - 30, stage.y + stage.h - 25), 'zoom-in');
    state.level = 1;
    render('EXPLORE VESPER', 'open-system');
    assert.equal(paint.pick(30, stage.y + 26), 'up');
    state.level = 2;
    render('INSPECT NACRE', 'inspect');
    state.level = 3;
    const last = briefScrollMax(paint, state, width, height);
    const seen = new Set<string>();
    for (let offset = 0; offset < last + 18; offset += 18) {
      state.scroll = Math.min(last, offset);
      render('RETURN TO CHART', 'return');
      for (let y = brief.y; y < height; y += 8) seen.add(paint.pick(brief.x + brief.w * 0.72, y));
    }
    for (let site = 0; site < 7; site++) assert.ok(seen.has('site-' + site), width + 'x' + height + ' site ' + site);
    state.scroll = 0;
  }
});

test('the kit distinguishes active tabs and landing sites from unknown region control', () => {
  const state = briefing();
  const { paint, labels } = chart(state);
  const gradients: Parameters<Paint['gradient']>[] = [];
  paint.gradient = (...args) => gradients.push(args);
  const { stage, brief } = layout(1280, 720);
  function draw() {
    labels.length = gradients.length = 0;
    paint.begin({ width: 1280, height: 720, ratio: 1 }, stage, 0);
    drawHud(paint, state, 1280, 720);
  }
  function label(value: string, face: Face, color: string) {
    const match = labels.find(([text, , , , ink, font]) => text === value && ink === color && font === face);
    assert.ok(match, value);
    return match[2];
  }
  draw();
  label('FRONTS', 'display', kit.tabText);
  label('BRIDGE', 'signal', kit.resumeText);
  state.layer = 'power';
  draw();
  label('CONTROL', 'display', kit.tabText);
  label('FRONTS', 'display', kit.muted);

  state.level = 3;
  for (const site of [0, 1]) {
    state.site = site;
    draw();
    label('Landing ' + site, 'signal', kit.gold);
    label('Landing ' + (1 - site), 'signal', kit.text);
    label('4 of 7 to hold', 'mono', kit.muted);
    label('CONTROL UNAVAILABLE', 'mono', kit.muted);
    const top = label('REGION CONTROL', 'display', kit.text);
    const bottom = label('Crimson', 'signal', kit.text);
    const bars = gradients.filter(([x, y]) => x >= brief.x && y > top && y < bottom);
    assert.equal(bars.length, state.world.regions.length);
    assert.equal(new Set(bars.map(([, , , , a, b]) => a + b)).size, 1);
  }
});

test('an orbit over the protected hub offers a return to the chart, never deployment', () => {
  const state = briefing();
  state.level = 3;
  state.world = state.at!;
  const { paint } = chart(state);
  const { stage } = layout(390, 844);
  paint.begin({ width: 390, height: 844, ratio: 1 }, stage, 0);
  drawHud(paint, state, 390, 844);
  assert.equal(paint.pick(195, 811), 'return');
});
