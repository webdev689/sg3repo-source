import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConquestPass } from '../gpu/conquestPass.ts';
import { Conquest } from './conquest.ts';
import { ChartMotion } from './conquestMotion.ts';
import { ChartPaint } from './conquestPaint.ts';
import type { InputEvent } from '../platform/input.ts';
import type { ChartEvent } from './conquestPointer.ts';
import { initial, Navigation } from './conquestInput.ts';
import { chart } from './conquestJourneyForTests.ts';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';

test('a fresh chart starts at the berth regardless of catalog order, and changing vessel resets it', () => {
  const {
    state: { data, map },
  } = chart();
  const state = initial({ ...data, worlds: [...data.worlds].reverse() }, map);
  const navigation = new Navigation(state);
  navigation.resume();
  assert.deepEqual([state.world.id, state.level], ['raum', 0]);
  navigation.activate('cell-tern');
  navigation.resume();
  assert.equal(state.world.id, 'tern');
  state.at = state.world;
  navigation.resume();
  assert.equal(state.level, 3);
  state.at = data.worlds[0]!;
  navigation.resume();
  assert.deepEqual([state.world.id, state.level], ['raum', 0]);
});

test('tools and details are optional, exclusive, scrollable and never trap the chart', () => {
  const { state, navigation, activate, keys } = chart();
  keys('i');
  navigation.scrollMax = 420;
  keys('PageDown');
  assert.deepEqual([state.details, state.scroll], [true, 230]);
  keys('Escape');
  assert.deepEqual([state.details, state.scroll, navigation.closed], [false, 0, false]);
  activate('details', 'tools');
  assert.deepEqual([state.tools, state.details], [true, false]);
  activate('');
  assert.equal(state.tools, false);
  activate('tools', 'index');
  assert.deepEqual([state.tools, state.modal], [false, 'worlds']);
  activate('dir-close', 'details', 'cell-tern');
  assert.deepEqual([state.details, state.world.id], [false, 'tern']);
  activate('details', 'open-system');
  assert.deepEqual([state.details, state.level], [false, 2]);
  activate('tools');
  keys('Escape');
  assert.deepEqual([state.tools, state.level], [false, 2]);
  for (const layer of ['power', 'lattice', 'terrain']) {
    activate('layer-cycle');
    assert.equal(state.layer, layer);
  }
});

test('zoom follows the selected world across scales without travelling, planning or leaving the console', () => {
  const { state, navigation, activate, keys, input } = chart();
  const closer = () => {
    for (let i = 0; i < 7; i++) keys('+');
  };
  activate('cell-tern');
  closer();
  assert.deepEqual([state.level, state.world.id], [1, 'tern']);
  closer();
  assert.equal(state.level, 2);
  closer();
  activate('planet-tern');
  assert.deepEqual([state.level, state.course, navigation.closed], [2, undefined, false]);
  state.at = state.world;
  keys('+');
  assert.deepEqual([state.level, state.plan], [3, undefined]);
  const wheel: ChartEvent = { kind: 'wheel', dx: 0, dy: 90 };
  for (const level of [2, 1, 0, 0]) {
    for (let i = 0; i < 2; i++) {
      navigation.step(0.13);
      input({ kind: 'move', x: 240, y: 230, dx: 0, dy: 0 }, wheel);
    }
    assert.equal(state.level, level);
  }
  assert.equal(navigation.closed, false);
});

test('a system focuses through the same geometry used for picking, without a sheet wipe, or instantly in steady mode', () => {
  const { state, navigation, activate } = chart();
  const motion = new ChartMotion();
  const frame = () => motion.frame(motion.view(state, false), 1280, 720, false);
  frame();
  activate('cell-nacre');
  assert.equal(frame(), undefined);
  assert.equal(motion.view(state, false).zoom, 1, 'camera flight does not change the local zoom');
  navigation.step(0.08);
  assert.equal(motion.view(state, false).zoom, 1);
  assert.equal(state.zoom, 1);
  navigation.step(0.2);
  assert.equal(motion.view(state, false).zoom, 1);
  activate('zoom-in');
  motion.view(state, false);
  navigation.step(0.04);
  const interrupted = motion.view(state, false).zoom;
  activate('zoom-out');
  assert.ok(Math.abs(motion.view(state, false).zoom - interrupted) < 0.0001);
  activate('up');
  assert.equal(motion.view(state, true).zoom, 1);
});

