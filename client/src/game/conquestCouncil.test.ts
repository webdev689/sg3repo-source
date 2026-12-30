import { campaignMail } from './campaignMail.ts';
import { projection } from './conquestDisplay.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { ConquestPass } from '../gpu/conquestPass.ts';
import { PLANETS } from '../../../shared/war/galaxy.ts';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';
import type { Reported } from '../net/warLink.ts';
import type { InputEvent } from '../platform/input.ts';
import { Conquest } from './conquest.ts';
import { ballot } from './conquestBallot.ts';
import { layout } from './conquestBars.ts';
import { drawCouncil } from './conquestCouncil.ts';
import { initial, Navigation } from './conquestInput.ts';
import { ChartPaint } from './conquestPaint.ts';
import { ChartPointer } from './conquestPointer.ts';
import type { Bounds, ChartState, Paint, World } from './conquestTypes.ts';
import { groundBits, type Theater } from './conquestWar.ts';
import { GalaxyPad } from './galaxyPad.ts';

const rows = readFileSync(new URL('../../../tools/stargrim/conquest-regions.tsv', import.meta.url), 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((row) => row.split('\t') as [string, string, string, string, string, string]);

const worlds: World[] = Array.from(PLANETS.values(), ({ id, system, terrain }) => ({
  id,
  system,
  kind: terrain,
  name: id[0]!.toUpperCase() + id.slice(1),
  seed: 5,
  ring: id === 'orra',
  regions: rows
    .filter(([, , planet]) => planet === id)
    .map(([, region, , name, lon, lat]) => ({ id: region, name, lon: Number(lon), lat: Number(lat) })),
}));
const data = {
  worlds,
  factions: [],
  sectors: [{ id: 'haven', name: 'Haven Reach' }],
  systems: [...new Set(worlds.map((world) => world.system))].map((id) => ({
    id,
    name: id,
    palette: 0,
    sector: 'haven',
  })),
};
const topology = { hub: 'tern', sectors: [] };
const atlas = { 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] } as const;
const key = (value: string): InputEvent => ({ kind: 'key', key: value, code: '', repeat: false, down: true });

function council() {
  const state = initial(data, topology);
  const sent: [number, string][] = [];
  const war = warWith();
  const round = war.councils!.Dorset;
  const choices = round.choices.map((order, i) => ({ ...order, votes: [1, 3, 6][i]! }));
  const previous = {
    region: choices[1]!.region,
    status: 'queued',
    opened: HOUR_NOW - 24,
    votes: 11,
    total: 14,
  } as const;
  const report: Reported = { ...war, councils: { ...war.councils!, Dorset: { ...round, choices, previous } } };
  const actions = {
    busy: false,
    back: (opened: number, region: string) => {
      sent.push([opened, region]);
    },
  };
  const theater: Theater = { war: report, pledge: 'Dorset', hour: HOUR_NOW + 4.25, council: actions };
  state.theater = theater;
  const navigation = new Navigation(state);
  const pointer = new ChartPointer();
  const input = (...events: InputEvent[]) => navigation.input(pointer.read(events), () => '', 1280, 720);
  const keys = (...values: string[]) => input(...values.map(key));
  return { state, navigation, keys, input, sent, report, choices, actions, theater, previous };
}

function screen(state: ChartState, width = 1280, height = 720) {
  const { stage, brief } = layout(width, height, state.modal === 'council');
  const paint = new ChartPaint(atlas, state.data);
  paint.begin({ width, height, ratio: 1 }, stage, 0);
  const labels: Parameters<Paint['text']>[] = [];
  const worlds: Parameters<Paint['planet']>[] = [];
  const hits = new Map<string, Bounds>();
  const write = paint.text.bind(paint),
    planet = paint.planet.bind(paint),
    hit = paint.hit.bind(paint);
  paint.text = (...args) => {
    labels.push(args);
    write(...args);
  };
  paint.planet = (...args) => {
    worlds.push(args);
    planet(...args);
  };
  paint.hit = (id, x, y, w, h) => {
    hits.set(id, { x, y, w, h });
    hit(id, x, y, w, h);
  };
  if (state.modal === 'council') drawCouncil(paint, state, width, height, stage, brief);
  else projection(paint, { ...state, tools: true }, width, height);
  return { paint, hits, labels, words: labels.map(([line]) => line), worlds, stage, brief };
}

