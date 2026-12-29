import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConquestPass } from '../gpu/conquestPass.ts';
import { Conquest } from './conquest.ts';
import { ChartPaint } from './conquestPaint.ts';
import { camera, geometry, type Fan, type Tile } from './conquestProjection.ts';
import { drawTable, tableAnchor } from './conquestTable.ts';
import { drawOrbit, orbitAnchor } from './conquestOrbit.ts';
import { assault } from './conquestFronts.ts';
import type { Bounds, ChartState, World, XY } from './conquestTypes.ts';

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
  regions: Array.from({ length: 3 }, (_entry, index) => ({
    id: String(index),
    name: 'Post',
    lon: 0,
    lat: 0,
  })),
};
const home: World = { ...world, id: 'hub', name: 'Home', regions: [] };
const sector = { id: fan.id, name: 'Reach' };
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
          const mesh = geometry(view, fan, tile);
          paint.begin({ width: 1800, height: 1600, ratio: 2 }, box, yaw);
          paint.clip(box);
          areaDrawn = 0;
          drawTable(paint, state, box);
          assert.ok(Math.abs(area(mesh.top) - areaDrawn) < 1e-6);
          assert.equal(materialUsed, layer === 'terrain' ? 1 : 2);
          const testPoint = (angle: number) => paint.pick(...view.project(view.angle(fan, angle), 0.71));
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
    return view.project(view.angle(fan, tile.anchor[0]), tile.anchor[1]);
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
  const sectors = ['Haven Reach', 'Ash March', 'Pale Veil'].map((name) => ({ id: name.toLowerCase(), name }));
  const systems = ['Keel', 'Vesper', 'Morrow', 'Calder', 'Lacuna', 'Rook', 'Orison', 'Sable', 'Meridian'].map(
    (name, index) => ({
      id: name.toLowerCase(),
      name,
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

// Build the same four annular bands, with one fewer world in the sector
// containing the hub. Test actual projected centers as well as caption hits.
function atlas(data: ReturnType<typeof campaign>) {
  const sectors = data.sectors.map(({ id }, index) => {
    const members = data.worlds.filter(
      (body) => body.regions.length && data.systems.some((star) => star.id === body.system && star.sector === id),
    );
    let next = 0;
    const territories = [2, 3, 3, members.length - 8].flatMap((count, band) => {
      const inner = 0.18 + band * 0.2;
      const outer = inner + 0.2;
      return Array.from({ length: count }, (_item, item): Tile => {
        const left = -52 + (104 * item) / count;
        const right = left + 104 / count;
        return {
          worldId: members[next++]!.id,
          band,
          anchor: [(left + right) / 2, (inner + outer) / 2],
          boundary: [
            [left, inner],
            [right, inner],
            [right, outer],
            [left, outer],
          ],
        };
      });
    });
    return { id, centerDegrees: index * 120 - 150, territories };
  });
  return { hub: home.id, sectors };
}

const fields = [
  { x: 0, y: 0, w: 1440, h: 900 },
  { x: 0, y: 0, w: 1280, h: 720 },
  { x: 0, y: 0, w: 844, h: 390 },
  { x: 0, y: 74, w: 390, h: 613 },
  { x: 0, y: 60, w: 320, h: 351 },
  { x: 0, y: 0, w: 500, h: 280 },
];

test('the visible vessel is a shortcut but its planet remains a separate destination at every scale', () => {
  const data = campaign();
  const map = atlas(data);
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 10, 10, 0, 0, 6] }, data);
  const marks: XY[] = [];
  paint.image = (key, x, y) => {
    if (key === 'icon-ship') marks.push([x, y]);
  };
  const sector = data.sectors[0]!;
  const system = data.systems[0]!;
  const world = data.worlds.find((body) => body.system === system.id && body.regions.length)!;
  for (const level of [0, 1, 2] as const) {
    const state = scene({ data, sector, world, system, level, map, at: world });
    let displayed = 0;
    for (const stage of fields) {
      marks.length = 0;
      paint.begin({ width: stage.w, height: stage.h + stage.y, ratio: 1 }, stage, 0);
      paint.clip(stage);
      if (level === 2) drawOrbit(paint, state, stage);
      else drawTable(paint, state, stage);
      const disc = (level === 2 ? orbitAnchor : tableAnchor)(state, stage, world);
      assert.ok(disc);
      assert.equal(
        paint.pick(disc.x + disc.w / 2, disc.y + disc.h / 2),
        (level === 2 ? 'planet-' : 'cell-') + world.id,
      );
      for (const point of marks) {
        assert.equal(paint.pick(...point), 'position');
        displayed++;
      }
    }
    assert.ok(displayed > 0);
  }
});