test('Sector focus, repeated selection, direct lookup and arrow keys keep the fleet in place', () => {
  const { state, activate, path, keys } = chart();
  assert.deepEqual(path(), [0, 'haven', 'vesper', 'nacre', 'raum', '']);
  assert.equal(state.site, 0);
  activate('sector-pale-veil');
  assert.deepEqual(path(), [1, 'pale-veil', 'sable', 'umbra', 'raum', '']);
  activate('cell-umbra');
  assert.deepEqual(path(), [2, 'pale-veil', 'sable', 'umbra', 'raum', '']);
  keys('Escape', 'Escape', 'm', 'T', 'e', 'r', 'x', 'Backspace');
  assert.equal(state.query, 'Ter');
  activate('dir-world-tern');
  assert.deepEqual(path(), [2, 'haven', 'vesper', 'tern', 'raum', '']);
  assert.equal(state.query, '');
  keys('ArrowRight');
  assert.equal(state.world.id, 'nacre');
  activate('level-0', 'cell-tern');
  assert.deepEqual(path(), [0, 'haven', 'vesper', 'tern', 'raum', '']);
  activate('cell-tern');
  assert.deepEqual(path(), [2, 'haven', 'vesper', 'tern', 'raum', '']);
});

test('local inspection skips the system and returns to the same chart, with the live mission intact', () => {
  for (const level of [0, 1]) {
    const { state, navigation, activate, keys, path } = chart();
    state.at = state.world;
    if (level) activate('sector-haven');
    else keys('e');
    keys('t');
    navigation.step(0, true);
    activate('zoom-in');
    Object.assign(state, { panX: 22, panY: -13, scroll: 37 });
    const view = () => [
      path(),
      state.yaw,
      state.zoom,
      state.zoomTarget,
      state.overhead,
      state.panX,
      state.panY,
      state.scroll,
    ];
    const before = view();
    activate('land');
    assert.equal(state.plan, undefined, 'the chart never plans behind a globe');
    activate('inspect');
    assert.equal(state.level, 3);
    activate('site-1', 'zoom-out');
    state.landing = { at: 'nacre/chain-ridge', site: 'chain-ridge', world: 'nacre' };
    if (level) activate('up');
    else keys('Escape');
    navigation.step(0, true);
    assert.deepEqual(view(), before);
    assert.equal(state.landing?.at, 'nacre/chain-ridge');
    assert.equal(navigation.closed, false);
    activate('open-system', 'inspect', 'up');
    assert.equal(state.level, 2, 'the ordinary system path still goes back one level');
  }
});

test('Space locates the vessel without travelling and the bridge opens with a fresh camera history', () => {
  const { state, navigation, activate, keys, path } = chart();
  state.at = state.data.worlds.find(({ id }) => id === 'tern')!;
  state.chosen = { at: 'tern/south-cut', locked: false };
  activate('sector-pale-veil');
  const before = path();
  keys(' ');
  assert.deepEqual([state.level, state.world.id, state.site, state.course], [3, 'tern', 2, undefined]);
  keys('Backspace');
  assert.deepEqual(path(), before);
  keys(' ', 'b');
  navigation.resume();
  keys('Escape');
  assert.equal(state.level, 2, 'no shortcut from an earlier visit');
});

test('warp from galaxy or sector requires a separate, explicit command', () => {
  for (const level of [0, 1]) {
    const { state, navigation, activate, input, keys } = chart();
    if (level) activate('sector-haven');
    activate('cell-tern', 'inspect');
    assert.equal(state.level, level);
    state.guest = true;
    activate('warp');
    assert.equal(navigation.closed, false);
    state.guest = false;
    keys('Enter');
    input({ kind: 'key', code: 'Enter', key: 'Enter', down: true, repeat: true });
    assert.deepEqual([state.level, state.course, navigation.closed], [2, undefined, false]);
    activate('level-' + level);
    const landing = { at: 'nacre/chain-ridge', site: 'chain-ridge', world: 'nacre' };
    state.landing = landing;
    activate('warp');
    assert.deepEqual([state.course, state.landing, navigation.closed, state.at?.id], ['tern', landing, true, 'raum']);
  }
});

