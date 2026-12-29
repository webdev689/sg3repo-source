import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';
import { sitePreview, surfaceReport } from './conquestSurvey.ts';
import { initial } from './conquestInput.ts';
import { ChartPaint } from './conquestPaint.ts';
import { drawOrbit, focusSite, orbitAnchor } from './conquestOrbit.ts';
import { horizon } from './conquestHorizon.ts';
import { planetKinds } from '../platform/warWords.ts';
import type { Bounds, ChartState, Paint, World, XY } from './conquestTypes.ts';

// Six sites along the three Cartesian axes. At zero longitude and latitude the front
// face is site 0, with four neighboring regions visible around the edge of its disk.
const quarter = Math.PI / 2;
const poles: XY[] = [
  [0, 0],
  [quarter, 0],
  [0, quarter],
  [-quarter, 0],
  [0, -quarter],
  [Math.PI, 0],
];
const world: World = {
  id: 'ice',
  name: 'Ice',
  system: 'test',
  kind: 'frost',
  seed: 5,
  ring: true,
  regions: poles.map(([lon, lat], index) => ({
    id: String(index),
    name: 'Post ' + index,
    lon,
    lat,
  })),
};

function includes(line: readonly XY[], x: number, y: number): boolean {
  let hit = false;
  let [lastX, lastY] = line.at(-1)!;
  for (const [nextX, nextY] of line) {
    if (nextY > y !== lastY > y && x < nextX + ((lastX - nextX) * (y - nextY)) / (lastY - nextY)) hit = !hit;
    lastX = nextX;
    lastY = nextY;
  }
  return hit;
}

function render(site: number, view: { lon: number; lat: number }, borders = true) {
  const markers: string[] = [];
  const regions = new Map<string, readonly XY[]>();
  let active = 0;
  const paint: Partial<Paint> = {
    triangle() {},
    glow() {},
    image() {},
    line() {},
    rect() {},
    text() {},
    width() {
      return 30;
    },
    planet(_world, x, y, radius, _lon, _lat, _time, selection) {
      assert.equal(x, 200);
      assert.equal(y, 195);
      assert.equal(radius, 109);
      active = selection ?? 0;
    },
    hit(id) {
      markers.push(id);
    },
    polygon(id, line) {
      regions.set(id, line);
    },
  };
  const state: Partial<ChartState> = {
    world,
    level: 3,
    site,
    ...view,
    zoom: 1,
    time: 0,
    borders,
    data: { factions: [], worlds: [world], sectors: [], systems: [] },
  };
  drawOrbit(paint as Paint, state as ChartState, { x: 0, y: 0, w: 400, h: 400 });
  return {
    active,
    markers,
    pick(this: void, x: number, y: number) {
      return [...regions].filter(([, line]) => includes(line, 200 + 109 * x, 195 + 109 * y)).map(([id]) => id);
    },
  };
}

test('an orbital tap lands on its visible region, including the edges of regions whose pins are hidden', () => {
  const { markers, pick } = render(0, { lon: 0, lat: 0 });
  assert.deepEqual([...new Set(markers)], ['site-0']);
  for (const [index, [x, y]] of (
    [
      [0, 0],
      [0.92, 0],
      [0, 0.92],
      [-0.92, 0],
      [0, -0.92],
    ] as XY[]
  ).entries()) {
    assert.deepEqual(pick(x, y), ['site-' + index]);
  }
  assert.deepEqual(pick(1.12, 0), [], 'the rings have no landing sites');
});

test('focusing a site turns it toward the player, including the far meridian and poles', () => {
  for (const site of world.regions.keys()) {
    const view = focusSite(world, site);
    const { active, markers, pick } = render(site, view);
    assert.equal(active, site + 1);
    assert.ok(markers.includes('site-' + site));
    assert.deepEqual(pick(0, 0), ['site-' + site]);
    const hidden = render(site, view, false);
    assert.equal(hidden.active, 0);
    assert.deepEqual(hidden.pick(0, 0), ['site-' + site]);
  }
});

