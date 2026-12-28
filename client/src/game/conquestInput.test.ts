import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConquestPass } from '../gpu/conquestPass.ts';
import { Conquest } from './conquest.ts';
import { ChartMotion } from './conquestMotion.ts';
import { GalaxyPad } from './galaxyPad.ts';
import { screenOf } from '../mission/scene/screen.ts';
import { UiMotion } from '../platform/uiMotion.ts';
import type { InputEvent } from '../platform/input.ts';
import { ChartPointer, type ChartEvent } from './conquestPointer.ts';
import { initial, Navigation } from './conquestInput.ts';
import type { World } from './conquestTypes.ts';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';

function planet(id: string, system: string): World {
  return {
    id,
    system,
    name: id,
    kind: 'ocean',
    seed: 1,
    ring: false,
    regions:
      id === 'raum'
        ? []
        : ['cold-harbor', 'chain-ridge', 'south-cut'].map((name, index) => ({
            id: id + '/' + name,
            name,
            lon: index * 2,
            lat: 0,
          })),
  };
}

function chart() {
  const worlds = [
    planet('raum', 'keel'),
    planet('nacre', 'vesper'),
    planet('tern', 'vesper'),
    planet('umbra', 'sable'),
  ];
  const systems = ['keel', 'vesper', 'sable'].map((id, index) => ({
    id,
    name: id,
    palette: index,
    sector: index === 2 ? 'pale-veil' : 'haven',
  }));
  const sectors = ['haven', 'pale-veil'].map((id) => ({ id, name: id }));
  const factions = ['crimson', 'jovian'].map((id) => ({ id, name: id, short: id, color: '#ffffff' }));
  const state = initial(
    { worlds, systems, sectors, factions },
    {
      hub: 'raum',
      sectors: sectors.map(({ id }, index) => ({
        id,
        centerDegrees: 180 * index,
        territories: (index ? ['umbra'] : ['nacre', 'tern']).map((worldId, slot) => ({
          worldId,
          band: 0,
          anchor: [slot * 30 - 15, 0.5],
          boundary: [
            [slot * 30 - 29, 0.3],
            [slot * 30 - 29, 0.7],
            [slot * 30 - 1, 0.7],
            [slot * 30 - 1, 0.3],
          ],
        })),
      })),
    },
  );
  const navigation = new Navigation(state);
  const activate = (...ids: string[]) => ids.forEach((id) => navigation.activate(id));
  const input = (...events: ChartEvent[]) => navigation.input(events, () => 'cell-tern', 1280, 720);
  const keys = (...values: string[]) =>
    input(...values.map((key): ChartEvent => ({ kind: 'key', key, code: key, down: true, repeat: false })));
  const path = () => [state.level, state.sector.id, state.system.id, state.world.id, state.at?.id, state.modal];
  return { state, navigation, activate, input, keys, path };
}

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

