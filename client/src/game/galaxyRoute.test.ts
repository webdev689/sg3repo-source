import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Keel } from '../mission/keel/keel.ts';
import { basis, project } from '../mission/render/geometry.ts';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import { BRIDGE_Z, CHART_GLASS } from '../platform/vessel.ts';
import { controls, hear } from './controls.ts';
import { HomeRoute } from './homeRoute.ts';
import { type ConsoleView, GalaxyRoute } from './galaxyRoute.ts';
import { chart } from './conquestJourneyForTests.ts';
import { watchChart } from './watchChart.ts';
import { stationButton } from './deckStation.ts';
import { atTable, chartLens, chartPane, hitsGlass, projectionLayout } from './galaxyTable.ts';
import { fileOf, key, padOf, pointer, runAt, shellAt, VIEW } from './shellForTests.ts';
import type { MenuSaid } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';
import type { Layers } from './layers.ts';

const lens = { x: 0, y: 1.61, z: BRIDGE_Z + 2.68, yaw: 0, pitch: -0.29, fov: 1.04 };
const ship = () => fileOf({ cleared: true, save: 'orbit', planet: 'Raum' });
const player = { ...runAt('orbit').p, ...lens };
const site = { at: 'raum/yard', site: 'Yard', world: 'Raum' };

function table(steady = false) {
  const { shell, asked, score } = shellAt('orbit', { profile: ship(), p: player });
  shell.prefs = { ...shell.prefs, steady };
  const logs: string[] = [];
  const received: InputEvent[] = [];
  const news: string[] = [];
  const announced: string[] = [];
  /** The site a mission is asked for at, in the next frame of the open chart. */
  const asks: NonNullable<ConsoleView['landing']>[] = [];
  const platform = {
    ...{ view: VIEW, pad: null as Pad | null, sound: { score() {} } },
    menus: (said: MenuSaid) => {
      if (said.kind === 'news') news.push(said.text);
      if (said.kind === 'announce') announced.push(said.text);
    },
  };
  const home = new HomeRoute(platform as unknown as Platform, () =>
    Promise.resolve({ canBoard: () => true, draw() {} }),
  );
  const pane = {} as GPUTexture;
  const projections: Float32Array[] = [];
  const view: ConsoleView = {
    landing: undefined,
    settle(site?: ConsoleView['landing']) {
      Object.assign(this, { landing: site });
    },
    asked: () => asks.splice(0)[0],
    course: undefined,
    tell: (theater) => (theater ? ['You can no longer land at South Cut. Plan another mission.'] : []),
    open(planet) {
      logs.push('open ' + planet);
    },
    glass(target, planet, _now, _steady, projecting) {
      assert.equal(target, pane);
      logs.push((projecting ? 'emitter ' : 'glass ') + planet);
    },
    step(_now, _size, events) {
      received.push(...events);
      return events.some((event) => event.kind === 'key' && event.down && ['b', 'Escape'].includes(event.key));
    },
    draw(_target, size, _steady, _stamps, aboveBridge) {
      assert.deepEqual(size, aboveBridge ? projectionLayout(VIEW).settled : projectionLayout(VIEW).moving);
      logs.push(aboveBridge ? 'full' : 'pane');
    },
  };
  let unavailable = false;
  const route = new GalaxyRoute({} as GPUDevice, platform, { glyphs: {} }, () => {
    if (unavailable) return Promise.reject(Error('Unavailable chart'));
    return Promise.resolve({
      map: view,
      glass: pane,
      focus: {
        draw(_target: GPUTexture, _corners: Float32Array, paint: (surface: GPUTexture) => void) {
          projections.push(_corners.slice());
          paint({} as GPUTexture);
        },
        release() {},
      },
    });
  });
  route.fit(VIEW);
  route.lens(lens);
  let now = 0;
  const frame = (...events: InputEvent[]) => {
    now += 100;
    const filtered = route.active ? events : home.deckInput(shell, REF_SCREEN, 0.1, events);
    if (home.active) return false;
    const consumed = route.step(shell, REF_SCREEN, now, filtered);
    if (consumed) home.leaveDeckInput();
    else {
      hear(shell, route.deckEvents, VIEW, now / 1000);
      controls(shell, platform.pad);
    }
    return consumed;
  };
  const wait = (n = 9) => {
    for (let i = 0; i < n; i++) frame();
  };
  return {
    route,
    view,
    projections,
    news,
    announced,
    asks,
    frame,
    home,
    shell,
    logs,
    score,
    asked,
    wait,
    platform,
    received,
    fail: (value: boolean) => {
      unavailable = value;
    },
  };
}

