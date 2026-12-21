import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layout } from './conquestBars.ts';
import { ChartPaint } from './conquestPaint.ts';
import { camera, geometry, type Fan, type Tile } from './conquestProjection.ts';
import { drawTable } from './conquestTable.ts';
import type { ChartState, World, XY } from './conquestTypes.ts';

// One band steps inward at zero degrees. A convex hull would expose a false target.
const tile: Tile = {
  worldId: 'outpost',
  band: 1,
  anchor: [0, 0.46],
  boundary: [
    [-40, 0.3],
    [40, 0.3],
    [40, 0.6],
    [0, 0.6],
    [0, 0.8],
    [-40, 0.8],
  ],
};
const fan: Fan = { id: 'front', centerDegrees: 90, territories: [tile] };
const world: World = {
  id: tile.worldId,
  name: 'Outpost',
  seed: 4,
  kind: 'frost',
  system: 'one',
  ring: false,
  brief: '',
  regions: Array.from({ length: 3 }, (_entry, index) => ({
    id: String(index),
    name: 'Post',
    lon: 0,
    lat: 0,
  })),
};
const home: World = { ...world, id: 'hub', name: 'Home', regions: [] };
const sector = { id: fan.id, name: 'Reach', brief: '' };
const faction = { id: 'red', name: 'Red', short: 'Red', color: '#ff3333' };
const data = {
  factions: [faction, { ...faction, id: 'blue', color: '#33bbff' }],
  sectors: [sector],
  systems: [],
  worlds: [home, world],
};
const box = { x: 24, y: 55, w: 810, h: 700 };
function scene(overrides: Partial<ChartState> = {}): ChartState {
  const state: Partial<ChartState> = {
    world,
    data,
    sector,
    map: { hub: 'hub', sectors: [fan] },
    at: home,
    level: 0,
    layer: 'terrain',
    yaw: 0,
    overhead: 0,
    lift: 1,
    zoom: 1,
    panX: 0,
    panY: 0,
    hover: '',
    time: 2.15,
    ...overrides,
  };
  return state as ChartState;
}

const area = (points: readonly XY[]) =>
  Math.abs(
    points.reduce((sum, [x, y], i) => {
      const [nextX, nextY] = points[(i + 1) % points.length]!;
      return sum + x * nextY - y * nextX;
    }, 0),
  ) / 2;

test('the projected stepped mesh and pick boundary cover the same area across both cameras', () => {
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 10, 10, 0, 0, 6] }, data);
  let areaDrawn = 0;
  let materialUsed = 0;
  const triangle = paint.triangle.bind(paint);
  paint.triangle = (a, b, point, fill, middle, last, material) => {
    if (material) {
      areaDrawn += area([a, b, point]);
      materialUsed = material;
    }
    triangle(a, b, point, fill, middle, last, material);
  };
  for (const level of [0, 1] as const) {
    for (const overhead of [0, 0.5, 1]) {
      for (const layer of ['terrain', 'power', 'lattice'] as const) {
        for (let yaw = 0; yaw < 360; yaw += 30) {
          const state = scene({ level, overhead, layer, yaw });
          const view = camera(state, box);
          const mesh = geometry(view, fan, tile, state.lift);
          paint.begin({ width: 1800, height: 1600, ratio: 2 }, box, yaw);
          paint.clip(box);
          areaDrawn = 0;
          drawTable(paint, state, box);
          assert.ok(Math.abs(area(mesh.top) - areaDrawn) < 1e-6);
          assert.equal(materialUsed, layer === 'terrain' ? 1 : 2);
          const height = level === 1 ? 0.071 : 0.081;
          const testPoint = (angle: number) => paint.pick(...view.project(view.angle(fan, angle), 0.71, height));
          assert.equal(testPoint(-22), 'cell-outpost');
          assert.equal(testPoint(22), '');
        }
      }
    }
  }
});

test('zoom leaves the chosen bearing anchored and panning shifts it in logical pixels', () => {
  const point = (state: ChartState): XY => {
    const view = camera(state, box);
    return view.project(view.angle(fan, tile.anchor[0]), tile.anchor[1], 0);
  };
  for (const level of [0, 1] as const) {
    const [beforeX, beforeY] = point(scene({ level }));
    const [x, y] = point(scene({ level, zoom: 2.38, panX: 25, panY: -12 }));
    assert.ok(Math.abs(x - beforeX - 25) < 1e-8);
    assert.ok(Math.abs(y - beforeY + 12) < 1e-8);
  }
});

test('switching worlds while zoomed keeps the existing camera anchor', () => {
  const before = camera(scene({ zoom: 1.92, zoomTarget: world.id }), box);
  const after = camera(
    scene({ zoom: 1.92, zoomTarget: world.id, world: home, sector: { ...sector, id: 'elsewhere' } }),
    box,
  );
  assert.deepEqual([before.x, before.y, before.radius], [after.x, after.y, after.radius]);
});