test('the sky chart keeps every sector and planet selectable, with system links among sector worlds only', () => {
  const data = campaign();
  const map = atlas(data);
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 10, 10, 0, 0, 6] }, data);
  const links = new Map<string, XY>();
  const hit = paint.hit.bind(paint);
  paint.hit = (id, x, y, w, h) => {
    if (id.startsWith('system-') || id.startsWith('sector-')) links.set(id, [x + w / 2, y + h / 2]);
    hit(id, x, y, w, h);
  };
  for (const stage of fields) {
    for (const sector of data.sectors) {
      const stars = data.systems.filter((star) => star.sector === sector.id);
      const system = stars[0]!;
      const world = data.worlds.find((item) => item.system === system.id && item.regions.length)!;
      for (const level of [0, 1] as const) {
        const state = scene({ data, sector, world, system, level, map });
        const view = camera(state, stage);
        links.clear();
        paint.begin({ width: stage.w, height: stage.h + stage.y, ratio: 1 }, stage, 0);
        paint.clip(stage);
        const focus = drawTable(paint, state, stage);
        assert.ok(focus);
        assert.equal(focus.w, focus.h);
        assert.deepEqual(tableAnchor(state, stage, world), focus);
        assert.equal(paint.pick(focus.x + focus.w / 2, focus.y + focus.h / 2), 'cell-' + world.id);
        const expected = level
          ? stars.map((star) => 'system-' + star.id)
          : map.sectors.map((item) => 'sector-' + item.id);
        assert.deepEqual([...links.keys()], expected);
        for (const [id, center] of links) assert.equal(paint.pick(...center), id);
        for (const fan of map.sectors) {
          if (level && fan.id !== sector.id) continue;
          for (const tile of fan.territories) {
            const point = geometry(view, fan, tile).center;
            assert.equal(paint.pick(...point), 'cell-' + tile.worldId);
          }
        }
        if (!level) assert.equal(paint.pick(view.x, view.y), 'cell-' + home.id);
        assert.equal(state.world, world);
        assert.equal(state.at, home);
      }
    }
  }
});

test('sector lettering follows the projected rim when rotated', () => {
  const data = campaign();
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 10, 10, 0, 0, 6] }, data);
  const rotations = new Set<number>();
  paint.text = (_value, _xpos, _ypos, _size, _ink, _face, _align, _width, radians) => {
    if (radians !== undefined) rotations.add(radians);
  };
  const stage = fields[0]!;
  for (let yaw = 0; yaw < 360; yaw += 15) {
    const state = scene({ data, map: atlas(data), world: home, yaw });
    rotations.clear();
    paint.begin({ width: stage.w, height: stage.h, ratio: 1 }, stage, yaw);
    const focus = drawTable(paint, state, stage);
    assert.ok(focus);
    assert.equal(focus.x + focus.w / 2, stage.w / 2);
    assert.equal(focus.y + focus.h / 2, camera(state, stage).y);
    assert.ok(focus.y + focus.h / 2 < stage.h / 2);
    assert.ok(rotations.size >= 10);
  }
});

test('a hovered world is identified without moving any target or the readout anchor', () => {
  const state = scene({ world: home });
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 10, 10, 0, 0, 6] }, data);
  const labels: string[] = [];
  paint.text = (name) => {
    labels.push(name);
  };
  const render = () => {
    labels.length = 0;
    paint.begin({ width: 900, height: 800, ratio: 1 }, box, 0);
    paint.clip(box);
    return drawTable(paint, state, box);
  };
  const anchor = render();
  assert.ok(anchor);
  assert.ok(!labels.includes(world.name));
  const center = geometry(camera(state, box), fan, tile).center;
  assert.equal(paint.pick(...center), 'cell-' + world.id);
  state.hover = 'cell-' + world.id;
  assert.deepEqual(render(), anchor);
  assert.ok(labels.includes(world.name));
  assert.equal(paint.pick(...center), 'cell-' + world.id);
  state.panY = box.h;
  assert.equal(render(), undefined);
});