test('real region, holdings, timed public counts, outcome and all targets fit the chart from phone to wide screen', () => {
  const { state, navigation, choices } = council();
  for (const [width, height] of [
    [320, 568],
    [500, 280],
    [568, 320],
    [528, 270],
    [595, 270],
    [640, 360],
    [844, 390],
    [768, 1024],
    [950, 540],
    [1024, 768],
    [1280, 720],
    [1440, 900],
    [1920, 810],
  ] as const) {
    const menu = screen(state, width, height);
    const button = menu.hits.get('council')!;
    assert.equal(menu.paint.pick(button.x + 10, button.y + 10), 'council');
    const find = menu.hits.get('index')!;
    assert.equal(menu.paint.pick(find.x + 10, find.y + 10), 'index');
    if (width >= 475) assert.ok(menu.words.includes('Council'));
    navigation.activate('council');
    const { paint, hits, labels, words, worlds, stage, brief } = screen(state, width, height);
    assert.equal(hits.size, 5);
    for (const [id, { x, y, w, h }] of hits) {
      assert.ok(h >= 35 && x >= 0 && x + w <= width && y >= 0 && y + h <= height, id + ' ' + width + 'x' + height);
      assert.equal(paint.pick(x + 1, y + 1), id);
      assert.equal(paint.pick(x + w - 1, y + h - 1), id);
      if (id !== 'dir-close') assert.ok(x >= brief.x && y >= brief.y);
    }
    for (const [word, x, y, size, , face, align, limit = Infinity] of labels) {
      const span = Math.min(limit, paint.width(word, size, face));
      const left = x - span * (align === 'center' ? 0.5 : align === 'right' ? 1 : 0);
      assert.ok(
        span > 0 && left >= 0 && left + span <= width + 0.01 && y - size / 2 >= 0 && y + size / 2 <= height,
        word + '/' + width,
      );
    }
    assert.ok(words.includes('19h 45m left'));
    assert.ok(words.some((line) => line.includes('Queued') && line.includes('11 of 14')));
    assert.ok(words.some((line) => line.includes('1 vote') && !line.includes('1 votes')));
    assert.ok(words.some((line) => line.includes('60%')));
    assert.ok(words.includes('Play at least half the mission.'));
    const [world, x, y, , , , , region, ground] = worlds[0]!;
    assert.equal(world.regions[region! - 1]!.id, choices[0]!.region);
    assert.deepEqual(ground, groundBits(state.theater, world.id));
    assert.equal(paint.pick(x, y), '');
    assert.ok(y >= stage.y && y < stage.y + stage.h);
    navigation.activate('dir-close');
  }
});

test('keys and controller preview only. Explicit support contacts the account and preserves ship, plan and landing', () => {
  const { state, navigation, keys, input, sent, choices } = council();
  state.guest = true;
  state.landing = { at: 'tern/cold-harbor', world: 'Tern', site: 'Cold Harbor' };
  state.chosen = { at: state.landing.at, locked: true };
  state.scroll = 61;
  const { world, at, site, landing, chosen, level, scroll } = state;
  keys('C', 'ArrowDown');
  assert.equal(ballot(state)?.preview?.order.region, choices[1]!.region);
  const pad = new GalaxyPad();
  const tapped = (id: number) => {
    const pressed = Array.from({ length: 17 }, (_entry, i) => i === id);
    input(
      ...pad.read([], { standard: true, buttons: pressed.map(Number), pressed, axes: [0, 0, 0, 0] }, [], 0.1, {
        width: 1280,
        height: 720,
        ratio: 1,
      }),
    );
  };
  tapped(13);
  assert.equal(ballot(state)?.preview?.order.region, choices[2]!.region);
  for (const id of ['land', 'inspect', 'warp', 'bridge', 'dir-world-parch', 'dir-front-tern/chain-ridge'])
    navigation.activate(id);
  assert.deepEqual(sent, []);
  keys('Enter');
  assert.deepEqual(sent, [[HOUR_NOW, choices[2]!.region]]);
  assert.equal(ballot(state)?.total, 10);
  assert.equal(ballot(state)?.mine, undefined);
  tapped(1);
  assert.equal(state.modal, '');
  assert.equal(navigation.closed, false);
  assert.deepEqual(
    [state.world, state.at, state.site, state.landing, state.chosen, state.level, state.scroll],
    [world, at, site, landing, chosen, level, scroll],
  );
  assert.equal(state.course, undefined);
  assert.equal(state.plan, undefined);
});