test('only one handoff to planning or the bridge can be made in an input batch', () => {
  const { state, navigation, keys, activate } = chart();
  state.at = state.data.worlds.find(({ id }) => id === 'tern')!;
  navigation.resume();
  keys('Enter', 'b', 'Escape', 'ArrowRight', 'Enter');
  activate('bridge');
  assert.deepEqual(
    [state.plan?.at, state.level, state.course, navigation.closed],
    ['tern/cold-harbor', 3, undefined, false],
  );
});

test('a planet opens only once the vessel is at it, and until then the chart warps there', () => {
  const { state, activate, navigation, keys, path } = chart();
  activate('system-vesper', 'planet-tern', 'site-1', 'land');
  assert.deepEqual([state.landing, navigation.closed], [undefined, false], 'nor can a site be set from afar');
  activate('system-sable', 'planet-umbra', 'inspect');
  assert.deepEqual(path(), [2, 'pale-veil', 'sable', 'umbra', 'raum', ''], 'a second press leaves it closed');
  assert.equal(state.course, undefined);
  activate('warp');
  assert.deepEqual([state.course, navigation.closed], [state.world.name, true]);
  // The rules move the vessel. The chart opens again on the planet it came to.
  state.at = state.world;
  navigation.resume();
  assert.deepEqual([state.course, navigation.closed], [undefined, false]);
  assert.deepEqual(path(), [3, 'pale-veil', 'sable', 'umbra', 'umbra', '']);
  // Another planet picked from there shows its system, not its sites.
  activate('planet-tern');
  assert.deepEqual(path().slice(0, 1), [2]);
  assert.equal(state.world.id, 'tern');
  // Aboard a leader's vessel, only the leader takes it elsewhere.
  state.guest = true;
  activate('warp');
  keys('Enter');
  assert.deepEqual([state.course, navigation.closed, state.level], [undefined, false, 2]);
});

test('Inspecting and rotating a planet never changes orbit or admits orders', () => {
  const { state, activate, navigation, keys, path } = chart();
  activate('system-sable');
  assert.deepEqual(path(), [2, 'pale-veil', 'sable', 'umbra', 'raum', '']);
  state.at = state.world;
  activate('planet-umbra', 'site-2', 'overlay');
  assert.deepEqual(path(), [3, 'pale-veil', 'sable', 'umbra', 'umbra', '']);
  assert.equal(state.borders, false);
  assert.equal(state.site, 2);
  keys('ArrowRight');
  assert.equal(state.site, 0);
  activate('travel', 'plan', 'orders-launch', 'dir-reset', 'dir-confirm', 'faction', 'log');
  navigation.step(10);
  assert.deepEqual(path(), [3, 'pale-veil', 'sable', 'umbra', 'umbra', '']);
  assert.equal(navigation.closed, false);
  keys('Escape', 'Escape');
  assert.deepEqual([state.level, state.world.id, navigation.closed], [0, 'nacre', false]);
  keys('Escape');
  assert.equal(navigation.closed, true);
});
test('Over Raum the chart opens on every front, and keeps the planet picked', () => {
  const { state, activate, navigation, keys } = chart();
  activate('position');
  assert.deepEqual([state.world.id, state.level], ['raum', 3]);
  keys('Enter');
  assert.deepEqual([state.world.id, state.level], ['nacre', 0]);
  keys('ArrowRight', 'ArrowLeft', 'Enter');
  assert.equal(state.world.id, 'nacre');
  assert.equal(state.level, 2);
  keys('b', 'ArrowRight');
  assert.equal(navigation.closed, true);
  assert.equal(state.site, 0);
  navigation.resume();
  assert.equal(state.level, 0);
  assert.equal(state.world.id, 'nacre');
  state.at = null;
  activate('position');
  assert.equal(state.level, 0);
  keys('m', 'b');
  assert.equal(state.query, 'b');
  keys('Escape');
  assert.equal(navigation.closed, false);
  keys('Escape');
  assert.equal(navigation.closed, true);
});