test('every real site is named in its own region on the globe, clear of its neighbors and of both toolbars', () => {
  const rows = readFileSync(new URL('../../../tools/stargrim/conquest-regions.tsv', import.meta.url), 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((row) => row.split('\t') as [string, string, string, string, string, string]);
  assert.equal(rows.length, 184);
  let others = 0;
  for (const id of new Set(rows.map(([, , world]) => world))) {
    const mine = rows.filter(([, , world]) => world === id);
    const regions = mine.map(([, place, , name, lon, lat]) => ({
      id: place,
      name,
      lon: Number(lon),
      lat: Number(lat),
    }));
    for (const box of [
      { x: 0, y: 62, w: 890, h: 658 },
      { x: 0, y: 53, w: 412, h: 376 },
    ])
      for (const site of regions.keys()) {
        const plates: (Bounds & { id: string })[] = [];
        const names = new Set<string>();
        const paint: Partial<Paint> = {
          triangle() {},
          glow() {},
          line() {},
          rect() {},
          planet() {},
          polygon() {},
          width: (value, size) => value.length * size * 0.6,
          text: (value) => void names.add(value),
          hit: (hit, x, y, w, h) => void plates.push({ id: hit, x, y, w, h }),
        };
        const world: Partial<World> = { id, regions, ring: false };
        const state: Partial<ChartState> = {
          ...focusSite(world as World, site),
          level: 3,
          site,
          zoom: 1,
          borders: true,
        };
        const landing = { at: regions[site]!.id, world: id, site: regions[site]!.name };
        drawOrbit(paint as Paint, { ...state, world, landing } as ChartState, box);
        const where = `${id} ${site} at ${box.w}`;
        assert.ok(names.has(regions[site]!.name + ' / LOCKED IN'), where);
        others += regions.filter(({ name }, index) => index !== site && names.has(name)).length;
        const named = plates.filter(({ w }) => w !== 36);
        for (const plate of named) {
          assert.ok(plate.x > box.x && plate.x + plate.w < box.x + box.w, where);
          assert.ok(plate.y > box.y + 40 && plate.y + plate.h < box.y + box.h - 40, where);
          for (const other of plates)
            if (other !== plate)
              assert.ok(
                plate.x + plate.w <= other.x ||
                  other.x + other.w <= plate.x ||
                  plate.y + plate.h <= other.y ||
                  other.y + other.h <= plate.y,
                where,
              );
        }
      }
  }
  assert.ok(others > 184, 'the neighbors in sight are named too');
});

test('a ringed planet stays selectable under the system reticle at every supported scale', () => {
  const system = { id: 'test', name: 'North', sector: 'test', palette: 1 };
  const sectors = [{ id: 'test', name: 'North' }];
  const data = { factions: [], worlds: [world], sectors, systems: [system] };
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] }, data);
  const state = initial(data, { hub: world.id, sectors: [] });
  state.level = 2;
  for (const [width, height] of [
    [1280, 720],
    [500, 280],
    [390, 844],
  ] as const) {
    const field = { x: 0, y: 0, w: width, h: height };
    paint.begin({ width, height, ratio: 1 }, field, 0);
    const focus = drawOrbit(paint, state, field);
    assert.ok(focus);
    assert.ok(paint.crowded(focus) > 0);
    assert.equal(paint.pick(focus.x + focus.w / 2, focus.y + focus.h / 2), 'planet-ice');
    assert.equal(paint.pick(focus.x + focus.w * 1.3, focus.y + focus.h / 2), 'planet-ice');
  }
});