test('touch opens, inspects and confirms through safe-area coordinates. A drag cannot commit', () => {
  const { state, theater, sent, choices, report, actions } = council();
  const map = new Conquest(data, topology, atlas, { draw() {} } as unknown as ConquestPass);
  const size = { width: 1400, height: 760, ratio: 2, safe: [10, 32, 10, 28] as const };
  const width = 640,
    height = 360;
  assert.deepEqual(map.tell(theater), []);
  assert.ok(campaignMail({ ...theater, hour: report.hour }).some((line) => line.body.includes('War Council open')));
  assert.deepEqual(map.tell({ ...theater, war: { ...report } }), []);
  map.open('tern');
  const tap = (box: Bounds, drag = false) => {
    const x = box.x + box.w / 2 + 28,
      y = box.y + box.h / 2 + 10;
    const press = (phase: 'down' | 'move' | 'up', shift = 0): InputEvent => ({
      kind: 'pointer',
      type: 'touch',
      phase,
      id: 1,
      x: x + shift,
      y,
      button: 0,
    });
    assert.equal(
      map.step(100, size, drag ? [press('down'), press('move', 16), press('up')] : [press('down'), press('up')], true),
      false,
    );
    map.draw({} as GPUTexture, size, true);
  };
  tap(screen(state, width, height).hits.get('tools')!);
  tap(screen(state, width, height).hits.get('council')!);
  const navigation = new Navigation(state);
  navigation.activate('council');
  const vote = ballot(state)!;
  const { hits } = screen(state, width, height);
  tap(hits.get(vote.choices[1]!.id)!);
  const button = hits.get(vote.action)!;
  tap(button, true);
  assert.deepEqual(sent, []);
  tap(button);
  assert.deepEqual(sent, [[HOUR_NOW, choices[1]!.region]]);
  assert.equal(map.asked(), undefined);
  assert.equal(map.course, undefined);
  actions.busy = true;
  tap(button);
  assert.equal(sent.length, 1);
  const mine = { opened: HOUR_NOW, region: choices[1]!.region, counted: false, faction: 'Dorset' } as const;
  assert.deepEqual(map.tell({ ...theater, war: { ...report, ballot: mine } }), []);
  const counted = { ...theater, war: { ...report, ballot: { ...mine, counted: true } } };
  assert.deepEqual(map.tell(counted), []);
  assert.ok(campaignMail({ ...counted, hour: report.hour }).some((line) => line.body.includes('counted your vote')));
  assert.deepEqual(map.tell({ ...counted, war: { ...counted.war } }), []);
});

test('busy, offline, stale, expired, invalidated and locked proposals cannot be submitted through a cached action', () => {
  const { state, keys, report, theater, actions, navigation, sent, choices } = council();
  keys('c');
  const oldAction = ballot(state)!.action;
  const mine = { opened: HOUR_NOW, region: choices[0]!.region, counted: false, faction: 'Dorset' } as const;
  const next = { ...report.councils!.Dorset, opened: HOUR_NOW + 24, ends: HOUR_NOW + 48 };
  const changed: [Theater, string][] = [
    [{ ...theater, council: { ...actions, busy: true } }, 'Sending your vote'],
    [{ ...theater, war: { ...report, ballot: mine } }, 'Voted / Win to count it'],
    [{ ...theater, war: { ...report, ballot: { ...mine, counted: true } } }, 'Vote counted'],
    [{ ...theater, war: { ...report, ballot: { ...mine, faction: 'Jovian', counted: true } } }, 'Vote counted'],
    [{ ...theater, war: { ...report, rests: { [mine.region]: HOUR_NOW + 1 }, ballot: mine } }, 'Target unavailable'],
    [{ ...theater, hour: HOUR_NOW + 24 }, 'Council closed'],
    [
      { ...theater, hour: HOUR_NOW + 24, war: { ...report, councils: { ...report.councils!, Dorset: next } } },
      'Choose a target',
    ],
    [{ war: report, hour: HOUR_NOW, pledge: 'Dorset' }, 'Sign in to vote'],
    [{ ...theater, pledge: null }, 'Join a faction to attend its War Council.'],
    [
      {
        ...theater,
        war: { ...report, councils: { ...report.councils!, Dorset: { ...next, opened: HOUR_NOW, choices: [] } } },
      },
      'No targets',
    ],
  ];
  for (const [snapshot, label] of changed) {
    state.theater = snapshot;
    const { words, hits } = screen(state);
    assert.ok(words.includes(label), label);
    if (label === 'Target unavailable') assert.ok(words.some((line) => line.includes('Choose again')));
    assert.ok(![...hits.keys()].some((id) => id.startsWith('dir-back-')));
    navigation.activate(oldAction);
    keys('Enter');
    assert.equal(sent.length, 0);
  }
  state.theater = null;
  assert.ok(screen(state).words.includes('Waiting for the War Council report.'));
  navigation.activate(oldAction);
  keys('Enter', 'Escape', 'c');
  assert.equal(sent.length, 0);
  assert.equal(state.modal, '');
});