test('First Watch only sees the settled chart, even on the first frame of a return', async () => {
  const { route, view, frame, wait } = table();
  const { state } = chart();
  Object.assign(view, { signalState: state });
  await route.prepare();
  assert.equal(route.openChart, undefined);
  frame(key('e'));
  assert.equal(route.openChart, undefined);
  wait();
  assert.equal(route.openChart, state);
  watchChart(state, { touch: true }, 'intel');
  assert.ok(state.firstWatch);
  frame(key('b'));
  assert.equal(route.openChart, undefined);
  assert.equal(state.firstWatch, undefined);
  assert.equal(route.full, true);
});

test('the open chart follows the active input when a player changes devices mid-lesson', async () => {
  const { route, view, frame, shell, platform } = table(true);
  const { state, activate } = chart();
  activate('cell-tern');
  Object.assign(view, { signalState: state });
  await route.prepare();
  frame(key('e'));
  const cue = () => watchChart(route.openChart!, { touch: shell.touchMode, padMode: shell.padMode }, 'intel');
  assert.match(cue().hint, /Press I/);
  frame(pointer('down', 'touch', 50, 50), pointer('up', 'touch', 50, 50));
  assert.match(cue().hint, /Tap Intel/);
  platform.pad = padOf([15]);
  frame();
  assert.match(cue().hint, /press A/);
  frame(key('ArrowLeft'));
  assert.match(cue().hint, /Press I/);
});

test('use at the table borrows the lens, releases input, and returns the same untouched orbit file', async (t) => {
  const { route, shell, frame, wait, logs, asked, received } = table();
  await route.prepare();
  const before = structuredClone(shell.run);
  frame(key('w'));
  shell.locked = true;
  route.glass(shell, 100);
  assert.equal(frame(key('E')), true);
  assert(route.active && !route.full);
  assert(asked.includes('lock false'));
  assert.equal(shell.pressed.size, 0);
  frame({ kind: 'lock', held: false });
  wait();
  assert(route.full);
  assert(!shell.locked);
  assert(!received.some((event) => event.kind === 'key' && event.key === 'E'));
  t.mock.method(Keel, 'show', () => {});
  const layers = {
    ctx: { clearRect() {} },
    chart: () => ({}),
    draw() {
      logs.push('bridge');
    },
  } as unknown as Layers;
  assert(route.draw(layers, () => undefined, shell, REF_SCREEN));
  assert.deepEqual(logs, ['glass Raum', 'open Raum', 'bridge', 'full']);
  frame(key('w'), key('p'), key('n'));
  assert.deepEqual(shell.take(), {});
  assert(!shell.paused);
  asked.length = 0;
  frame(key('b'));
  assert.deepEqual(asked, ['lock true'], 'the pointer is the deck’s again as the map shuts');
  frame({ kind: 'lock', held: true });
  wait();
  assert(!route.active);
  assert(shell.locked);
  assert.deepEqual(asked, ['lock true'], 'and the way out keeps it');
  assert.deepEqual(shell.run, before);
  assert(!asked.includes('land'));
});