test('a mission is planned at a site with ground, over the chart, by a press or by Enter', () => {
  const { state, activate, navigation, keys } = chart(),
    map = new Conquest(state.data, state.map, {}, {} as ConquestPass);
  Object.assign(map, { navigation });
  state.at = state.data.worlds.find((world) => world.id === 'tern')!;
  navigation.resume();
  activate('site-1', 'land');
  const site = { at: 'tern/chain-ridge', world: 'tern', site: 'chain-ridge' };
  assert.deepEqual([state.landing, navigation.closed], [undefined, false], 'nothing is locked in by asking');
  assert.deepEqual(map.asked(), site);
  assert.equal(map.asked(), undefined, 'it is asked once');
  map.settle(site);
  activate('site-2');
  assert.equal(map.landing?.at, 'tern/chain-ridge', 'looking at another site changes nothing');
  navigation.resume();
  assert.equal(state.site, 1, 'the chart opens on the mission locked in');
  activate('site-2');
  keys('Enter');
  assert.equal(map.asked()?.at, 'tern/south-cut');
  map.settle();
  assert.equal(map.landing, undefined);
});

test('one whose leader chooses looks at that mission alone', () => {
  const { state, activate, navigation } = chart(),
    plan = () => state.plan?.at;
  state.at = state.data.worlds.find((world) => world.id === 'tern')!;
  [state.guest, state.chosen] = [true, { at: 'tern/south-cut', locked: false }];
  navigation.resume();
  assert.equal(state.site, 2, 'the chart opens on it');
  activate('site-0', 'land');
  assert.equal(plan(), undefined);
  activate('site-2', 'land');
  assert.equal(plan(), 'tern/south-cut');
});
test('a gas giant has no ground, so its sites are only looked at', () => {
  const { state, activate, navigation, keys } = chart();
  activate('system-sable', 'planet-umbra', 'site-2', 'land');
  assert.equal(navigation.closed, false);
  keys('Enter');
  assert.equal(state.landing, undefined);
  assert.equal(state.level < 3, true);
});
test('Touch search and physical keys share one query, and paging preserves it', () => {
  const { state, activate, navigation, keys } = chart();
  activate('index', 'dir-find', 'dir-key-N', 'dir-key-A', 'dir-key-X', 'dir-key-Backspace');
  assert.equal(state.query, 'NA');
  assert.equal(state.searchKeys, true);
  keys('c', 'r', 'e');
  activate('dir-key-Enter');
  assert.equal(state.query, 'NAcre');
  assert.equal(state.searchKeys, false);
  navigation.scrollMax = 300;
  keys('PageDown', 'Shift');
  assert.equal(state.scroll, 230);
  assert.equal(state.query, 'NAcre');
  keys('PageUp');
  assert.equal(state.scroll, 0);
  activate('dir-find');
  keys('Escape');
  assert.equal(state.modal, 'worlds');
  assert.equal(state.searchKeys, false);
});