test('a flight anchor follows unselected and offscreen bodies but never crosses sectors', () => {
  const data = campaign();
  const map = atlas(data);
  const state = scene({ data, map, world: home, sector: data.sectors[0]!, zoom: 1.5, yaw: 37 });
  const destination = data.worlds[1]!;
  const stage = fields[3]!;
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 10, 10, 0, 0, 6] }, data);
  paint.begin({ width: 390, height: 844, ratio: 1 }, stage, 0);
  paint.clip(stage);
  const anchor = tableAnchor(state, stage, destination);
  assert.ok(anchor);
  const hub = drawTable(paint, state, stage);
  assert.deepEqual(tableAnchor(state, stage, home), hub);
  assert.equal(paint.pick(anchor.x + anchor.w / 2, anchor.y + anchor.h / 2), 'cell-' + destination.id);
  state.panX = stage.w * 2;
  const beyond = tableAnchor(state, stage, destination);
  assert.ok(beyond);
  assert.ok(Math.abs(beyond.x - anchor.x - state.panX) < 1e-8);
  state.level = 1;
  assert.equal(tableAnchor(state, stage, home), undefined);
  assert.equal(tableAnchor(state, stage, data.worlds.at(-1)!), undefined);
  assert.ok(tableAnchor(state, stage, destination));
  state.level = 2;
  assert.equal(tableAnchor(state, stage, destination), undefined);
});

test('front arrows reserve the same corridor for captions through every phase of the attack', () => {
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 10, 10, 0, 0, 6] }, data);
  const path = (time: number) => {
    const marks: Bounds[] = [];
    assault(paint, [80, 90], [122, 192], 'Jovian', time, 13, marks);
    return marks;
  };
  const start = path(0);
  assert.ok(start.length > 1);
  assert.deepEqual(path(0.82), start);
  assert.ok(start.every(({ w, h }) => w >= 6 && h >= 6));
});

test('partial shared arcs have identical endpoints and one stroke across the step', () => {
  const neighbor: Tile = {
    worldId: 'north',
    band: 2,
    anchor: [14, 0.79],
    boundary: [
      [-33, 0.8],
      [0, 0.8],
      [0, 0.6],
      [27, 0.6],
      [27, 0.94],
      [-33, 0.94],
    ],
  };
  const north = { ...world, id: neighbor.worldId, name: 'North' };
  const system = { ...fan, territories: [tile, neighbor] };
  const source = { ...data, worlds: [...data.worlds, north] };
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 10, 10, 0, 0, 6] }, source);
  const segment = (a: XY, b: XY) => [a.join(','), b.join(',')].sort().join('/');
  for (const level of [0, 1] as const)
    for (const yaw of [0, 93, 275])
      for (const zoom of [0.78, 1, 2.38]) {
        const state = scene({
          map: { hub: 'hub', sectors: [system] },
          data: source,
          at: null,
          level,
          zoom,
          yaw,
          overhead: 0.36,
          panX: 15,
          panY: -3,
        });
        const lens = camera(state, box);
        const inner = geometry(lens, system, tile);
        const outer = geometry(lens, system, neighbor);
        const shared = inner.edges.filter((key) => outer.edges.includes(key));
        assert.ok(shared.length >= 31);
        const edges = (mesh: typeof inner) =>
          mesh.border.map((a, i) => segment(a, mesh.border[(i + 1) % mesh.border.length]!));
        const inside = edges(inner),
          outside = edges(outer);
        nearArea(inner);
        nearArea(outer);
        function nearArea(mesh: typeof inner) {
          assert.ok(Math.abs(area(mesh.top) - area(mesh.border)) < 1e-6);
        }
        for (const key of shared) assert.equal(inside[inner.edges.indexOf(key)], outside[outer.edges.indexOf(key)]);
        const sides: string[] = [];
        paint.line = (x, y, endX, endY, _ink, width) => {
          if (width === 1.6 || width === 1) sides.push(segment([x, y], [endX, endY]));
        };
        const polygons = new Map<string, readonly XY[]>();
        paint.polygon = (id, points) => {
          polygons.set(id, points);
        };
        paint.begin({ width: 1800, height: 1600, ratio: 2 }, box, yaw);
        drawTable(paint, state, box);
        assert.deepEqual(polygons.get('cell-outpost'), inner.border);
        assert.deepEqual(polygons.get('cell-north'), outer.border);
        for (const edge of new Set([...inside, ...outside]))
          assert.equal(sides.filter((item) => item === edge).length, 1);
      }
});