test('the camera can follow each actual world even offscreen, without retargeting the system on selection', () => {
  const system = { id: 'test', name: 'North', sector: 'test', palette: 1 };
  const neighbor = { ...world, id: 'fire', name: 'Fire', ring: false };
  const distant = { ...world, id: 'south', system: 'elsewhere' };
  const data = {
    factions: [],
    worlds: [world, neighbor, distant],
    sectors: [{ id: 'test', name: 'North' }],
    systems: [system],
  };
  const state = initial(data, { hub: world.id, sectors: [] });
  const box = { x: 15, y: 44, w: 890, h: 432 };
  const drawn = new Map<string, Bounds>();
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] }, data);
  paint.planet = (body, x, y, radius) => {
    drawn.set(body.id, { x: x - radius, y: y - radius, w: radius * 2, h: radius * 2 });
  };
  assert.equal(orbitAnchor(state, box, world), undefined);
  state.level = 2;
  state.zoom = 1.69;
  state.zoomTarget = world.id;
  state.panX = -1250;
  state.panY = 61;
  paint.begin({ width: 950, height: 520, ratio: 1 }, box, 0);
  const selected = drawOrbit(paint, state, box);
  assert.ok(selected && selected.x + selected.w < box.x);
  assert.deepEqual(selected, drawn.get(world.id));
  assert.equal(drawn.size, 2);
  assert.equal(orbitAnchor(state, box, distant), undefined);
  state.world = neighbor;
  for (const body of [world, neighbor]) assert.deepEqual(orbitAnchor(state, box, body), drawn.get(body.id));
  state.level = 3;
  const disc = drawOrbit(paint, state, box);
  assert.deepEqual(disc, drawn.get(neighbor.id));
  assert.deepEqual(orbitAnchor(state, box, neighbor), disc);
  assert.equal(orbitAnchor(state, box, world), undefined);
});

test('seeded biome views stay inside their frame and gas giants have no terrain', () => {
  function scene(kind: string, seed: number, w: number, h: number) {
    const corners: XY[] = [];
    let facets = 0;
    function area(x: number, y: number, width: number, height: number) {
      corners.push([x, y], [x + width, y + height]);
    }
    function disc(x: number, y: number, radius: number) {
      area(x - radius, y - radius, radius * 2, radius * 2);
    }
    const paint: Partial<Paint> = {
      glow: disc,
      circle: disc,
      gradient: area,
      rect: area,
      triangle(first, second, third) {
        corners.push(first, second, third);
        facets++;
      },
      line(startX, startY, endX, endY) {
        corners.push([startX, startY], [endX, endY]);
      },
    };
    horizon(paint as Paint, { ...world, kind, seed }, { x: 12, y: 73, w, h });
    assert.ok(corners.length);
    assert.ok(
      corners.every(([x, y]) => x >= 11.99 && x <= 12.01 + w && y >= 72.99 && y <= 73.01 + h),
      kind,
    );
    assert.equal(facets === 0, kind === 'gas');
    return corners;
  }
  for (const kind of Object.keys(planetKinds)) {
    scene(kind, 3322695581, 154, 70);
    scene(kind, 499678348, 326, 150);
  }
  const nacre = scene('ocean', 499678348, 248, 114);
  assert.deepEqual(scene('ocean', 499678348, 248, 114), nacre);
  assert.notDeepEqual(scene('ocean', 1813600181, 248, 114), nacre);
});

const east = 'nacre/east-pier';
const take = 'nacre/breakwater';
function nacre(bar: number): ChartState {
  const body: World = {
    ...world,
    id: 'nacre',
    name: 'Nacre',
    kind: 'ocean',
    ring: false,
    system: 'vesper',
    regions: ['breakwater', 'lantern-shoal', 'gannet-sound', 'east-pier', 'salt-orchard'].map((name, i) => ({
      id: 'nacre/' + name,
      name,
      lon: poles[i]![0],
      lat: poles[i]![1],
    })),
  };
  const star = { id: 'vesper', name: 'Vesper', sector: 'haven', palette: 1 };
  const data = { factions: [], worlds: [body], systems: [star], sectors: [{ id: 'haven', name: 'Haven Reach' }] };
  const state = initial(data, { hub: body.id, sectors: [] });
  state.level = 3;
  state.site = 3;
  Object.assign(state, focusSite(body, state.site));
  const war = warWith(
    { region: east, attacker: 'Lattice', defender: 'Crimson', bar },
    { region: take, attacker: null, defender: 'Lattice', bar, ends: null },
  );
  state.theater = { war, hour: HOUR_NOW, pledge: 'Crimson' };
  return state;
}