test('The shared directory consumes Escape before the bridge, and reduced motion skips the tilt', () => {
  const { state, navigation, activate, keys } = chart();
  activate('index');
  assert.equal(state.modal, 'worlds');
  keys('Escape');
  assert.equal(state.modal, '');
  assert.equal(navigation.closed, false);
  keys('t');
  navigation.step(0, true);
  assert.equal(state.overhead, 1);
  activate('index', 'system-sable');
  assert.equal(state.level, 2);
  assert.equal(state.system.id, 'sable');
  assert.equal(state.modal, '');
  keys('b');
  assert.equal(navigation.closed, true);
});
test('The chart shares its display with the glass and picks Bridge inside the safe area before the first frame', () => {
  const { state } = chart();
  const frames: number[][] = [];
  const pass: Pick<ConquestPass, 'draw'> = {
    draw(_target, size, vertices, count, _objects, spans) {
      assert.ok(count > 0);
      const { x, y } = spans[0]!;
      assert.equal(vertices[0], x);
      assert.equal(vertices[1], spans[1]?.y ?? y);
      frames.push([size.width, size.height, x, y]);
    },
  };
  const panel = new Conquest(state.data, state.map, { 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] }, pass as ConquestPass);
  const target = {} as GPUTexture;
  panel.glass(target, 'Raum', 0, true);
  panel.glass(target, 'Raum', 1000, true);
  panel.glass(target, 'unknown', 1001, true);
  assert.deepEqual(frames, [
    [768, 480, 0, 0],
    [768, 480, 0, 0],
  ]);
  const size = { width: 1688, height: 780, ratio: 2, safe: [5, 38, 10, 38] } as const;
  const tap = (x: number): InputEvent[] =>
    (['down', 'up'] as const).map((phase) => ({
      kind: 'pointer',
      phase,
      type: 'touch',
      id: 1,
      button: 0,
      x,
      y: size.height / size.ratio - size.safe[2] - 24,
    }));
  panel.open('Raum');
  assert.equal(panel.step(1010, size, tap(20), true), false);
  assert.equal(panel.step(1020, size, tap(size.safe[3] + 26), true), true);
  panel.open('unknown');
  panel.draw(target, size, true);
  assert.deepEqual(frames.at(-1), [1688, 780, 38, 5]);
  const keys = (...names: string[]): InputEvent[] =>
    names.map((key) => ({ kind: 'key', code: key, key, down: true, repeat: false }));
  assert.equal(panel.step(1030, size, keys('m', 'b', 'Escape'), true), false);
  assert.equal(panel.step(1040, size, keys('Escape'), true), true);
});

test('Closing the map key and index restores the briefing scroll until a new world is opened', () => {
  const { state, navigation, activate, keys } = chart();
  state.at = state.world;
  activate('open-system', 'inspect', 'site-2');
  state.scroll = 71;
  for (const id of ['legend', 'index']) {
    activate(id);
    assert.equal(navigation.briefScroll, 71);
    assert.equal(state.scroll, 0);
    state.scroll = 29;
    keys('Escape');
    assert.equal(state.scroll, 71);
    assert.equal(state.site, 2);
  }
  activate('index', 'dir-world-umbra');
  assert.equal(state.world.id, 'umbra');
  assert.equal(navigation.briefScroll, 0);
});

// `nacre` and `tern` of this chart are the war's own, and so are `tern`'s regions.
const front = (region: string) => ({ region, attacker: 'Crimson', defender: 'Dorset' }) as const;
const theater = (pledge: 'Crimson' | 'Jovian' | null, ...regions: string[]) => ({
  war: warWith(...regions.map(front)),
  hour: HOUR_NOW,
  pledge,
});

test('one dock swaps tools, restores briefing scroll, and lets a chart action through on the first press', () => {
  const { state, navigation, activate, keys } = chart();
  state.theater = theater('Crimson', 'tern/chain-ridge');
  state.scroll = 71;
  activate('index', 'dir-find', 'dir-key-T');
  state.scroll = 13;
  activate('legend');
  assert.deepEqual(
    [state.modal, state.searchKeys, state.query, state.scroll, navigation.briefScroll],
    ['guide', false, '', 0, 71],
  );
  keys('f');
  assert.equal(state.modal, 'war');
  activate('index', 'index');
  assert.deepEqual([state.modal, state.scroll], ['', 71]);
  activate('war', 'menu-panel', 'warp');
  assert.deepEqual([state.modal, state.course], ['war', undefined]);
  activate('cell-tern');
  assert.deepEqual([state.modal, state.world.id, state.scroll], ['', 'tern', 0]);
  keys('?', 'm', 'b', ' ');
  assert.deepEqual([state.modal, state.query], ['worlds', 'b ']);
  activate('bridge');
  assert.equal(navigation.closed, true);
});

test('a missing war report retires only its dependent views without losing the chart or the search query', () => {
  const { state, navigation, activate, keys } = chart();
  const map = new Conquest(state.data, state.map, {}, {} as ConquestPass);
  Object.assign(map, { navigation });
  state.scroll = 57;
  for (const view of ['war', 'fleets', 'council']) {
    map.tell(theater('Crimson', 'tern/chain-ridge'));
    activate(view);
    assert.equal(state.modal, view);
    map.tell(null);
    assert.deepEqual([state.modal, state.scroll, state.world.id], ['', 57, 'nacre']);
  }
  keys('m', 't');
  map.tell(null);
  assert.deepEqual([state.modal, state.query], ['worlds', 't']);
  activate('bridge');
  assert.equal(navigation.closed, true);
});

