import { projection } from './conquestDisplay.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Fleets, Orbit } from '../../../shared/war/fleet.ts';
import { PLANETS } from '../../../shared/war/galaxy.ts';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';
import type { ConquestPass } from '../gpu/conquestPass.ts';
import type { InputEvent } from '../platform/input.ts';
import { fleetIcon } from './chartHulls.ts';
import { Conquest } from './conquest.ts';
import { layout } from './conquestBars.ts';
import { supplyCard } from './conquestSupply.ts';
import { drawFleets, fleetTarget } from './conquestFleets.ts';
import { localFleet, warOver } from './conquestFronts.ts';
import { initial, Navigation } from './conquestInput.ts';
import { ChartPaint } from './conquestPaint.ts';
import { ChartPointer } from './conquestPointer.ts';
import type { Bounds, ChartState, Paint } from './conquestTypes.ts';
import { groundBits, type Theater } from './conquestWar.ts';
import { GalaxyPad } from './galaxyPad.ts';

const atlas = { 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] } as const;
const topology = { hub: 'tern', sectors: [] };
const places = readFileSync(new URL('../../../tools/stargrim/conquest-regions.tsv', import.meta.url), 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((row) => row.split('\t'));
const data = {
  worlds: ['Nacre', 'Tern', 'Juniper'].map((name) => {
    const id = name.toLowerCase();
    const regions = places
      .filter((row) => row[2] === id)
      .map((row) => ({
        id: row[1]!,
        name: row[3]!,
        lon: Number(row[4]),
        lat: Number(row[5]),
      }));
    return { id, name, system: 'vesper', regions, seed: 5, ring: false, kind: PLANETS.get(id)!.terrain };
  }),
  sectors: [{ id: 'haven', name: 'Haven Reach' }],
  systems: [{ id: 'vesper', name: 'Vesper', sector: 'haven', palette: 0 }],
  factions: [],
};

function chart() {
  const state = initial(data, topology);
  const region = 'nacre/east-pier',
    front = HOUR_NOW;
  const battle: Orbit = {
    region,
    front,
    hour: front,
    ends: front + 6,
    until: front + 9,
    attacker: 'Jovian',
    defender: 'Crimson',
    raid: 0,
    guard: 1,
  };
  const common = {
    region,
    front,
    at: 'nacre',
    route: [],
    since: front,
    until: battle.ends,
    council: false,
    hull: [100, 79, 40],
  } as const;
  const fleets: Fleets = {
    Crimson: { ...common, faction: 'Crimson', order: 'escort' },
    Jovian: { ...common, faction: 'Jovian', order: 'invasion', council: true },
    Saturnian: {
      ...common,
      faction: 'Saturnian',
      order: 'recovery',
      hull: [50, 0, 20],
      region: 'juniper/sower-fen',
      front: null,
      route: ['tern', 'juniper'],
      until: front + 2,
    },
    Dorset: { ...common, faction: 'Dorset', order: 'patrol', region: 'tern/cold-harbor', at: 'tern', front: null },
  };
  const war = {
    ...warWith({ region, attacker: battle.attacker, defender: battle.defender }),
    fleets,
    orbits: [battle],
  };
  const theater: Theater = { war, hour: front + 0.5, pledge: 'Jovian' };
  state.theater = theater;
  const navigation = new Navigation(state);
  const pointer = new ChartPointer();
  const input = (...events: InputEvent[]) => navigation.input(pointer.read(events), () => '', 1280, 720);
  const keys = (...values: string[]) =>
    input(...values.map((key): InputEvent => ({ kind: 'key', key, code: '', down: true, repeat: false })));
  return { state, navigation, keys, input, theater, war, battle, fleets };
}

function screen(state: ChartState, width = 1280, height = 720, tools = false) {
  const { stage, brief } = layout(width, height, state.modal === 'fleets');
  const paint = new ChartPaint(atlas, data);
  paint.begin({ width, height, ratio: 1 }, stage, 0);
  const labels: Parameters<Paint['text']>[] = [],
    planets: Parameters<Paint['planet']>[] = [];
  const icons: string[] = [];
  const image = paint.image.bind(paint);
  paint.image = (...args) => {
    icons.push(args[0]);
    image(...args);
  };
  const hits = new Map<string, Bounds>();
  const hit = paint.hit.bind(paint);
  paint.hit = (id, x, y, w, h) => {
    hits.set(id, { x, y, w, h });
    hit(id, x, y, w, h);
  };
  paint.text = (...args) => {
    labels.push(args);
  };
  paint.planet = (...args) => {
    planets.push(args);
  };
  if (state.modal === 'fleets') drawFleets(paint, state, width, height, stage, brief);
  else {
    projection(paint, { ...state, tools }, width, height);
  }
  return { paint, stage, brief, labels, planets, hits, icons, words: labels.map(([text]) => text) };
}

test('the Fleets panel uses the selected flagship both on station and on a jump', () => {
  const { state, keys, navigation, fleets } = chart();
  keys('l');
  for (const { faction } of Object.values(fleets)) {
    navigation.activate('dir-fleet-' + faction);
    const { icons } = screen(state);
    assert.deepEqual(
      icons.filter((key) => key.startsWith('icon-ship-')),
      [fleetIcon(fleets[faction])],
    );
  }
});

test('disable, loss and field repair change the visible hull without retiring the order', () => {
  const { state, keys, navigation, fleets, theater, war } = chart();
  keys('l');
  const contact = (faction: 'Saturnian' | 'Dorset', hull: number[]) => {
    state.theater = { ...theater, war: { ...war, fleets: { ...fleets, [faction]: { ...fleets[faction], hull } } } };
    navigation.activate('dir-fleet-' + faction);
    const { icons, words, paint } = screen(state);
    assert.ok(words.includes(faction.toUpperCase() + ' FIRST FLEET'));
    const markers = () => icons.filter((key) => key.startsWith('icon-ship'));
    const panel = markers();
    if (faction === 'Dorset') {
      icons.length = 0;
      const spot = { world: data.worlds[1]!, known: undefined, x: 200, y: 150, globe: 16, mini: false };
      warOver(paint, state, [spot], 500);
      assert.deepEqual(markers(), panel, 'the single fleet at Tern agrees with the panel');
    }
    return panel;
  };
  for (const faction of ['Saturnian', 'Dorset'] as const) {
    assert.deepEqual(contact(faction, [0, 0, 80]), ['icon-ship']);
    assert.deepEqual(contact(faction, [0, 0, 0]), []);
    assert.deepEqual(contact(faction, [25, 0, 0]), ['icon-ship-' + faction]);
  }
});

test('all four fleet rows, close, locate and the existing chart tools fit from portrait to ultrawide', () => {
  const { state, keys, battle } = chart();
  for (const [width, height] of [
    [320, 568],
    [500, 280],
    [568, 320],
    [640, 360],
    [844, 390],
    [768, 1024],
    [950, 540],
    [1024, 768],
    [1280, 720],
    [1440, 900],
    [1920, 810],
  ] as const) {
    const tools = screen(state, width, height, true);
    for (const id of [state.level ? 'up' : 'bridge', 'index', 'legend', 'war', 'fleets', 'council']) {
      const { x, y, w, h } = tools.hits.get(id)!;
      assert.equal(tools.paint.pick(x + w / 2, y + h / 2), id);
    }
    keys('L');
    const { paint, brief, hits, labels, planets, words } = screen(state, width, height);
    assert.equal(hits.size, 6);
    for (const [id, { x, y, w, h }] of hits) {
      assert.ok(h >= 35 && x >= 0 && x + w <= width && y >= 0 && y + h <= height, id + ' at ' + width);
      assert.equal(paint.pick(x + 1, y + 1), id);
      assert.equal(paint.pick(x + w - 1, y + h - 1), id);
      if (id !== 'dir-close') assert.ok(x >= brief.x && y >= brief.y);
    }
    for (const [word, x, y, size, , face, align, limit = Infinity] of labels) {
      const span = Math.min(limit, paint.width(word, size, face));
      const left = x - span * (align === 'center' ? 0.5 : align === 'right' ? 1 : 0);
      assert.ok(
        span > 0 && left >= 0 && left + span <= width + 0.01 && y - size / 2 >= 0 && y + size / 2 <= height,
        word + ' at ' + width,
      );
    }
    const [planet, , , , , , , site, bits] = planets[0]!;
    assert.equal(planet.regions[site! - 1]!.id, battle.region);
    assert.deepEqual(bits, groundBits(state.theater, planet.id));
    for (const word of [
      'JOVIAN FIRST FLEET',
      'East Pier, Nacre',
      '5h 30m',
      'Council / Invasion',
      'Pending',
      '0/2 · No runs',
      '1/2 · 1 run',
      'Next run with C · tie     Without C · trail',
      'Raid / Hold post C, win and extract.',
      '100%',
      '79%',
      '40%',
      'Locate East Pier',
    ])
      assert.ok(words.includes(word), word);
    keys('Escape');
  }
});

test('keys and pad follow the live target without moving the ship or replacing a party landing', () => {
  const { state, keys, navigation, input, battle } = chart();
  state.guest = true;
  state.landing = { at: 'tern/cold-harbor', world: 'Tern', site: 'Cold Harbor' };
  state.chosen = { at: state.landing.at, locked: true };
  state.scroll = 103;
  const { world, site, level, scroll, at, landing, chosen } = state;
  keys('l', 'ArrowLeft');
  assert.ok(screen(state).words.includes('Guard / Hold post C, win and extract.'));
  const pad = new GalaxyPad();
  const tap = (id: number) => {
    const pressed = Array.from({ length: 17 }, (_unused, index) => index === id);
    input(
      ...pad.read([], { standard: true, buttons: pressed.map(Number), pressed, axes: [0, 0, 0, 0] }, [], 0.1, {
        width: 1280,
        height: 720,
        ratio: 1,
      }),
    );
  };
  tap(13);
  tap(15);
  const route = screen(state);
  assert.deepEqual(
    route.planets.map(([world]) => world.id),
    ['nacre', 'tern', 'juniper'],
  );
  for (const word of ['Next jump in 30m', '1h 30m', '0%']) assert.ok(route.words.includes(word));
  for (const id of ['land', 'warp', 'bridge', 'dir-world-tern', 'dir-front-' + battle.region]) navigation.activate(id);
  tap(1);
  assert.deepEqual([state.world, state.site, state.level, state.scroll], [world, site, level, scroll]);
  keys('l', 'Enter');
  assert.equal(state.level, 2);
  assert.equal(state.world.regions[state.site]!.id, battle.region);
  keys('l', 'PageDown', 'PageDown', 'Enter');
  assert.equal(state.world, at);
  assert.equal(state.level, 3);
  assert.equal(state.landing, landing);
  assert.equal(state.chosen, chosen);
  assert.equal(state.course, undefined);
  assert.equal(state.plan, undefined);
  assert.equal(navigation.closed, false);
});

test('stale identities and missing reports never redirect Locate to a replacement order', () => {
  const { state, keys, navigation, theater, war, fleets, battle } = chart();
  keys('l');
  const jump = fleetTarget(state)!;
  state.theater = {
    ...theater,
    war: { ...war, fleets: { ...fleets, Jovian: { ...fleets.Jovian, since: battle.hour + 1 } } },
  };
  navigation.activate(jump.id);
  assert.equal(state.modal, 'fleets');
  state.theater = {
    ...theater,
    war: { ...war, fronts: war.fronts.map((front) => ({ ...front, opened: battle.front + 1 })) },
  };
  assert.equal(fleetTarget(state), undefined);
  assert.ok(screen(state).words.includes('Order unavailable'));
  navigation.activate(jump.id);
  keys('Enter');
  assert.equal(state.modal, 'fleets');
  state.theater = null;
  const { words, hits } = screen(state);
  assert.ok(words.includes('Waiting for fleet reports.'));
  assert.deepEqual([...hits.keys()], ['dir-close']);
  keys('Escape');
  assert.equal(state.modal, '');
  assert.equal(state.level, 0);
});

test('a live watch turns into control, a draw or a repair berth on new reports', () => {
  const { state, keys, theater, war, battle, fleets, navigation } = chart();
  keys('l', 'ArrowLeft');
  const update = (orbit: Orbit, hour: number) => {
    state.theater = { ...theater, war: { ...war, orbits: [orbit] }, hour };
    return screen(state).words;
  };
  assert.ok(update({ ...battle, guard: 2 }, battle.hour + 1).includes('Guard complete / Awaiting result'));
  const tied = update({ ...battle, guard: 2, raid: 2, guardRuns: 4 }, battle.hour + 2);
  assert.ok(tied.includes('2/2 · 2 runs') && tied.includes('2/2 · 4 runs'));
  assert.ok(tied.includes('Jovian leads. It took fewer runs.'));
  assert.ok(update(battle, battle.ends).includes('Awaiting report'));
  assert.ok(update({ ...battle, winner: null }, battle.ends + 1).includes('Unopposed'));
  const win = update({ ...battle, raidRuns: 1, winner: 'Crimson' }, battle.ends + 1);
  assert.ok(win.includes('Crimson controls orbit') && win.includes('2h 0m'));
  assert.ok(update({ ...battle, guard: 0, winner: null }, battle.ends + 1).includes('No extractions'));
  assert.ok(update({ ...battle, raid: 1, winner: null }, battle.ends + 1).includes('Orbit tied'));
  const leading = update({ ...battle, raid: 2, raidRuns: 3 }, battle.hour + 1);
  assert.ok(leading.includes('100%') && leading.includes('67%') && leading.includes('LEADS'));
  assert.ok(leading.includes('Next run with C · lead     Without C · trail'));
  const full = update({ ...battle, raid: 2, guard: 2 }, battle.hour + 1);
  assert.ok(full.includes('Same number of runs. Neither side leads.') && !full.includes('LEADS'));
  navigation.activate('dir-fleet-Saturnian');
  const docked = { ...fleets.Saturnian, at: 'juniper', route: [], until: battle.hour + 5 };
  state.theater = { ...theater, war: { ...war, fleets: { ...fleets, Saturnian: docked } }, hour: battle.hour + 2 };
  const { words } = screen(state);
  assert.ok(words.includes('REPAIR') && words.includes('3h 0m') && words.includes('Repairing damaged hulls.'));
});

test('the world shortcut and chart marker show only forces in orbit and prefer the local pledge', () => {
  const { state, navigation, keys } = chart();
  state.level = 3;
  const { paint, hits } = screen(state, 320, 568);
  const local = localFleet(state)!;
  assert.deepEqual(local.forces, ['Crimson', 'Jovian']);
  const { x, y, w, h } = hits.get(local.id)!;
  navigation.activate(paint.pick(x + w / 2, y + h / 2));
  assert.ok(screen(state).words.includes('JOVIAN FIRST FLEET'));
  keys('Escape');
  const icons: string[] = [];
  paint.image = (name) => {
    icons.push(name);
  };
  const spots = data.worlds.map((world, i) => ({
    world,
    known: undefined,
    x: 100 + i * 70,
    y: 140,
    globe: 16,
    mini: false,
  }));
  warOver(paint, state, spots, 500);
  assert.deepEqual(
    icons.filter((name) => name.startsWith('icon-ship')),
    ['icon-ship', 'icon-ship-Dorset'],
  );
});

test('a crowded projection shifts the fleet clear of a neighbouring planet label', () => {
  const { state } = chart();
  const { paint } = screen(state, 640, 360);
  const label = { x: 105, y: 97, w: 83, h: 42 };
  const obstacles = [label];
  const pins: number[] = [];
  paint.image = (name, x) => {
    if (name === 'icon-ship') pins.push(x);
  };
  warOver(paint, state, [{ world: state.world, known: undefined, x: 200, y: 150, globe: 16, mini: false }], 500, {
    box: { x: 0, y: 0, w: 640, h: 360 },
    obstacles,
  });
  assert.equal(pins.length, 1);
  const second = obstacles[1]!;
  assert.ok(second.x > label.x + label.w || second.y > label.y + label.h);
});

test('touch uses safe area coordinates, ignores a dragged order and preserves the original mission', () => {
  const { state, theater, keys } = chart();
  const map = new Conquest(data, topology, atlas, { draw() {} } as unknown as ConquestPass);
  const size = { width: 1400, height: 760, ratio: 2, safe: [10, 32, 10, 28] as const };
  map.tell(theater);
  map.open('nacre');
  const landing = { at: 'nacre/east-pier', site: 'East Pier', world: 'Nacre' };
  map.settle(landing);
  const tap = ({ x, y, w, h }: Bounds, drag = false) => {
    const press = (phase: 'down' | 'move' | 'up', shift = 0): InputEvent => ({
      kind: 'pointer',
      type: 'touch',
      phase,
      id: 1,
      x: x + w / 2 + 28 + shift,
      y: y + h / 2 + 10,
      button: 0,
    });
    assert.equal(
      map.step(100, size, drag ? [press('down'), press('move', 16), press('up')] : [press('down'), press('up')], true),
      false,
    );
    map.draw({} as GPUTexture, size, true);
  };
  tap(screen(state, 640, 360).hits.get('tools')!);
  tap(screen(state, 640, 360, true).hits.get('fleets')!);
  keys('l');
  const { hits } = screen(state, 640, 360);
  tap(hits.get('dir-fleet-Saturnian')!);
  const locate = hits.get(fleetTarget(state)!.id)!;
  tap(locate, true);
  tap(hits.get('dir-fleet-Crimson')!);
  tap(locate);
  assert.equal(map.landing, landing);
  assert.equal(map.course, undefined);
  assert.equal(map.asked(), undefined);
  const enter: InputEvent = { kind: 'key', key: 'Enter', code: '', down: true, repeat: false };
  assert.equal(map.step(120, size, [enter], true), false);
  assert.deepEqual(map.asked(), landing);
});

test('the chart names regional defenses and the nearest repair deadlines, hiding them on Lattice fronts', () => {
  const { state, war, theater, battle } = chart();
  const { region } = battle;
  state.level = 3;
  state.site = state.world.regions.findIndex((one) => one.id === region);
  const field = {
    sites: [
      { post: 3, owner: 'Jovian' as const, until: HOUR_NOW + 72 },
      { post: 0, until: HOUR_NOW + 2 },
    ],
    wrecks: [],
    craters: [],
    crossing: HOUR_NOW + 5,
  };
  const changed = { ...war, battlefields: { [region]: field } };
  state.theater = { ...theater, war: changed };
  const lines = () => supplyCard(state, false, false)!.lines;
  assert.match(lines().join(' '), /Jovian defenses · 1.*Post repairs.*Bridge reopens/);
  state.theater = {
    ...theater,
    war: { ...changed, fronts: warWith({ region, attacker: 'Lattice', defender: 'Crimson' }).fronts },
  };
  assert.doesNotMatch(lines().join(' '), /defenses|repairs|Bridge/);
});