test('a Lattice advance and a reclaim move the surface in opposite directions, only under a report', () => {
  const state = nacre(0);
  assert.equal(surfaceReport(state).pressure, 7);
  assert.equal(surfaceReport(nacre(0.43)).pressure, 4 + 3 * 8 ** 3);
  assert.equal(surfaceReport(nacre(1)).pressure, 7 * 8 ** 3);
  assert.equal(surfaceReport(state).axis, false);
  const current = state.theater!;
  state.theater = { ...current, war: { ...current.war, axis: { planet: 'nacre', took: 0, until: HOUR_NOW + 4 } } };
  assert.equal(surfaceReport(state).axis, true);
  state.theater = null;
  assert.equal(surfaceReport(state).pressure, 0);
  assert.equal(surfaceReport(state).axis, false);
});

test('a landing preview follows front eligibility, time, mission decisions and unknowns', () => {
  const state = nacre(0.43);
  assert.deepEqual(sitePreview(state), ['Defense · Walled city', 'Lattice 43% · 2d 0h']);
  state.site = 0;
  assert.match(sitePreview(state)[0]!, /^Operation · /);
  assert.equal(sitePreview(state)[1], 'Reclaim 43%');
  state.site = 3;
  const current = state.theater!;
  state.theater = {
    ...current,
    war: warWith({ region: east, attacker: 'Jovian', defender: 'Crimson', ends: HOUR_NOW + 1.5 }),
  };
  assert.match(sitePreview(state)[0]!, /^Conquest · /);
  assert.equal(sitePreview(state)[1], 'Jovian 50% · 1h 30m');
  state.chosen = { at: east, locked: true };
  assert.doesNotMatch(sitePreview(state)[0]!, /Conquest/);
  state.theater = { ...state.theater, pledge: 'Dorset' };
  assert.equal(sitePreview(state)[0], 'Jovian and Crimson only');
  state.site = 2;
  assert.equal(sitePreview(state)[1], 'No fighting here');
  state.theater = null;
  assert.equal(sitePreview(state).length, 1);
  state.world = {
    ...state.world,
    kind: 'gas',
    regions: [{ id: 'aurum/gantry-nine', name: 'Gantry Nine', lon: 0, lat: 0 }],
  };
  state.site = 0;
  assert.deepEqual(sitePreview(state), ['No ground access']);
});

test('cinematic inspection keeps the same projected camera and removes the orbit and site controls', () => {
  const state = nacre(0.63);
  const field = { x: 0, y: 0, w: 1120, h: 650 };
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] }, state.data);
  const text: string[] = [];
  paint.text = (name) => void text.push(name);
  let orbits = 0;
  paint.line = (_fromX, _fromY, _toX, _toY, color) => {
    if (color === '#ffda99bc') orbits++;
  };
  function scene(cinematic: boolean, reveal = 1) {
    state.cinematic = cinematic;
    text.length = orbits = 0;
    paint.begin({ width: field.w, height: field.h, ratio: 1 }, field, 0);
    const lens = { x: 0, y: 0, opacity: reveal, scale: 1, active: true };
    const anchor = paint.plane(lens, () => drawOrbit(paint, state, field))!;
    return { anchor, orbits, text: [...text], hit: paint.pick(anchor.x + anchor.w / 2, anchor.y + anchor.h / 2) };
  }
  const tactical = scene(false);
  assert.match(tactical.hit, /^site-/);
  assert.ok(tactical.text.includes('Defense · Walled city'));
  assert.deepEqual(scene(true), { anchor: tactical.anchor, orbits: 0, text: [], hit: '' });
  state.level = 2;
  const system = scene(false);
  assert.equal(system.hit, 'planet-nacre');
  assert.ok(system.orbits > 0);
  const midway = scene(false, 0.4);
  assert.ok(midway.orbits > 0 && midway.orbits < system.orbits);
  assert.deepEqual(scene(true), { anchor: system.anchor, orbits: 0, text: [], hit: '' });
});

