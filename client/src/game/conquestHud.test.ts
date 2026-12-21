import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ChartPaint } from './conquestPaint.ts';
import { briefScrollMax, drawHud, layout } from './conquestHud.ts';
import type { ChartState, World } from './conquestTypes.ts';

const screens = [
  [320, 568],
  [412, 854],
  [500, 280],
  [568, 320],
  [844, 390],
  [768, 1024],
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

test('the chart, briefing and fixed action remain reachable in every camera and layout', () => {
  const state = briefing();
  // A single 0.6em missing-glyph cell keeps this input test independent of the staged font atlas.
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] }, state.data);
  for (const [width, height] of screens) {
    const { brief, stage } = layout(width, height);
    const render = () => {
      paint.begin({ width, height, ratio: 1 }, stage, 0);
      drawHud(paint, state, width, height);
      return paint.pick(brief.x + brief.w * 0.72, height - 40);
    };
    state.level = 0;
    assert.equal(render(), 'open-system');
    assert.equal(paint.pick(stage.w * 0.5, stage.y + 26), 'layer-power');
    assert.equal(paint.pick(stage.w - 30, stage.y + stage.h - 25), 'zoom-in');
    state.level = 1;
    assert.equal(render(), 'open-system');
    assert.equal(paint.pick(30, stage.y + 26), 'up');
    state.level = 2;
    assert.equal(render(), 'inspect');
    state.level = 3;
    const last = briefScrollMax(paint, state, width, height);
    const seen = new Set<string>();
    for (let offset = 0; offset < last + 18; offset += 18) {
      state.scroll = Math.min(last, offset);
      assert.equal(render(), 'return');
      for (let y = brief.y; y < height; y += 8) seen.add(paint.pick(brief.x + brief.w * 0.72, y));
    }
    for (let site = 0; site < 7; site++) assert.ok(seen.has('site-' + site), width + 'x' + height + ' site ' + site);
    state.scroll = 0;
  }
});

test('an orbit over the protected hub offers a return to the chart, never deployment', () => {
  const state = briefing();
  state.level = 3;
  state.world = state.at!;
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] }, state.data);
  const { stage } = layout(390, 844);
  paint.begin({ width: 390, height: 844, ratio: 1 }, stage, 0);
  drawHud(paint, state, 390, 844);
  assert.equal(paint.pick(195, 811), 'return');
});