test('the projected chart keeps the actual deck behind the pane, native view and return', async (t) => {
  const { route, shell, frame, wait, logs } = table();
  await route.prepare();
  const view = t.mock.method(Keel, 'show', () => {});
  const registry = { intro: { vessel: 'Kite', livery: 2 }, pledge: 'Dorset' } as const;
  const layers = {
    bridge: {},
    ctx: { clearRect() {} },
    chart: () => ({}),
    draw(show: { screenHidden: boolean; bridgeHidden: boolean }) {
      assert.deepEqual(show, { screenHidden: true, bridgeHidden: false });
      logs.push('bridge');
    },
  } as unknown as Layers;
  const draw = (planet = 'Raum') => {
    route.glass(shell, 1200);
    assert.ok(route.draw(layers, () => undefined, shell, REF_SCREEN, undefined, { ...registry, planet }));
    return logs.splice(0);
  };
  frame(key('e'));
  wait(4);
  assert.ok(route.active && !route.full);
  assert.deepEqual(draw(), ['open Raum', 'emitter Raum', 'bridge', 'pane']);
  assert.equal(view.mock.calls.length, 1);
  assert.deepEqual(view.mock.calls[0]!.arguments[4], { ...registry, planet: 'Raum' });
  wait(5);
  assert(route.full);
  assert.deepEqual(draw(), ['emitter Raum', 'bridge', 'full']);
  assert.deepEqual(view.mock.calls[1]!.arguments[0], chartLens(lens, 1));
  assert.deepEqual(draw(), ['emitter Raum', 'bridge', 'full']);
  assert.equal(view.mock.calls.length, 2, 'a stationary deck is reused between updates');
  assert.deepEqual(draw('Nacre'), ['emitter Raum', 'bridge', 'full']);
  assert.equal(view.mock.calls[2]!.arguments[3], 'Nacre', 'the window follows the vessel during warp');
  layers.bridge = {} as GPUTexture;
  draw('Nacre');
  assert.equal(view.mock.calls[3]!.arguments[2], layers.bridge, 'a replacement texture gets a fresh deck');
  frame(key('b'));
  wait(4);
  assert.deepEqual(draw(), ['emitter Raum', 'bridge', 'pane']);
});

test('reduced motion swaps the physical glass and the emitter immediately on entry and return', async () => {
  const { route, shell, frame, logs } = table(true);
  await route.prepare();
  route.glass(shell, 0);
  frame(key('e'));
  route.glass(shell, 10);
  frame(key('b'));
  route.glass(shell, 20);
  assert.deepEqual(logs, ['glass Raum', 'open Raum', 'emitter Raum', 'glass Raum']);
});

test('a mission is planned over the open chart, and locking it in goes back to the deck with what comes next', async () => {
  const { route, shell, frame, wait, asks, news, asked } = table(),
    planned: unknown[] = [],
    site = { at: 'nacre/east-pier', world: 'Nacre', site: 'East Pier' };
  route.plans = (_shell, to) => void planned.push(to);
  await route.prepare();
  frame(key('E'));
  wait();
  asks.push(site);
  frame();
  frame();
  assert.deepEqual([planned, route.full, route.landing], [[site], true, undefined]);
  route.settle(site);
  route.shut(shell, 'Locked in.');
  assert.equal(asked.at(-1), 'lock true');
  wait();
  assert.deepEqual([route.active, route.landing], [false, site]);
  route.settle();
  assert.equal(route.landing, undefined);
  assert.deepEqual(news, []);
});

