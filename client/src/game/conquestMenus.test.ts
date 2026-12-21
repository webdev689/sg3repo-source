import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kit } from '../platform/kitSurface.ts';
import { initial, select } from './conquestInput.ts';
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
  const labels: Parameters<Paint['text']>[] = [];
  const images: Parameters<Paint['image']>[] = [];
  const controls = new Map<string, Bounds>();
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
    text: (...args) => labels.push(args),
    image: (...args) => images.push(args),
    planet: skip,
    sun: skip,
    polygon: skip,
    clip: (bounds) => {
      clip = bounds;
    },
    hit: (id, x, y, w, h) => {
      assert.ok(x >= 0 && w > 0 && x + w <= width, id);
      // The backdrop shares dir-close. It must never stand in for a missing header button.
      if (id === 'dir-close' && w === width && h === height) return;
      const bounds = clip ?? { x: 0, y: 0, w: width, h: height };
      if (y >= bounds.y && y + h <= bounds.y + bounds.h) {
        ids.add(id);
        controls.set(id, { x, y, w, h });
      }
    },
  };
  const maximum = drawMenus(ui, state, width, height);
  assert.equal(clip, null);
  return { ids, maximum, labels, images, controls };
}

test('the index highlights the inspected world and marks the actual orbit separately', () => {
  const state = briefing();
  const home = state.at!;
  const world = state.world;
  for (const body of [world, home]) {
    select(state, body);
    const { labels, images, controls } = visible(state);
    for (const item of [world, home]) {
      const label = labels.find(([text]) => text === item.name);
      assert.ok(label);
      assert.equal(label[4], item === body ? kit.gold : kit.text);
      assert.equal(label[5], 'signal');
    }
    assert.ok(labels.some(([text, , , , tint, face]) => text === '3 regions' && tint === kit.muted && face === 'mono'));
    const ship = images.find(([icon]) => icon === 'icon-ship');
    const row = controls.get('dir-world-' + home.id);
    assert.ok(row && ship && ship[2] >= row.y && ship[2] < row.y + row.h);
    assert.equal(ship[5], kit.ice);
  }
});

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
    [500, 280],
    [640, 360],
    [844, 390],
    [768, 1024],
    [1024, 768],
    [1280, 720],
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
          const { ids, labels, images, controls } = visible(state, width, height);
          const close = controls.get('dir-close');
          assert.ok(close && close.w >= 84 && close.h >= 42);
          const title = modal === 'worlds' ? 'WORLD INDEX' : 'MAP KEY';
          assert.ok(
            labels.some(([name, , , , tint, face]) => name === title && face === 'display' && tint === kit.text),
          );
          const inside = (x: number, y: number) =>
            x >= close.x && x < close.x + close.w && y >= close.y && y < close.y + close.h;
          assert.ok(labels.some(([name, x, y, , , face]) => name === 'CLOSE' && face === 'signal' && inside(x, y)));
          assert.ok(images.some(([icon, x, y]) => icon === 'icon-close' && inside(x, y)));
          assert.equal(ids.has('dir-key-Enter'), typing && modal === 'worlds');
          assert.ok(![...ids].some((id) => id.includes('reset') || id.startsWith('orders')));
        }
      }
  }
});
