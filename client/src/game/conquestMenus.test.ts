import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kit } from '../platform/kitSurface.ts';
import { initial, select } from './conquestInput.ts';
import { layout } from './conquestBars.ts';
import { drawMenus } from './conquestMenus.ts';
import type { Bounds, ChartState, Paint, World } from './conquestTypes.ts';
import { relayLead } from '../../../shared/war/fleet.ts';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';

function briefing(): ChartState {
  const faction = { id: 'crimson', short: 'Crimson', name: 'Crimson Foundry', color: '#ff7461' };
  const sector = { id: 'haven', name: 'Haven Reach' };
  const system = { id: 'vesper', name: 'Vesper', palette: 0, sector: sector.id };
  const world: World = {
    id: 'nacre',
    name: 'Nacre',
    seed: 2,
    kind: 'ocean',
    system: system.id,
    ring: false,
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
      // The directory can never swallow the chart or the instruments above it.
      const box = layout(width, height).brief;
      if (id === 'menu-panel') {
        assert.equal(y, box.y);
        assert.equal(h, box.h);
        if (!state.searchKeys || state.modal !== 'worlds') assert.equal(x, box.x);
      }
      if (id === 'dir-close') assert.ok(y >= box.y && h <= box.h);
      const bounds = clip ?? { x: 0, y: 0, w: width, h: height };
      if (y >= bounds.y && y + h <= bounds.y + bounds.h) {
        controls.set(id, { x, y, w, h });
      }
    },
  };
  const maximum = drawMenus(ui, state, width, height);
  assert.equal(clip, null);
  return { maximum, labels, images, controls };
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
  assert.ok(visible(state).controls.has('dir-world-raum'));
  state.query = 'Vesper break';
  assert.ok(visible(state).controls.has('dir-world-nacre'));
  assert.ok(!visible(state).controls.has('dir-world-raum'));
  state.filter = 'ash-march';
  assert.ok(visible(state).controls.has('dir-clear'));
  assert.ok(!visible(state).controls.has('dir-world-nacre'));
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
          const { labels, images, controls } = visible(state, width, height);
          const close = controls.get('dir-close');
          assert.ok(close && close.w >= 84 && close.h >= 42);
          const title = modal === 'worlds' ? 'PLANETS' : 'MAP KEY';
          assert.ok(
            labels.some(([name, , , , tint, face]) => name === title && face === 'display' && tint === kit.text),
          );
          const inside = (x: number, y: number) =>
            x >= close.x && x < close.x + close.w && y >= close.y && y < close.y + close.h;
          assert.ok(labels.some(([name, x, y, , , face]) => name === 'CLOSE' && face === 'signal' && inside(x, y)));
          assert.ok(images.some(([icon, x, y]) => icon === 'icon-close' && inside(x, y)));
          assert.equal(controls.has('dir-key-Enter'), typing && modal === 'worlds');
          assert.ok(![...controls.keys()].some((id) => id.includes('reset') || id.startsWith('orders')));
        }
      }
  }
});

test('the map key lists the keys for whoever has them, and not on a touch screen', () => {
  const state = briefing();
  state.modal = 'guide';
  const words = () => visible(state).labels.map(([text]) => text);
  assert.ok(words().includes('Turn the map') && words().includes('CONTROLS'));
  state.touched = true;
  assert.ok(!words().includes('Turn the map') && !words().includes('CONTROLS'));
});

test('the map key gives a fleet battle to the better rate of marks, as the rules do', () => {
  assert.ok(relayLead(2, 3, 1, 1) < 0 && relayLead(2, 2, 0, 0) === 0);
  const state = briefing();
  state.modal = 'guide';
  state.theater = { war: warWith(), hour: HOUR_NOW, pledge: 'Crimson' };
  const said = visible(state)
    .labels.map(([text]) => text)
    .join(' ');
  assert.match(said, /The side with more marks per successful extraction wins\./);
  assert.match(said, /Equal rates draw\. A side that never extracts also draws\./);
});

test('the war report shows every front, which way it leads and how long is left, and what has happened', () => {
  for (const [width, height] of [
    [320, 568],
    [844, 390],
    [1280, 720],
  ] as const) {
    const state = briefing();
    state.world.regions = [{ id: 'nacre/east-pier', name: 'East Pier', lon: 0, lat: 0 }];
    const war = warWith(
      { region: 'nacre/east-pier', attacker: 'Dorset', defender: 'Crimson', ends: HOUR_NOW + 3 },
      { region: 'rusk/last-bore', attacker: 'Lattice', defender: 'Dorset' },
    );
    const news = [
      { at: HOUR_NOW - 5, what: 'took', place: 'nacre/east-pier', by: 'Crimson', from: 'Lattice' },
    ] as const;
    state.theater = { war: { ...war, news }, hour: HOUR_NOW, pledge: 'Crimson' };
    state.modal = 'war';
    const { controls, labels } = visible(state, width, height);
    const words = labels.map(([text]) => text);
    for (const id of ['dir-close', 'dir-all', 'dir-log', 'dir-front-nacre/east-pier']) assert.ok(controls.has(id), id);
    for (const text of ['East Pier, Nacre', 'Dorset attacks Crimson', 'You defend', '3h 0m left'])
      assert.ok(words.includes(text), text);
    state.filter = 'log';
    const log = visible(state, width, height).labels.map(([text]) => text);
    assert.ok(log.includes('Crimson took East Pier on Nacre from the Lattice.') && log.includes('5h ago'));
    state.modal = 'worlds';
    state.filter = 'all';
    assert.ok(visible(state, width, height).labels.some(([text]) => text === 'Contested'));
  }
});