test('the original console keys and touch prompt are local to the table, never the pads, doorway, meeting or an uncleared profile', async () => {
  const { route, frame, shell } = table(true);
  await route.prepare();
  assert(atTable(player));
  assert(!atTable({ ...player, x: 4.75, z: BRIDGE_Z }));
  assert(!atTable({ ...player, x: 0, z: -6.15 }));
  for (const run of [
    runAt('meeting', { p: player, profile: ship() }),
    runAt('orbit', { p: player, profile: fileOf() }),
    runAt('orbit', { p: player, profile: { ...ship(), practice: true } }),
    runAt('orbit', { profile: ship(), p: { ...player, z: -6.15 } }),
    runAt('orbit', { profile: ship(), p: player, paused: true }),
    runAt('orbit', { profile: ship(), p: player, dead: true }),
  ]) {
    shell.made(run, []);
    assert(!route.step(shell, REF_SCREEN, 0, [key('e')]));
  }
  shell.made(runAt('orbit', { profile: ship(), p: player }), []);
  frame(key('e', true, true));
  assert(!route.active);
  const box = stationButton(REF_SCREEN);
  assert(frame(pointer('down', 'touch', box.x + 20, box.y + 20), pointer('up', 'touch', box.x + 20, box.y + 20)));
  assert(route.full);
  frame(key('Escape'));
  assert(!route.active);
  assert(frame(key('m')));
  assert(route.full);
  route.stop();
  assert(!route.active);
});

test('direct glass taps use the rendered lens, while camera drags and cancelled presses stay on the deck', async () => {
  const { route, frame, shell, asked } = table(true);
  await route.prepare();
  const tap = (phase: 'down' | 'up' | 'move', x = 384) => pointer(phase, 'touch', x, 189);
  assert(!frame(tap('down')));
  assert.equal(shell.touches.size, 0);
  assert(!frame(tap('move', 450)));
  assert.equal(shell.touches.size, 1);
  frame(tap('up', 450));
  assert(!route.active);
  frame(tap('down'), { kind: 'blur' }, tap('up'));
  assert(!route.active);
  frame(pointer('down', 'mouse', 384, 189));
  frame(pointer('up', 'mouse', 384, 189));
  assert(route.full);
  assert(!asked.includes('lock true'));
});

test('glass projection stays accurate independently of access at phone and tablet aspects', () => {
  for (const screen of [REF_SCREEN, { ...REF_SCREEN, width: 1000 }, { ...REF_SCREEN, height: 576 }]) {
    for (const yaw of [0, Math.PI / 2, -Math.PI / 2, Math.PI, 0.74]) {
      const eye = {
        ...lens,
        yaw,
        x: -4 * Math.sin(yaw),
        z: BRIDGE_Z + 4 * Math.cos(yaw),
        y: 2.2,
        pitch: Math.atan2(1.03 - 2.2, 4),
      };
      assert(hitsGlass(eye, screen, screen.width / 2, screen.height / 2));
      assert(!hitsGlass(eye, screen, 0, 0));
      assert(!hitsGlass({ ...eye, pitch: 0.8 }, screen, screen.width / 2, screen.height / 2));
      assert.deepEqual(chartLens(eye, 0), eye);
      const end = chartLens(eye, 1, screen);
      assert(Math.hypot(end.x, end.z - BRIDGE_Z) > 2);
      assert(end.pitch < 0 && end.pitch > -0.45);
      assert(!hitsGlass(end, screen, screen.width / 2, screen.height / 2), 'the chart rises above the table');
      assert(hitsGlass(end, screen, screen.width / 2, screen.height * 0.91), 'the glass stays in frame');
    }
  }
});

test('controller A opens once, B closes, Start has priority and travel needs a fresh hold after the chart', async () => {
  const { route, shell, frame, wait, platform, home, received } = table(true);
  await route.prepare();
  platform.pad = padOf([0, 9]);
  assert(!route.step(shell, REF_SCREEN, 0, []));
  platform.pad = padOf([0]);
  assert(frame());
  wait();
  assert(route.full);
  assert(!received.some((event) => event.kind === 'pointer'));
  platform.pad = padOf([3]);
  frame();
  platform.pad = padOf([1, 3]);
  frame();
  assert(!route.active);
  platform.pad = padOf([3]);
  wait(16);
  assert(!home.active);
  platform.pad = padOf([]);
  frame();
  platform.pad = padOf([3]);
  wait(16);
  assert(home.active);
});

