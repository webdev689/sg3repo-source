import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawOrbit, focusSite } from './conquestOrbit.ts';
import type { ChartState, Paint, World, XY } from './conquestTypes.ts';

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
  assert.deepEqual(markers, ['site-0']);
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
