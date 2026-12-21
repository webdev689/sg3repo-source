import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initial } from './conquestInput.ts';
import { drawMenus } from './conquestMenus.ts';
import type { Bounds, ChartState, Paint, World } from './conquestTypes.ts';

function briefing(): ChartState {
  const faction = { id: 'crimson', short: 'Crimson', name: 'Crimson Foundry', color: '#ff7461' };
  const sector = { id: 'haven', name: 'Haven Reach', brief: '' };
  const system = { id: 'vesper', name: 'Vesper', brief: '', palette: 0, sector: sector.id };
  const world: World = {
    id: 'nacre',
    name: 'Nacre',
    seed: 2,
    kind: 'ocean',
    system: system.id,
    ring: false,
    brief: '',
    regions: Array.from({ length: 3 }, (_entry, index) => ({
      id: String(index),
      name: index ? 'Gannet Sound' : 'Breakwater',
      lon: 0,
      lat: 0,
    })),
  };
  const hub = { ...world, id: 'raum', name: 'Raum', regions: [] };
  const state = initial(
    { worlds: [world, hub], factions: [faction], sectors: [sector], systems: [system] },
    { hub: hub.id, sectors: [] },
  );
  state.modal = 'worlds';
  return state;
}

// Count a control only when its entire rectangle fits in the visible part of the sheet.
function visible(state: ChartState, width = 1280, height = 720) {
  const ids = new Set<string>();
  let clip: Bounds | null = null;
  const skip = () => undefined;
  const ui: Paint = {
    width: (value, size) => value.length * size * 0.6,
    rect: skip,
    gradient: skip,
    line: skip,
    triangle: skip,
    circle: skip,
    glow: skip,
    text: skip,
    image: skip,
    planet: skip,
    sun: skip,
    polygon: skip,
    clip: (bounds) => {
      clip = bounds;
    },
    hit: (id, x, y, w, h) => {
      assert.ok(x >= 0 && w > 0 && x + w <= width, id);
      const bounds = clip ?? { x: 0, y: 0, w: width, h: height };
      if (y >= bounds.y && y + h <= bounds.y + bounds.h) ids.add(id);
    },
  };
  const maximum = drawMenus(ui, state, width, height);
  assert.equal(clip, null);
  return { ids, maximum };
}

test('The index matches systems, worlds and region names, without preview progress or actions', () => {
  const state = briefing();
  state.filter = 'haven';
  assert.ok(visible(state).ids.has('dir-world-raum'));
  state.query = 'Vesper break';
  assert.ok(visible(state).ids.has('dir-world-nacre'));
  assert.ok(!visible(state).ids.has('dir-world-raum'));
  state.filter = 'ash-march';
  assert.ok(visible(state).ids.has('dir-clear'));
  assert.ok(!visible(state).ids.has('dir-world-nacre'));
});
test('The index and map key stay dismissible above their scroll areas and touch keyboard', () => {
  for (const [width, height] of [
    [320, 568],
    [640, 360],
    [844, 390],
    [768, 1024],
    [1440, 900],
    [1920, 810],
  ] as const) {
    const state = briefing();
    for (const modal of ['worlds', 'guide'] as const)
      for (const typing of [false, true]) {
        state.modal = modal;
        state.searchKeys = typing;
        const { maximum } = visible(state, width, height);
        for (const offset of [0, maximum]) {
          state.scroll = offset;
          const { ids } = visible(state, width, height);
          assert.ok(ids.has('dir-close'));
          assert.equal(ids.has('dir-key-Enter'), typing && modal === 'worlds');
          assert.ok(![...ids].some((id) => id.includes('reset') || id.startsWith('orders')));
        }
      }
  }
});