test('an unavailable asset is retryable and an old loading request cannot reopen the map after leaving', async () => {
  const { route, frame, shell, fail } = table(true);
  fail(true);
  await assert.rejects(route.prepare(), /Unavailable/);
  assert(!route.active);
  fail(false);
  assert(!frame(key('e')));
  shell.made(runAt('orbit', { profile: ship() }), []);
  frame();
  await route.prepare();
  shell.made(runAt('orbit', { profile: ship(), p: player }), []);
  frame();
  assert(!route.active);
  assert(frame(key('e')));
  assert(route.full);
});

test('the projected sheet rises from the central lens and its last frame matches native picking on every display', () => {
  for (const view of [
    VIEW,
    { width: 844 * 3, height: 390 * 3, ratio: 3, safe: [0, 48, 21, 0] as const },
    { width: 1024, height: 768, ratio: 1 },
    { width: 2560, height: 1080, ratio: 1.25 },
    { width: 3840, height: 1080, ratio: 1 },
  ]) {
    const { moving, settled, pane: screen } = projectionLayout(view);
    const [top, right, bottom, left] = settled.safe!;
    assert(top > 0 && left > 0 && left === right && bottom > top);
    assert.equal(moving.width, view.width - (left + right) * view.ratio);
    assert.equal(moving.height, view.height - (top + bottom) * view.ratio);
    for (const yaw of [0, 0.68, 0.86, Math.PI / 2, -Math.PI / 2, Math.PI, -3.03]) {
      const eye = { ...lens, x: -2.68 * Math.sin(yaw), z: BRIDGE_Z + 2.68 * Math.cos(yaw), yaw };
      for (let step = 38; step <= 100; step++) {
        const t = step / 100;
        const camera = chartLens(eye, t, screen);
        const points = chartPane(camera, screen, t)!;
        assert(Math.abs(camera.yaw - yaw) <= Math.PI / 4);
        const x = (i: number) => ((points[i * 4]! + 1) * screen.width) / 2;
        const y = (i: number) => ((1 - points[i * 4 + 1]!) * screen.height) / 2;
        assert(x(0) < x(1) && x(2) < x(3) && y(0) < y(2) && y(1) < y(3));
        if (step === 38) {
          for (const i of [0, 1, 2, 3]) assert(hitsGlass(camera, screen, x(i), y(i)));
        } else if (step === 100) {
          const origin = project(camera, basis(camera), 0, CHART_GLASS.height, BRIDGE_Z, screen.width, screen.height);
          assert(Math.abs((x(0) + x(1)) / 2 - origin.x) < 0.001);
          assert(origin.y > y(3) && origin.y < screen.height);
          const scale = view.ratio / view.width;
          const vertical = view.ratio / view.height;
          assert(Math.abs(x(0) / screen.width - left * scale) < 1e-6);
          assert(Math.abs(x(1) / screen.width - 1 + right * scale) < 1e-6);
          assert(Math.abs(y(0) / screen.height - top * vertical) < 1e-6);
          assert(Math.abs(y(2) / screen.height - 1 + bottom * vertical) < 1e-6);
        }
      }
    }
  }
});

test('cancel mid-flight reverses before the chart can take input, then a fresh press can reopen', async () => {
  const { route, frame, shell, wait, received } = table();
  await route.prepare();
  const before = structuredClone(shell.run);
  frame(key('e'));
  wait(5);
  assert(route.active && !route.full);
  frame(key('Escape'));
  assert(route.active && !route.full);
  frame(key('w'), key('e'), key('n'));
  wait(4);
  assert(!route.active);
  assert.deepEqual(received, []);
  assert.deepEqual(shell.run, before);
  assert.deepEqual(shell.take(), {});
  frame(key('e'));
  wait();
  assert(route.full);
});