test('changing selection only changes emphasis on a fixed territory boundary', () => {
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 10, 10, 0, 0, 6] }, data);
  for (const level of [0, 1] as const) {
    const state = scene({ level, at: null });
    const lens = camera(state, box);
    const expected = geometry(lens, fan, tile).border;
    for (const mode of ['quiet', 'hover', 'chosen']) {
      const path: XY[] = [];
      const width = mode === 'chosen' ? 1.6 : mode === 'hover' ? 1.3 : 1;
      paint.line = (x, y, _endX, _endY, _ink, weight) => {
        if (weight === width && expected.some(([left, top]) => x === left && y === top)) path.push([x, y]);
      };
      paint.begin({ width: 1100, height: 880, ratio: 1 }, box, 0);
      drawTable(
        paint,
        { ...state, world: mode === 'chosen' ? world : home, hover: mode === 'hover' ? 'cell-outpost' : '' },
        box,
      );
      assert.deepEqual(path, expected);
    }
  }
});

test('a narrow portrait territory contains its planet and both reticle arcs after zoom', () => {
  const thin: Tile = {
    ...tile,
    anchor: [0, 0.38],
    boundary: [
      [-7, 0.23],
      [7, 0.23],
      [7, 0.58],
      [-7, 0.58],
    ],
  };
  const wedge = { ...fan, territories: [thin] };
  const field = { x: 0, y: 74, w: 390, h: 613 };
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 10, 10, 0, 0, 6] }, data);
  for (const ring of [true, false])
    for (const zoom of [0.78, 1, 2.38]) {
      const chosen = { ...world, ring };
      const state = scene({
        world: chosen,
        data: { ...data, worlds: [home, chosen] },
        map: { hub: 'hub', sectors: [wedge] },
        level: 1,
        zoom,
        at: null,
      });
      const lens = camera(state, field);
      const { center } = geometry(lens, wedge, thin);
      const mask = new ChartPaint({}, state.data);
      mask.begin({ width: 390, height: 844, ratio: 1 }, field, 0);
      mask.polygon('inside', geometry(lens, wedge, thin).border);
      let lines = 0;
      paint.line = (x, y, endX, endY, color) => {
        if (color !== '#ffe19b' && color !== '#ffce6c9b') return;
        for (const [left, top] of [
          [x, y],
          [endX, endY],
        ] as const)
          assert.equal(mask.pick(left, top), 'inside');
        lines++;
      };
      paint.begin({ width: 390, height: 844, ratio: 1 }, field, 0);
      const disc = drawTable(paint, state, field)!;
      assert.deepEqual(disc, tableAnchor(state, field, chosen));
      assert.ok(lines >= 48);
      for (let i = 0; i < 72; i++) {
        const angle = (Math.PI * i) / 36,
          radius = disc.w * 0.5 * (ring ? 1.82 : 1);
        assert.equal(mask.pick(center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)), 'inside');
      }
    }
});

test('the planet list and its keyboard sweep over the whole chart on the tallest screens, every globe drawn twice', () => {
  const data = campaign();
  const glyph = [0, 0, 6, 10, 10, 0, 0, 6];
  const frames = new Proxy({}, { get: () => glyph, has: () => true });
  for (const [width, height] of [
    [1440, 2560],
    [2160, 3840],
    [3840, 2160],
  ] as const) {
    const chart = new Conquest(data, atlas(data), frames, { draw() {} } as unknown as ConquestPass);
    const size = { width, height, ratio: 1 };
    let now = 0;
    const play = (...input: Parameters<Conquest['step']>[2][number][]) => {
      for (let i = 0; i < 40; i++) {
        chart.step((now += 16), size, i ? [] : input, false);
        chart.draw({} as GPUTexture, size, false);
      }
    };
    chart.open('Home');
    play();
    play({ kind: 'key', code: 'KeyM', key: 'm', down: true, repeat: false });
    assert.equal(chart.signalState.modal, 'worlds');
    // A tap on the search field opens the keyboard.
    chart.signalState.searchKeys = true;
    play();
  }
});