function campaign() {
  const sectors = ['Haven', 'Ash', 'Veil'].map((name) => ({ id: name.toLowerCase(), name, brief: '' }));
  const systems = ['Keel', 'Vesper', 'Morrow', 'Calder', 'Lacuna', 'Rook', 'Orison', 'Sable', 'Meridian'].map(
    (name, index) => ({
      id: name.toLowerCase(),
      name,
      brief: '',
      palette: index,
      sector: sectors[Math.floor(index / 3)]!.id,
    }),
  );
  const worlds = systems.flatMap((star) =>
    ['a', 'b', 'c', 'd'].map((part) => ({
      ...world,
      name: star.name + part,
      id: star.id + part,
      system: star.id,
    })),
  );
  worlds[0] = { ...home, system: systems[0]!.id };
  return { ...data, worlds, sectors, systems };
}

test('galaxy key shows all systems and names, with the hub filed in its actual system', () => {
  const data = campaign();
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 10, 10, 0, 0, 6] }, data);
  const labels: { value: string; x: number; y: number; width: number; height: number }[] = [];
  paint.text = (value, x, y, size, _color, face, _align, limit = Infinity) => {
    labels.push({ value, x, y, width: Math.min(limit, paint.width(value, size, face)), height: size });
  };
  const selection = data.worlds[5]!;
  const state = scene({
    data,
    sector: data.sectors[0]!,
    system: data.systems[1]!,
    world: selection,
    map: { hub: home.id, sectors: [] },
  });
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [844, 390],
    [390, 844],
    [320, 568],
  ] as const) {
    const { stage } = layout(width, height);
    const render = () => {
      labels.length = 0;
      paint.begin({ width, height, ratio: 1 }, stage, 0);
      paint.clip(stage);
      drawTable(paint, state, stage);
    };
    state.systemsOpen = false;
    render();
    if (width < 1000) {
      const open = labels.find((label) => label.value === 'Systems')!;
      assert.equal(paint.pick(open.x, open.y), 'toggle-systems');
      state.systemsOpen = true;
      render();
      const close = labels.find((label) => label.value === 'Back to map')!;
      assert.equal(paint.pick(close.x, close.y), 'toggle-systems');
    }
    for (const star of data.systems) {
      const title = star.name.toUpperCase();
      const members = data.worlds.filter((item) => item.system === star.id).map((item) => item.name);
      const names = labels.filter((entry) => [title, ...members].includes(entry.value));
      assert.deepEqual(
        names.map((entry) => entry.value),
        [title, ...members],
      );
      for (const name of names) {
        const { x, y, width, height } = name;
        assert.equal(paint.pick(x, y), 'system-' + star.id);
        assert.equal(paint.pick(x + width - 1, y), 'system-' + star.id);
        const overlaps = names.some(
          (other) =>
            other !== name &&
            x + width > other.x &&
            other.x + other.width > x &&
            Math.abs(other.y - y) < (height + other.height) / 2,
        );
        assert.equal(overlaps, false, name.value);
      }
    }
    assert.equal(state.world, selection);
    assert.equal(state.at, home);
  }
});

test('each sector keeps only its own three system controls beside the map', () => {
  const data = campaign();
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 10, 10, 0, 0, 6] }, data);
  const hits = new Map<string, XY>();
  const target = paint.hit.bind(paint);
  paint.hit = (id, x, y, w, h) => {
    if (id.startsWith('system-')) hits.set(id, [x + w / 2, y + h / 2]);
    target(id, x, y, w, h);
  };
  for (const sector of data.sectors) {
    const stars = data.systems.filter((star) => star.sector === sector.id);
    const system = stars[0]!;
    const world = data.worlds.find((item) => item.system === system.id && item.regions.length)!;
    const state = scene({ data, sector, system, world, level: 1, systemsOpen: true });
    for (const [width, height] of [
      [1440, 900],
      [844, 390],
      [390, 844],
      [320, 568],
      [500, 280],
    ] as const) {
      hits.clear();
      const { stage } = layout(width, height);
      paint.begin({ width, height, ratio: 1 }, stage, 0);
      paint.clip(stage);
      drawTable(paint, state, stage);
      assert.deepEqual(
        [...hits.keys()],
        stars.map((star) => 'system-' + star.id),
      );
      for (const [id, center] of hits) assert.equal(paint.pick(...center), id);
    }
  }
});

test('hovering a system reveals member callouts without replacing world hit regions', () => {
  const system = { id: world.system, name: 'Origin', sector: sector.id, palette: 1, brief: '' };
  const state = scene({ data: { ...data, systems: [system] }, system, world: home });
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 10, 10, 0, 0, 6] }, state.data);
  const names: string[] = [];
  let center: XY = [0, 0];
  paint.text = (value) => {
    names.push(value);
  };
  const target = paint.hit.bind(paint);
  paint.hit = (id, x, y, w, h) => {
    if (id === 'cell-outpost') center = [x + w / 2, y + h / 2];
    target(id, x, y, w, h);
  };
  const render = () => {
    names.length = 0;
    paint.begin({ width: 900, height: 800, ratio: 1 }, box, 0);
    paint.clip(box);
    drawTable(paint, state, box);
    assert.equal(paint.pick(...center), 'cell-outpost');
    return names.filter((title) => title === world.name).length;
  };
  assert.equal(render(), 1);
  const before = center;
  state.hover = 'system-one';
  assert.equal(render(), 2);
  assert.deepEqual(center, before);
  assert.equal(state.world, home);
});