test('with the war told, a mission is planned only where the player may fight, and given up once its front closes', () => {
  const { state, activate, navigation } = chart();
  state.at = state.data.worlds.find(({ id }) => id === 'tern')!;
  state.theater = theater('Crimson', 'tern/chain-ridge');
  const set = () => state.plan?.at;
  navigation.resume();
  assert.deepEqual([state.world.id, state.level, state.site], ['tern', 3, 1], 'opened on the front there');
  activate('site-0', 'land');
  assert.equal(set(), undefined, 'there is no fighting there');
  state.theater = theater('Jovian', 'tern/chain-ridge');
  activate('site-1', 'land');
  assert.equal(set(), undefined, 'nor is it their fight');
  state.theater = theater('Crimson', 'tern/chain-ridge');
  activate('land');
  assert.equal(set(), 'tern/chain-ridge');
  const map = new Conquest(state.data, state.map, {}, {} as ConquestPass);
  Object.assign(map, { navigation });
  map.settle(map.asked());
  map.tell(state.theater);
  assert.equal(map.landing?.at, 'tern/chain-ridge');
  map.tell(null);
  assert.equal(map.landing?.at, 'tern/chain-ridge', 'a war not heard of closes nothing');
  const [lost] = map.tell(theater('Crimson'));
  assert.equal(map.landing, undefined);
  assert.equal(lost, 'You can no longer land at chain-ridge. Plan another mission.');
});

test('the war report leads to a front by touch and by the arrows, and is not there with no war', () => {
  const { state, activate, keys, path } = chart();
  keys('f');
  assert.equal(state.modal, '');
  const nacre = state.data.worlds.find(({ id }) => id === 'nacre')!;
  nacre.regions.splice(2, 1, { id: 'nacre/east-pier', name: 'East Pier', lon: 2, lat: 0 });
  state.theater = theater('Crimson', 'tern/chain-ridge', 'nacre/east-pier');
  keys('f');
  assert.equal(state.modal, 'war');
  keys('ArrowUp', 'ArrowDown', 'ArrowDown', 'Enter');
  assert.deepEqual(path(), [2, 'haven', 'vesper', 'nacre', 'raum', ''], 'its system, to warp there');
  assert.equal(state.site, 2);
  activate('war', 'dir-log');
  assert.equal(state.filter, 'log');
  activate('dir-all', 'dir-front-tern/chain-ridge');
  assert.deepEqual([state.world.id, state.site, state.modal], ['tern', 1, '']);
  state.at = nacre;
  activate('front-nacre/east-pier');
  assert.deepEqual([state.level, state.world.id, state.site], [3, 'nacre', 2], 'over the ground where they are');
});

test('the projected chart sweeps the index through safe-area scissors without keeping its targets after close', () => {
  const { state } = chart();
  const sight = { width: 1688, height: 780, ratio: 2, safe: [5, 38, 10, 38] } as const;
  const height = 375;
  const edges: number[] = [];
  const pass: Pick<ConquestPass, 'draw'> = {
    draw(_target, _size, _vertices, _count, _objects, spans) {
      edges.length = 0;
      for (const item of spans) if (item.h > 0) edges.push(item.y + item.h - 5);
    },
  };
  const map = new Conquest(state.data, state.map, { 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] }, pass as ConquestPass);
  map.open('Raum');
  const tick = (now: number, key?: string, reduced = false) => {
    map.step(now, sight, key ? [{ kind: 'key', code: '', key, down: true, repeat: false }] : [], reduced);
    map.draw({} as GPUTexture, sight, reduced);
  };
  tick(0);
  tick(10, 'm');
  assert.ok(edges.includes(height / 4));
  tick(240);
  assert.ok(!edges.includes(height / 4));
  tick(250, 'Escape');
  tick(310);
  assert.ok(edges.some((y) => Math.abs(y - height / 8) < 0.01));
  // The discarded directory's full-screen click catcher must be gone immediately.
  const tap = (['down', 'up'] as const).map((phase) => ({
    kind: 'pointer' as const,
    phase,
    type: 'touch' as const,
    id: 1,
    button: 0,
    x: sight.safe[3] + 26,
    y: sight.safe[0] + height - 24,
  }));
  assert.equal(map.step(315, sight, tap, false), true);
  map.open('Raum');
  tick(330);
  tick(335, 'm', true);
  assert.ok(!edges.includes(height / 4));
});