test('only an upright commander facing the glass from the passage edge can operate the table', () => {
  const motion = {
    kind: 'ground',
    tick: 1,
    height: 0,
    low: false,
    crouch: 0,
    ledge: 0,
    impact: 0,
    armed: false,
    charge: 0,
  } as const;
  assert(atTable({ ...player, motion, pitch: 0, z: BRIDGE_Z + 1.91 }));
  assert(atTable({ ...player, x: -1.3, yaw: 0.45 }));
  assert(atTable({ ...player, x: 1.3, yaw: -0.45 }));
  assert(!atTable({ ...player, motion: { ...motion, kind: 'jump' } }));
  assert(!atTable({ ...player, motion: { ...motion, low: true } }));
  assert(!atTable({ ...player, pitch: 1.12 }));
  assert(!atTable({ ...player, yaw: Math.PI / 2 }));
  assert(!atTable({ ...player, x: -1.31, yaw: 0.45 }));
  assert(!atTable({ ...player, z: BRIDGE_Z + 2.82 }));
});

test('the prompt, shortcuts, pad, glass and touch button all follow the commander, not the lens at the front', async () => {
  const { route, shell, frame, platform, logs } = table(true);
  await route.prepare();
  const box = stationButton(REF_SCREEN);
  const label: string[] = [];
  const noop = () => undefined;
  const ctx = {
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    fillRect: noop,
    fillText: (value: string) => label.push(value),
  } as unknown as OffscreenCanvasRenderingContext2D;
  const prompt = () => {
    label.length = 0;
    route.deckPrompt(ctx, REF_SCREEN, shell);
    return label.includes('GALAXY MAP');
  };
  assert(prompt());
  for (const [x, depth, yaw] of [
    [0, -2.1, Math.PI],
    [-2.1, 0, Math.PI / 2],
    [2.1, 0, -Math.PI / 2],
    [1.65, 1.65, -Math.PI / 4],
    [0, 2.1, Math.PI],
    [0, 3.2, 0],
  ] as const) {
    shell.made(runAt('orbit', { profile: ship(), p: { ...player, x, z: BRIDGE_Z + depth, yaw } }), []);
    assert(!prompt());
    assert(!frame(key('e')));
    assert(!frame(key('m')));
    platform.pad = padOf([0]);
    assert(!frame());
    platform.pad = padOf([]);
    frame();
    for (const type of ['mouse', 'touch']) {
      for (const [tapX, tapY] of [
        [384, 189],
        [box.x + 30, box.y + 25],
      ] as const) {
        assert(!frame(pointer('down', type, tapX, tapY), pointer('up', type, tapX, tapY)));
      }
    }
    assert(!route.active);
  }
  assert.deepEqual(logs, []);
  shell.made(runAt('orbit', { profile: ship(), p: player }), []);
  shell.touchMode = false;
  shell.padMode = false;
  assert(prompt());
  shell.turn(Math.PI, 0);
  assert(!prompt());
  assert(!frame(key('e')));
  shell.turn(-Math.PI, 0);
  assert(prompt());
  assert(frame(key('e')));
});

test('a held tap or loading request cannot be carried out of the front position and back', async () => {
  const { route, shell, frame, logs } = table(true);
  const side = runAt('orbit', { profile: ship(), p: { ...player, x: 2.2, z: BRIDGE_Z, yaw: -Math.PI / 2 } });
  const front = runAt('orbit', { profile: ship(), p: player });
  assert(!frame(key('e')));
  shell.made(side, []);
  await route.prepare();
  assert(!frame());
  shell.made(front, []);
  assert(!frame());
  assert(!frame(pointer('down', 'touch', 384, 189)));
  shell.made(side, []);
  assert(!frame());
  shell.made(front, []);
  assert(!frame(pointer('up', 'touch', 384, 189)));
  assert.deepEqual(logs, []);
  assert(frame(key('e')));
});

test('the deck still warns of a lost landing, unless the map is up to show it', async () => {
  const { route, news, frame, wait } = table();
  const theater = { war: warWith(), hour: HOUR_NOW, pledge: null };
  route.tell(theater);
  assert.deepEqual(news, [], 'nothing before the chart is there');
  await route.prepare();
  route.tell(theater);
  assert.deepEqual(news.splice(0), ['You can no longer land at South Cut. Plan another mission.']);
  frame(key('e'));
  wait();
  assert.ok(route.active);
  route.tell(theater);
  assert.deepEqual(news, []);
});

