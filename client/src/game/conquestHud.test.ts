import { projection } from './conquestDisplay.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kit } from '../platform/kitSurface.ts';
import type { ConquestPass } from '../gpu/conquestPass.ts';
import { Conquest } from './conquest.ts';
import { initial, Navigation } from './conquestInput.ts';
import { ChartPaint } from './conquestPaint.ts';
import { drawHud, layout, plot } from './conquestHud.ts';
import type { ChartState, Face, Paint, World } from './conquestTypes.ts';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';
import { report, type War } from '../../../shared/war/war.ts';
import { PLANETS } from '../../../shared/war/galaxy.ts';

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

const grounds = ['salt-ladder', 'bronze-dune', 'well-seven', 'clay-basin', 'silk-road', 'rust-lantern', 'picket-line'];
function briefing() {
  const faction = { id: 'crimson', short: 'Crimson', name: 'Crimson Foundry', color: '#ff7461' };
  const system = { id: 'vesper', sector: 'haven', name: 'Vesper', palette: 0 };
  const sector = { id: 'haven', name: 'Haven Reach' };
  const world: World = {
    id: 'nacre',
    name: 'Nacre',
    kind: 'ocean',
    seed: 3,
    ring: false,
    system: 'vesper',
    // As many as any planet has: Parch's, for their ground.
    regions: grounds.map((id, index) => ({
      id: 'parch/' + id,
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
      const { limit: scroll } = drawHud(paint, state, width, height);
      const label = labels.find(
        ([name, , , , tint]) => name === title && tint === (id === 'held' ? kit.muted : kit.actionText),
      );
      assert.ok(label, title);
      const [, x, y, size, , face, , limit = Infinity] = label;
      assert.equal(face, 'signal');
      const end = x + Math.min(limit, paint.width(title, size, face));
      assert.ok(end > x && y - size / 2 >= brief.y && y + size / 2 <= height);
      assert.equal(paint.pick(x, y), id);
      assert.equal(paint.pick(end - 1, y), id);
      assert.equal(paint.pick(brief.x + brief.w * 0.72, height - 40), id);
      return scroll;
    };
    state.level = 0;
    state.at = state.data.worlds[1]!;
    render('Warp to Nacre', 'warp');
    assert.equal(paint.pick(brief.x + brief.w * (brief.w >= 650 ? 0.6 : 0.2), height - 40), 'open-system');
    state.at = state.world;
    render('View landing sites', 'inspect');
    state.level = 1;
    state.at = state.data.worlds[1]!;
    render('Warp to Nacre', 'warp');
    assert.equal(paint.pick(brief.x + brief.w * (brief.w >= 650 ? 0.6 : 0.2), height - 40), 'open-system');
    state.at = state.world;
    render('View landing sites', 'inspect');
    state.level = 2;
    state.at = state.data.worlds[1]!;
    render('Warp to Nacre', 'warp');
    state.guest = true;
    render('Only your leader warps', 'held');
    [state.guest, state.at] = [false, state.world];
    render('View landing sites', 'inspect');
    state.at = null;
    state.level = 3;
    // The sites are on the globe. The panel names the one picked and leads to its neighbors, round the far side too.
    for (let site = 0; site < 7; site++) {
      state.site = site;
      assert.equal(render('Plan mission', 'land'), 0, width + 'x' + height);
      assert.ok(labels.some(([text, , , , tint]) => text === 'Landing ' + site && tint === kit.gold));
      const seen = new Set<string>();
      for (let y = brief.y; y < height; y += 8)
        for (let x = brief.x + 4; x < brief.x + brief.w; x += 8) seen.add(paint.pick(x, y));
      const sites = [...seen].filter((id) => id.startsWith('site-')).sort();
      assert.deepEqual(sites, ['site-' + ((site + 1) % 7), 'site-' + ((site + 6) % 7)].sort(), width + 'x' + height);
    }
    state.site = 3;
  }
});

test('the kit distinguishes the picked site from unknown region control', () => {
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
  state.level = 3;
  for (const site of [0, 1]) {
    state.site = site;
    draw();
    label('Landing ' + site, 'signal', kit.gold);
    label(`SITE ${site + 1} OF 7`, 'mono', kit.muted);
    label('4 of 7 to control', 'mono', kit.muted);
    const top = label('REGIONS', 'display', kit.text);
    const bottom = label('Crimson', 'signal', kit.text);
    const bars = gradients.filter(([x, y]) => x >= brief.x && y > top && y < bottom);
    assert.equal(bars.length, state.world.regions.length);
    assert.equal(new Set(bars.map(([, , , , a, b]) => a + b)).size, 1);
  }
});

test('over ground the action plans a mission, and the panel says in words where one is locked in or chosen', () => {
  const state = briefing();
  state.level = 3;
  const { paint, labels } = chart(state);
  for (const [width, height] of screens) {
    const draw = () => {
      labels.length = 0;
      paint.begin({ width, height, ratio: 1 }, layout(width, height).stage, 0);
      drawHud(paint, state, width, height);
      return labels.map(([text]) => text).filter((text) => text.startsWith('SITE '));
    };
    delete state.landing;
    state.site = 0;
    assert.deepEqual(draw(), ['SITE 1 OF 7']);
    const { brief } = layout(width, height);
    assert.equal(paint.pick(brief.x + brief.w * 0.72, height - 40), 'land', width + 'x' + height);
    state.landing = { at: 'parch/salt-ladder', world: 'Nacre', site: 'Landing 0' };
    assert.deepEqual(draw(), ['SITE 1 OF 7 / LOCKED IN']);
    assert.ok(labels.some(([text]) => text === 'Change mission'));
    state.site = 1;
    assert.deepEqual(draw(), ['SITE 2 OF 7']);
    assert.ok(labels.some(([text]) => text === 'Plan mission'));
    // One whose leader chooses looks at that mission, and plans none elsewhere.
    delete state.landing;
    [state.guest, state.at, state.chosen] = [true, state.world, { at: 'parch/salt-ladder', locked: false }];
    assert.deepEqual(draw(), ['SITE 2 OF 7']);
    assert.ok(labels.some(([text]) => text === 'Only your leader chooses'));
    state.site = 0;
    assert.deepEqual(draw(), ['SITE 1 OF 7 / CHOSEN']);
    assert.ok(labels.some(([text]) => text === 'View mission'));
    state.chosen = { at: 'parch/salt-ladder', locked: true };
    assert.deepEqual(draw(), ['SITE 1 OF 7 / LOCKED IN']);
    [state.guest, state.chosen] = [false, null];
  }
});

test('a planet of gas names no landing site, and only leads back to the chart', () => {
  const state = briefing();
  state.level = 3;
  state.world = {
    ...state.world,
    id: 'aurum',
    regions: [{ id: 'aurum/amber-fall', name: 'Amber Fall', lon: 0, lat: 0 }],
  };
  const { paint, labels } = chart(state);
  for (const [width, height] of screens) {
    labels.length = 0;
    const { stage, brief } = layout(width, height);
    paint.begin({ width, height, ratio: 1 }, stage, 0);
    drawHud(paint, state, width, height);
    assert.equal(paint.pick(brief.x + brief.w * 0.72, height - 40), 'return', width + 'x' + height);
    assert.ok(!labels.some(([text]) => /^SITE /.test(text)));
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

test('with the war told, the panel says who holds the planet, what is fought over and why a site cannot be set', () => {
  const state = briefing();
  const regions = PLANETS.get('nacre')!.regions.map((id) => ({ id, name: id.slice(6), lon: 0, lat: 0 }));
  state.world = { ...state.world, regions };
  state.at = state.world;
  const war = warWith({ region: 'nacre/east-pier', attacker: 'Dorset', defender: 'Crimson', bar: 0.4 });
  const { paint, labels } = chart(state);
  for (const [width, height] of screens) {
    const draw = (pledge: 'Crimson' | 'Jovian' | null) => {
      state.theater = { war, hour: HOUR_NOW, pledge };
      labels.length = 0;
      paint.begin({ width, height, ratio: 1 }, layout(width, height).stage, 0);
      drawHud(paint, state, width, height);
      const { brief } = layout(width, height);
      return { words: labels.map(([text]) => text), pick: paint.pick(brief.x + brief.w * 0.72, height - 40) };
    };
    state.level = 0;
    const table = draw('Crimson').words;
    for (const text of ['CONTESTED', 'east-pier', 'Dorset attacks Crimson', 'You defend', '2d 0h left'])
      assert.ok(table.includes(text), `${text} at ${width}x${height}`);
    assert.ok(!table.some((text) => text === 'Unavailable' || text.includes('data')));
    state.level = 3;
    state.site = regions.findIndex(({ id }) => id === 'nacre/east-pier');
    const own = draw('Crimson');
    assert.equal(own.pick, 'land', width + 'x' + height);
    assert.ok(own.words.includes('You defend') && own.words.includes('40%') && own.words.includes('Conquest'));
    const other = draw('Jovian');
    assert.ok(other.pick !== 'land' && other.words.includes('Dorset and Crimson only'));
    assert.ok(draw(null).words.includes('Join a faction first'));
    state.site = 0;
    const quiet = draw('Crimson');
    assert.ok(quiet.pick !== 'land' && quiet.words.includes('No fighting here'));
  }
});

test('the forward post follows deliveries and a cut route without moving the mission button', () => {
  const state = briefing();
  const region = 'nacre/east-pier',
    source = 'nacre/lantern-shoal';
  const regions = PLANETS.get('nacre')!.regions.map((id) => ({
    id,
    name: id === source ? 'Lantern Shoal' : 'East Pier',
    lon: 0,
    lat: 0,
  }));
  state.world = { ...state.world, regions };
  state.data.worlds[0] = state.at = state.world;
  state.site = regions.findIndex(({ id }) => id === region);
  state.level = 3;
  const empty = warWith({ region, attacker: 'Dorset', defender: 'Crimson' });
  const defense = warWith({ region, attacker: 'Lattice', defender: 'Crimson' });
  const deliver = (war: War, id: string, pledge: 'Crimson' | 'Dorset') =>
    report(war, { id, region, opened: HOUR_NOW, level: 0, pledges: [pledge], out: true }).war;
  const one = deliver(empty, 'a', 'Crimson');
  const built = deliver(one, 'b', 'Crimson');
  const staged = deliver(built, 'c', 'Dorset');
  const risk = warWith({ region: source, attacker: 'Dorset', defender: 'Crimson', bar: 0.99 });
  const threatened = { ...built, fronts: [...built.fronts, ...risk.fronts] };
  const cut = report(threatened, {
    id: 'lost',
    region: source,
    opened: HOUR_NOW,
    level: 0,
    pledges: ['Dorset'],
    out: true,
  }).war;
  const { paint, labels } = chart(state);
  for (const [width, height] of screens) {
    const { brief, stage } = layout(width, height);
    const see = (war: War | null, pledge: 'Crimson' | 'Dorset' | 'Jovian' = 'Crimson') => {
      state.theater = war && { war, hour: HOUR_NOW, pledge };
      labels.length = 0;
      paint.begin({ width, height, ratio: 1 }, stage, 0);
      drawHud(paint, state, width, height);
      const key = paint.pick(brief.x + brief.w * 0.72, height - 40);
      assert.equal(key, pledge === 'Jovian' ? 'no-landing' : 'land');
      return labels.map(([text]) => text);
    };
    assert.ok(!see(null).includes('FORWARD POST'));
    assert.ok(see(one).includes('1/2 loads'));
    assert.ok(see(defense).includes('Your whole squad must share a faction.'));
    const ready = see(built);
    for (const line of [
      'FORWARD POST',
      '2/2 loads',
      'Supplied',
      'From Lantern Shoal, Nacre',
      'Check for a flank landing.',
    ])
      assert.ok(ready.includes(line), line);
    assert.ok(see(staged, 'Dorset').includes('Your loads on capture  1/2'));
    assert.ok(!see(staged, 'Jovian').includes('Check for a flank landing.'));
    assert.ok(see(threatened).includes('Defend Lantern Shoal, Nacre'));
    const severed = see(cut);
    assert.ok(severed.includes('Lost Lantern Shoal, Nacre') && severed.some((line) => line.startsWith('Route cut')));
    assert.ok(!severed.includes('Check for a flank landing.'));
    const orbit = {
      region,
      front: HOUR_NOW,
      hour: HOUR_NOW,
      ends: HOUR_NOW + 6,
      until: HOUR_NOW + 9,
      attacker: 'Dorset',
      defender: 'Crimson',
      raid: 2,
      guard: 1,
      guardRuns: 2,
    } as const;
    const blockaded = see({ ...built, orbits: [{ ...orbit, winner: 'Dorset' }] });
    assert.ok(blockaded.includes('Blockaded') && blockaded.includes('Flank blocked. Other pads are open.'));
    assert.ok(!blockaded.includes('Supplied') && !blockaded.includes('Check for a flank landing.'));
    const protectedPost = see({ ...cut, orbits: [{ ...orbit, winner: 'Crimson', guard: 2, raidRuns: 3 }] });
    assert.ok(protectedPost.includes('Escorted') && protectedPost.includes('The fleet keeps it supplied.'));
    assert.ok(protectedPost.includes('Check for a flank landing.'));
    const unrelated = see({ ...built, orbits: [{ ...orbit, front: HOUR_NOW - 1, winner: 'Dorset' }] });
    assert.deepEqual(unrelated, ready);
  }
});

test('the keyboard and pad can page to the post above the fixed controls on a short screen', () => {
  const { data, world } = briefing();
  const region = 'nacre/east-pier';
  world.regions = [{ id: region, name: 'East Pier', lon: 0, lat: 0 }];
  const map = { hub: 'raum', sectors: [] };
  const state = initial(data, map);
  const navigation = new Navigation(state);
  const { paint, labels } = chart(state);
  const game = new Conquest(data, map, {}, {} as ConquestPass);
  Object.assign(game, { navigation, paint });
  const war = warWith({ region, attacker: 'Dorset', defender: 'Crimson' });
  game.tell({ war, pledge: 'Crimson', hour: HOUR_NOW });
  game.open(world.id);
  navigation.activate('details');
  const view = { width: 500, height: 280, ratio: 1 };
  game.step(0, view, [{ kind: 'key', key: 'PageDown', code: 'PageDown', down: true, repeat: false }], true);
  const title = labels.find(([text]) => text === 'FORWARD POST');
  assert.ok(title && state.scroll > 0);
  assert.ok(title[2] - state.scroll > layout(view.width, view.height).brief.y + title[3] / 2);
});

test('the projection clears the viewport and keeps travel, return and a single inspection reachable', () => {
  const state = briefing();
  const { paint } = chart(state);
  const locations = new Map<string, readonly [number, number]>();
  const hit = paint.hit.bind(paint);
  paint.hit = (id, x, y, w, h) => {
    locations.set(id, [x + w / 2, y + h / 2]);
    hit(id, x, y, w, h);
  };
  for (const [width, height] of screens) {
    for (const level of [0, 1, 2, 3] as const) {
      state.level = level;
      state.at = level >= 2 ? state.world : null;
      const field = plot(state, width, height);
      assert.equal(field.w, width);
      if (width >= height) assert.equal(field.h, height);
      paint.begin({ width, height, ratio: 1 }, field, 0);
      locations.clear();
      projection(paint, state, width, height, { x: width / 2 - 10, y: height / 2 - 10, w: 20, h: 20 });
      const expected = [
        level ? 'up' : 'bridge',
        'zoom-in',
        'zoom-out',
        ...(level < 2 ? ['layer-cycle'] : []),
        ...(level ? ['level-0'] : []),
        'index',
        'tools',
        'details',
        ...(level < 2 ? ['open-system'] : ['position']),
        level === 3 ? 'land' : level === 2 ? 'inspect' : 'warp',
      ];
      for (const id of expected) {
        const point = locations.get(id);
        assert.ok(point, id);
        assert.equal(paint.pick(...point), id, [width, height, level, id].join(' / '));
      }
      assert.ok(!locations.has('menu-panel'));
    }
  }
});