test('a pending order can be changed before counting, even from a differently pledged commander', () => {
  const { state, theater, report, actions, keys, sent, choices } = council();
  const mine = {
    opened: HOUR_NOW,
    region: report.councils!.Jovian.choices[0]!.region,
    counted: false,
    faction: 'Jovian',
  } as const;
  state.theater = {
    ...theater,
    war: { ...report, ballot: mine },
    council: { ...actions, error: 'Choice unconfirmed.' },
  };
  keys('c', 'ArrowRight');
  const { words } = screen(state);
  assert.ok(words.some((line) => line.includes('Switch to Dorset')));
  assert.ok(words.includes('Choice unconfirmed.'));
  keys('Enter');
  assert.deepEqual(sent, [[HOUR_NOW, choices[1]!.region]]);
  assert.deepEqual(ballot(state)?.mine, mine);
});

test('a launched offensive leads back to the real front without warping. A stale shortcut does nothing', () => {
  const { state, navigation, keys, report, theater, previous, sent, choices } = council();
  const region = previous.region;
  const { fronts } = warWith({ region, attacker: 'Dorset', defender: choices[1]!.defender });
  const latest = { ...report.councils!.Dorset, previous: { ...previous, status: 'launched' as const } };
  const active = { ...theater, war: { ...report, fronts, councils: { ...report.councils!, Dorset: latest } } };
  const id = 'dir-order-' + region;
  keys('c');
  assert.ok(!screen(state).hits.has(id));
  state.theater = active;
  assert.ok(screen(state).hits.has(id));
  state.theater = theater;
  navigation.activate(id);
  assert.equal(state.modal, 'council');
  state.theater = active;
  navigation.activate(id);
  assert.equal(state.world.regions[state.site]!.id, region);
  assert.equal(state.modal, '');
  assert.equal(state.level, 2);
  state.at = state.world;
  keys('c', 'f');
  assert.equal(state.level, 3);
  assert.equal(state.course, undefined);
  assert.equal(state.plan, undefined);
  assert.deepEqual(sent, []);
});

test('two live orders have separate map shortcuts, never a second vote', () => {
  const { state, keys, report, theater, previous, choices, sent } = council();
  const reserve = {
    ...previous,
    opened: previous.opened - 24,
    region: choices[2]!.region,
    status: 'launched' as const,
  };
  const latest = { ...report.councils!.Dorset, previous: { ...previous, status: 'launched' as const }, reserve };
  const { fronts } = warWith(
    ...[1, 2].map((index) => ({
      region: choices[index]!.region,
      attacker: 'Dorset' as const,
      defender: choices[index]!.defender,
    })),
  );
  state.theater = { ...theater, war: { ...report, fronts, councils: { ...report.councils!, Dorset: latest } } };
  keys('c');
  for (const [width, height] of [
    [640, 360],
    [412, 850],
    [1280, 720],
  ] as const) {
    const { hits, paint } = screen(state, width, height);
    for (const region of [previous.region, reserve.region]) {
      const id = 'dir-order-' + region;
      const box = hits.get(id)!;
      assert.equal(paint.pick(box.x + 4, box.y + box.h / 2), id);
    }
  }
  keys('r');
  assert.equal(state.world.regions[state.site]!.id, reserve.region);
  assert.equal(state.course, undefined);
  assert.deepEqual(sent, []);
});