test('a warp closes into the physical glass first and dispatches one order after the lens reaches the deck', async (t) => {
  const { route, view, projections, shell, frame, wait, logs } = table();
  const deck = t.mock.method(Keel, 'show', () => {});
  const layers = { bridge: {}, ctx: { clearRect() {} }, chart: () => ({}), draw() {} } as unknown as Layers;
  await route.prepare();
  frame(key('e'));
  wait();
  Object.assign(view, { course: 'Nacre', landing: site });
  frame(key('b'));
  for (let i = 0; i < 7; i++) {
    frame(key('e'), key('Enter'));
    assert(route.active);
    assert.equal(route.landing, site, 'the mission stands until the order is given');
    assert.deepEqual(shell.take(), {});
    route.glass(shell, 1200 + i * 100);
    route.draw(layers, () => undefined, shell, REF_SCREEN);
    assert(deck.mock.calls.at(-1)!.arguments[7]! < 0);
  }
  assert(projections.length >= 4);
  assert(projections.every((points) => points[6] === -1));
  assert(projections.some((points) => points[10]! > 0.8));
  assert(logs.includes('emitter Raum') && logs.includes('glass Raum'));
  frame();
  assert(!route.active);
  assert.deepEqual(shell.take(), { acts: [{ warp: 'Nacre' }] });
  assert.equal(route.landing, undefined, 'a site set where it was is left behind');
  assert.equal(shell.run?.profile.planet, 'Raum', 'only the room can move the ship');
  route.underway = true;
  assert(!frame(key('e')));
  wait();
  assert(!route.active);
  assert.deepEqual(shell.take(), {});
});

test('an interrupted transfer, a change of command, or another jump discards a gathering order, and says so', async () => {
  for (const cause of ['guest', 'moved', 'underway', 'hidden', 'stop']) {
    const { route, view, frame, wait, shell, announced } = table();
    await route.prepare();
    frame(key('e'));
    wait();
    Object.assign(view, { course: 'Nacre', landing: site });
    frame(key('b'));
    wait(2);
    if (cause === 'guest') route.berth = { planet: 'Raum', guest: true };
    if (cause === 'moved') route.berth = { planet: 'Tern', guest: false };
    if (cause === 'underway') route.underway = true;
    if (cause === 'hidden') route.shown(true);
    if (cause === 'stop') route.stop();
    frame();
    route.shown(false);
    route.underway = false;
    route.berth = { planet: 'Raum', guest: false };
    wait();
    assert(!route.active, cause);
    assert.deepEqual(shell.take(), {}, cause);
    assert.equal(route.landing, site, 'the mission locked in here still stands: ' + cause);
    assert.deepEqual(announced.slice(-2), ['Warp to Nacre.', 'Warp canceled.'], cause);
  }
});

test('a handoff before the last frame cancels the order even before the new vessel arrives', async () => {
  const { route, view, shell, frame, wait } = table();
  const ties = { username: 'Ada', company: { leader: 'Ada', members: [] } };
  route.station('Raum', false, ties);
  assert.equal(route.berth.guest, false);
  await route.prepare();
  frame(key('e'));
  wait();
  Object.assign(view, { course: 'Nacre' });
  frame(key('b'));
  wait(7);
  assert(route.active);
  ties.company.leader = 'Ben';
  route.station('Raum', false, ties);
  frame();
  assert(!route.active);
  assert.deepEqual(shell.take(), {});
  assert.equal(route.berth.guest, true);
});

test('a steady warp hands the single travel request to the room in the closing frame', async () => {
  const { route, view, shell, frame } = table(true);
  await route.prepare();
  frame(key('e'));
  Object.assign(view, { course: 'Nacre' });
  frame(key('b'));
  assert(!route.active);
  assert.deepEqual(shell.take(), { acts: [{ warp: 'Nacre' }] });
  assert.deepEqual(shell.take(), {});
});
