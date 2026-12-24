import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { drawOrbit, focusSite } from './conquestOrbit.ts';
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
  brief: '',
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
        assert.ok(names.has(regions[site]!.name + ' / SET'), where);
        others += regions.filter(({ name }, index) => index !== site && names.has(name)).length;
        const named = plates.filter(({ w }) => w !== 36);
        for (const plate of named) {
          assert.ok(plate.x > box.x && plate.x + plate.w < box.x + box.w, where);
          assert.ok(plate.y > box.y + 40 && plate.y + plate.h < box.y + box.h - 40, where);
          for (const other of named)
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