test('a planet opens only once the vessel is at it, and until then the chart warps there', () => {
  const { state, activate, navigation, keys, path } = chart();
  activate('system-vesper', 'planet-tern', 'site-1', 'land');
  assert.deepEqual([state.landing, navigation.closed], [undefined, false], 'nor can a site be set from afar');
  activate('system-sable', 'planet-umbra', 'inspect');
  assert.deepEqual(path(), [2, 'pale-veil', 'sable', 'umbra', 'raum', ''], 'a second press leaves it closed');
  assert.equal(state.course, undefined);
  state.landing = { at: 'tern/chain-ridge', world: 'tern', site: 'chain-ridge' };
  activate('warp');
  assert.equal(state.landing, undefined, 'a site set where it was is left behind');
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
  keys('Escape', 'Escape', 'Escape');
  assert.equal(navigation.closed, false);
  keys('Escape');
  assert.equal(navigation.closed, true);
});
test('Over Raum the chart opens on every front, and keeps the planet picked', () => {
  const { state, activate, navigation, keys } = chart();
  activate('position', 'inspect');
  assert.equal(state.world.id, 'raum');
  keys('Enter', 'ArrowRight', 'Enter');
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
test('Dragging or losing focus cancels a tap. Both zoom limits return to a centered 1x view', () => {
  const { state, activate, input } = chart();
  const move = (x: number): ChartEvent => ({ kind: 'move', x, y: 340, dx: 0, dy: 0 });
  const press = (down: boolean): ChartEvent => ({ kind: 'press', touch: false, down });
  input(move(200), press(true), move(266), press(false));
  assert.ok(state.yaw > 0);
  input(press(true), { kind: 'blur' }, press(false));
  assert.equal(state.world.id, 'nacre');
  for (let i = 0; i < 9; i++) activate('zoom-in');
  input(press(true), move(290), press(false));
  assert.ok(state.panX > 0);
  for (let i = 0; i < 6; i++) activate('zoom-out');
  assert.deepEqual([state.zoom, state.panX, state.panY, state.zoomTarget], [1, 0, 0, undefined]);
  activate('zoom-out', 'zoom-out', 'zoom-in');
  assert.equal(state.zoom, 1);
  input(press(true), move(291), press(false));
  assert.equal(state.world.id, 'tern');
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

test('Two taps in one frame use the newly opened keyboard instead of the world behind it', () => {
  const { state, navigation, activate } = chart();
  activate('index');
  function tap(y: number): ChartEvent[] {
    return [
      { kind: 'move', x: 190, y, dx: 0, dy: 0 },
      { kind: 'press', touch: false, down: true },
      { kind: 'press', touch: false, down: false },
    ];
  }
  let below = 'dir-world-tern';
  navigation.input(
    [...tap(132), ...tap(720)],
    (_horizontal, y) => (y < 150 ? 'dir-find' : below),
    390,
    844,
    () => {
      if (state.searchKeys) below = 'dir-key-N';
    },
  );
  assert.equal(state.modal, 'worlds');
  assert.equal(state.world.id, 'nacre');
  assert.equal(state.query, 'N');
});

test('System directory consumes Escape before the bridge, and reduced motion skips the tilt', () => {
  const { state, navigation, activate, keys } = chart();
  activate('toggle-systems');
  keys('Escape');
  assert.equal(state.systemsOpen, false);
  assert.equal(navigation.closed, false);
  keys('t');
  navigation.step(0, true);
  assert.equal(state.overhead, 1);
  activate('toggle-systems', 'system-sable');
  assert.equal(state.level, 2);
  assert.equal(state.system.id, 'sable');
  assert.equal(state.systemsOpen, false);
  keys('b');
  assert.equal(navigation.closed, true);
});
test('the SG3 pointer stream drives just one cursor and releases fingers without leaving hover', () => {
  const cursor = new ChartPointer();
  const touch = (id: number, phase: Extract<InputEvent, { kind: 'pointer' }>['phase'], x: number): InputEvent => ({
    kind: 'pointer',
    id,
    phase,
    x,
    y: 100,
    type: 'touch',
    button: 0,
  });
  const placed = (x: number) => ({ kind: 'move', x, y: 100, dx: 0, dy: 0 });
  assert.deepEqual(cursor.read([touch(1, 'down', 30), touch(2, 'down', 350)]), [
    placed(30),
    { kind: 'press', down: true, touch: true },
  ]);
  assert.deepEqual(cursor.read([touch(2, 'move', 320), touch(1, 'move', 60), touch(2, 'up', 300)]), [placed(60)]);
  assert.deepEqual(cursor.read([touch(1, 'up', 90), touch(1, 'lost', 90)]), [
    placed(90),
    { kind: 'press', down: false, touch: true },
    { kind: 'move', x: -1, y: -1, dx: 0, dy: 0 },
  ]);
  for (const phase of ['lost', 'cancel'] as const) {
    cursor.read([touch(1, 'down', 300)]);
    assert.deepEqual(cursor.read([touch(1, phase, 300), touch(1, 'up', 300)]), [{ kind: 'blur' }]);
  }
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
      y: 25,
    }));
  panel.open('Raum');
  assert.equal(panel.step(1010, size, tap(20), true), false);
  assert.equal(panel.step(1020, size, tap(58), true), true);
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
    x: 58,
    y: 25,
  }));
  assert.equal(map.step(315, sight, tap, false), true);
  map.open('Raum');
  tick(330);
  tick(335, 'm', true);
  assert.ok(!edges.includes(height / 4));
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

test('the controller cursor stays in the safe area and retires at its last position on disconnect', () => {
  const pad = new GalaxyPad();
  const motion = new UiMotion();
  const view = { width: 1688, height: 780, ratio: 2, safe: [5, 38, 10, 38] } as const;
  const screen = screenOf(view);
  const [top, right, bottom, left] = screen.safe;
  const samples: { x: number; y: number; alpha: number }[] = [];
  const ink = {
    globalAlpha: 1,
    save() {},
    restore() {
      this.globalAlpha = 1;
    },
    translate(x: number, y: number) {
      samples.push({ x, y, alpha: this.globalAlpha });
    },
    beginPath() {},
    arc() {},
    stroke() {},
    fillRect() {},
  };
  const draw = (time: number) => {
    samples.length = 0;
    motion.begin(time, false);
    pad.draw(ink as unknown as OffscreenCanvasRenderingContext2D, screen, motion);
    motion.end();
    return samples[0];
  };
  for (const direction of [1, -1]) {
    const stick = { standard: true, axes: [direction, direction], buttons: [], pressed: [] };
    const [event] = pad.read([], stick, [], 3, view);
    assert.ok(event?.kind === 'move');
    const { x, y } = draw(direction === 1 ? 0 : 0.2)!;
    assert.ok(x >= left + 8.99 && x <= screen.width - right - 8.99);
    assert.ok(y >= top + 8.99 && y <= screen.height - bottom - 8.99);
    assert.ok(Math.abs((event.x * view.ratio * screen.width) / view.width - x) < 0.01);
    assert.ok(Math.abs((event.y * view.ratio * screen.height) / view.height - y) < 0.01);
  }
  const last = draw(0.21)!;
  pad.read([], null, [], 0.01, view);
  assert.equal(pad.visible, false);
  const gone = draw(0.25)!;
  assert.equal(gone.x, last.x);
  assert.equal(gone.y, last.y);
  assert.ok(gone.alpha > 0 && gone.alpha < last.alpha);
  assert.equal(draw(0.34), undefined);
  const pressed = { standard: true, axes: [], buttons: [1], pressed: [true] };
  pad.read([], pressed, [], 0.01, view);
  assert.deepEqual(pad.read([], null, [true], 0.01, view), [{ kind: 'blur' }]);
});