test('a moving report exposes only the visible portions of live actions and territories', () => {
  const paint = new ChartPaint({}, chart().state.data);
  const size = { width: 1688, height: 780, ratio: 2, safe: [5, 38, 10, 38] } as const;
  paint.begin(size, { x: 0, y: 0, w: 768, h: 375 }, 0);
  paint.band(305, 345, true, () => {
    paint.polygon('cell-tern', [
      [0, 240],
      [160, 240],
      [160, 375],
      [0, 375],
    ]);
    paint.hit('land', 220, 250, 100, 50);
    paint.hit('warp', 350, 300, 100, 60);
  });
  paint.band(0, 305, false, () => paint.hit('dir-close', 0, 0, 768, 375));
  assert.equal(paint.pick(250, 280), '');
  for (const [x, id] of [
    [80, 'cell-tern'],
    [400, 'warp'],
  ] as const) {
    assert.equal(paint.pick(x, 304), '');
    assert.equal(paint.pick(x, 305), id);
    assert.equal(paint.pick(x, 344), id);
    assert.equal(paint.pick(x, 345), '');
  }
});

test('chart reports reverse in place and forget the previous sweep after resize or steady mode', () => {
  const { state } = chart();
  for (const modal of ['fleets', 'war', 'guide', 'worlds', 'council'] as const) {
    const motion = new ChartMotion();
    const frame = (time: number, open: boolean, width = 1280, steady = false) =>
      motion.frame({ ...state, time, modal: open ? modal : '' }, width, 720, steady);
    assert.equal(frame(0, false), undefined);
    frame(0.01, true);
    const edge = frame(0.05, true)!.edge;
    assert.ok(edge > 0 && edge < 720);
    assert.ok(Math.abs(edge - frame(0.06, false)!.edge) < 0.001);
    const retreat = frame(0.1, false)!.edge;
    assert.ok(retreat < edge && retreat > 0);
    assert.ok(Math.abs(retreat - frame(0.11, true)!.edge) < 0.001);
    assert.equal(frame(0.12, true, 1024), undefined);
    assert.equal(frame(0.13, false, 1024, true), undefined);
  }
});

test('Back retraces only visited scales with their own bearing, tilt, offset and magnification', () => {
  const { state, navigation, activate, keys, path } = chart();
  state.at = state.world;
  const camera = () => {
    navigation.step(0, true);
    return [path(), state.yaw, state.overhead, state.panX, state.panY, state.zoom, state.zoomTarget];
  };
  keys('t', 'e', '+');
  Object.assign(state, { panX: 38, panY: -12 });
  const galaxy = camera();
  activate('sector-haven', 'camera', 'zoom-in', 'zoom-in');
  Object.assign(state, { panX: 14, panY: 28 });
  const sector = camera();
  activate('open-system', 'zoom-in');
  Object.assign(state, { panX: -75, panY: 12 });
  const system = camera();
  activate('inspect', 'site-1', 'up');
  assert.deepEqual(camera(), system);
  assert.equal(state.site, 1, 'the inspected site stays selected on its planet');
  keys('Escape');
  assert.deepEqual(camera(), sector);
  keys('Backspace');
  assert.deepEqual(camera(), galaxy);
  activate('open-system', 'up');
  assert.deepEqual(camera(), galaxy, 'a direct jump does not add a sector');
});