test('the visible planet keeps its own field reveal and all seven pressure slots in one GPU record', () => {
  const state = nacre(0.63);
  const field = { x: 0, y: 0, w: 1120, h: 650 };
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] }, state.data);
  paint.begin({ width: field.w, height: field.h, ratio: 1 }, field, 0);
  const globe = { id: state.world.id, x: 200, y: 250, radius: 180, lon: 1, lat: 2, opacity: 0.93 };
  const lens = { x: 0, y: 0, scale: 1, active: true, opacity: 0.25, globe };
  paint.plane(lens, () =>
    paint.planet(state.world, 45, 35, 24, 0, 0, 0, 7, { held: 3, attacked: 4, axis: true, pressure: 8 ** 7 - 1 }, true),
  );
  let record: number[] = [];
  const sink = {
    draw(_texture: unknown, _view: unknown, _data: unknown, _count: unknown, objects: Float32Array) {
      record = Array.from(objects.subarray(8, 16));
    },
  };
  paint.submit(sink as unknown as Parameters<ChartPaint['submit']>[0], {} as GPUTexture);
  assert.deepEqual(record, [0.5 + 0.125 * 0.25, 180, 1, 2, 0, 8, -(2 ** 24), 3]);
  paint.hit('real', 40, 40, 20, 20);
  paint.reserve({ x: 40, y: 40, w: 20, h: 20 });
  assert.equal(paint.pick(50, 50), 'real');
  assert.ok(paint.crowded({ x: 40, y: 40, w: 20, h: 20 }) > 0);
});

test('the selected path passes through its own planet and clears all other discs when the viewport changes', () => {
  const state = nacre(0.5);
  state.level = 2;
  state.theater = null;
  state.data.worlds = [0, 1, 2, 3].map((index) => ({ ...state.world, id: 'body-' + index }));
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] }, state.data);
  const marks: XY[][] = [];
  paint.line = (a, b, endX, endY, tint) => {
    if (tint === '#ffce705a' || tint === '#ffda99bc')
      marks.push([
        [a, b],
        [endX, endY],
      ]);
  };
  for (const [w, h] of [
    [320, 356],
    [390, 613],
    [560, 660],
    [500, 280],
    [844, 390],
    [1152, 684],
    [1024, 768],
    [700, 700],
    [2560, 1080],
  ] as const) {
    const field = { x: 0, y: 0, w, h };
    for (const target of state.data.worlds) {
      state.world = target;
      marks.length = 0;
      paint.begin({ width: w, height: h, ratio: 1 }, field, 0);
      drawOrbit(paint, state, field);
      for (const body of state.data.worlds) {
        const globe = orbitAnchor(state, field, body)!;
        const radius = globe.w * 0.5,
          x = globe.x + radius,
          y = globe.y + radius;
        if (body === target) {
          assert.deepEqual(marks[0]?.[0], [x, y]);
          continue;
        }
        for (const segment of marks) {
          const [a, b] = segment[0]!,
            [endX, endY] = segment[1]!;
          const stepX = endX - a,
            stepY = endY - b;
          const t = Math.min(1, Math.max(0, ((x - a) * stepX + (y - b) * stepY) / (stepX * stepX + stepY * stepY)));
          assert.ok(
            Math.hypot(a + t * stepX - x, b + t * stepY - y) > radius,
            w + 'x' + h + ' ' + target.id + ' crosses ' + body.id,
          );
        }
      }
    }
  }
});