test('orbit shortcuts and lookups preserve the previous system, and G or the compass always reaches the galaxy', () => {
  const { state, activate, keys, path } = chart();
  const galaxy = path();
  activate('open-system', 'zoom-in');
  const system = path();
  keys(' ');
  assert.deepEqual([state.world.id, state.level], ['raum', 3]);
  activate('return');
  assert.deepEqual(path(), system);
  assert.equal(state.zoom, 1.23);
  activate('index', 'dir-world-umbra', 'up');
  assert.deepEqual(path(), system);
  activate('position', 'level-0');
  assert.deepEqual(path(), galaxy);
  activate('sector-haven', 'open-system', 'position');
  keys('g');
  assert.deepEqual(path(), galaxy);
  activate('cell-raum', 'open-system', 'inspect', 'return', 'up');
  assert.deepEqual([state.world.id, state.level], ['raum', 0]);
});

test('a zoomed keyboard selection follows the new planet and zoom cannot compound pan beyond the field', () => {
  const { state, activate, input, keys } = chart();
  const move = (x: number, y: number): ChartEvent => ({ kind: 'move', x, y, dx: 0, dy: 0 });
  const press = (down: boolean): ChartEvent => ({ kind: 'press', touch: true, down });
  for (const level of [0, 2]) {
    if (level) activate('open-system');
    activate('zoom-in');
    input(move(240, 250), press(true), move(1600, -680), press(false));
    assert.deepEqual([state.panX, state.panY], [0, 0], 'leaving the projection cancels the drag');
    input(move(180, 610), press(true), move(1120, 90), press(false));
    assert.deepEqual([state.panX, state.panY], [1280 * 0.65, -720 * 0.65], 'an in-bounds drag reaches both limits');
    keys('+');
    assert.equal(state.panX, 1280 * 0.65);
    assert.equal(state.panY, -720 * 0.65);
    const prior = state.zoomTarget;
    keys('ArrowRight');
    assert.notEqual(state.world.id, prior);
    assert.deepEqual([state.zoomTarget, state.panX, state.panY], [state.world.id, 0, 0]);
  }
});

test('the order must have been visible before Enter or a tap and stay current through release', () => {
  const { state, navigation, activate, keys } = chart();
  keys('Enter', 'Enter');
  assert.deepEqual([state.level, state.course, navigation.closed], [2, undefined, false]);
  const press = (down: boolean): ChartEvent => ({ kind: 'press', touch: true, down });
  const tap = (...events: ChartEvent[]) => navigation.input(events, () => 'warp', 1280, 720);
  tap({ kind: 'move', x: 240, y: 250, dx: 0, dy: 0 }, press(true));
  activate('planet-tern');
  tap(press(false));
  assert.equal(state.course, undefined);
  tap(press(true), { kind: 'wheel', dx: 0, dy: 80 }, press(false));
  assert.equal(state.course, undefined);
  state.at = state.world;
  keys('Enter', 'Enter');
  assert.deepEqual([state.level, state.plan, navigation.closed], [3, undefined, false]);
  keys('Enter');
  assert.equal(state.plan?.at, 'tern/cold-harbor');
});

test('Backspace repeat edits search only and the first press dismisses an open instrument', () => {
  const { state, input, activate, keys } = chart();
  const repeat: ChartEvent = { kind: 'key', down: true, key: 'Backspace', code: 'Backspace', repeat: true };
  activate('open-system', 'details');
  keys('Backspace');
  input(repeat);
  assert.deepEqual([state.details, state.level], [false, 2]);
  activate('tools');
  keys('Backspace');
  assert.deepEqual([state.tools, state.level], [false, 2]);
  keys('m', 't', 'e', 'r', 'n');
  input(repeat, repeat);
  assert.equal(state.query, 'te');
});

test('guest inspection follows the current leader choice even if a previous landing is still recorded', () => {
  const { state, navigation, activate } = chart();
  state.at = state.data.worlds[2]!;
  state.guest = true;
  state.chosen = { at: 'tern/south-cut', locked: false };
  state.landing = { at: 'tern/chain-ridge', site: 'chain-ridge', world: 'tern' };
  navigation.resume();
  assert.equal(state.site, 2);
  activate('up', 'site-0');
  assert.equal(state.site, 2, 'a stale globe control is inert on the system');
  activate('planet-nacre', 'planet-tern', 'inspect');
  assert.equal(state.site, 2);
  activate('site-1', 'land');
  assert.equal(state.plan, undefined);
  assert.equal(state.landing?.at, 'tern/chain-ridge');
});
