import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { UnionView } from '../../../shared/union/types.ts';
import { courtTan } from '../gpu/courtFigures.ts';
import { lens as viewAt } from '../gpu/raumPath.ts';
import { tableView } from '../gpu/unionCabin.ts';
import { basis, project } from '../mission/render/geometry.ts';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import { unionLink } from '../net/unionLink.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import type { MenuSaid } from '../platform/messages.ts';
import { BRIDGE_Z, FRIGATE_TABLE } from '../platform/vessel.ts';
import type { UnionOrders } from './conquestTypes.ts';
import { FrigateChart, joinMap, stepVisit, toBridge, toDeck, type Behind, type Walked } from './frigateChart.ts';
import { type ConsoleView, GalaxyRoute } from './galaxyRoute.ts';
import type { HomeRoute } from './homeRoute.ts';
import type { Layers } from './layers.ts';
import { stationButton } from './deckStation.ts';
import { fileOf, key, padOf, pointer, shellAt, VIEW } from './shellForTests.ts';

const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} for ${b}`);

test("a camera keeps its place and its aim between the frigate's deck and the bridge", () => {
  for (const [eye, yaw, pitch] of [
    [[11.2, 1.9, 0.4], Math.PI / 2, -0.3],
    [[13.4, 2.4, -2.1], 2.6, -0.7],
    [[8, 1.65, 3], 0.2, 0.1],
  ] as const) {
    const deck = viewAt([...eye], yaw, pitch, 0, 1.04);
    const back = toDeck(toBridge(deck));
    for (const axis of ['eye', 'right', 'up', 'front'] as const)
      deck[axis].forEach((value, i) => near(back[axis][i]!, value, axis));
    assert.equal(back.fov, 1.04);
  }
});

test("the city draws the table exactly where the map's lens has it, on a wide screen and a tall one", () => {
  const camera = { x: 0.4, y: 2.2, z: BRIDGE_Z + 2.1, yaw: -0.2, pitch: -0.5, fov: 1.04 };
  for (const [width, height] of [
    [1280, 720],
    [2560, 1080],
    [390, 844],
  ] as const) {
    const aspect = width / height;
    const view = toDeck(camera);
    const sent = tableView(view, aspect, courtTan(view, aspect), 0);
    const [eye, right, up, front] = [0, 4, 8, 12].map((first) => sent.slice(first, first + 3));
    for (const [x, y, z] of [
      [0, 1.03, 0],
      [1.3, 1.03, 0.8],
      [-1, 0, -0.9],
    ] as const) {
      const point = [x, y, z].map((value, i) => value - eye![i]!);
      const along = (way: number[]) => way.reduce((sum, value, i) => sum + value * point[i]!, 0);
      const depth = along(front!);
      const seen = project(camera, basis(camera), x, y, BRIDGE_Z + z, width, height);
      near(depth, seen.depth, 'depth');
      near(((1 + (along(right!) * sent[16]!) / depth) * width) / 2, seen.x, 'across');
      near(((1 - (along(up!) * sent[17]!) / depth) * height) / 2, seen.y, 'down');
    }
  }
});

const union = { name: 'Lake Patrol', tag: 'LAKE', home: 'raum', goal: '', ship: { planet: 'raum' } };
const viewOf = (rank: string, tag = 'LAKE', planet = 'raum') => {
  const house = { ...union, ship: { planet } };
  return {
    me: { aboard: 'LAKE', tag, rank },
    union: tag === 'LAKE' ? house : null,
    visiting: tag === 'LAKE' ? null : house,
    formations: [{ name: 'Lake Patrol', tag: 'LAKE', planet, aboard: [{}, {}] }],
  } as unknown as UnionView;
};
const standing: Walked = {
  player: { x: 12, z: 0, yaw: Math.PI / 2, pitch: -0.2 },
  cam: viewAt([11, 1.9, 0.4], Math.PI / 2, -0.25, 0, 1.095),
  seated: false,
  touch: false,
  padMode: false,
  behind: () => undefined,
};

test('the map opens to a commander at the long side of the table, facing it, and to nobody in a seat', (context) => {
  context.mock.method(unionLink, 'current', () => viewOf('Member'));
  const map = new FrigateChart({ time: 60, walks: () => true });
  assert.ok(!map.aboard && !map.near());
  const stands = (seen: Partial<Walked['player']>, seated = false) => {
    map.walked = { ...standing, seated, player: { ...standing.player, ...seen } };
    return map.near();
  };
  assert.ok(stands({}) && map.aboard);
  assert.ok(stands({ x: 11.5, z: 1.1 }));
  assert.ok(!stands({ x: 10.9 }), 'too far');
  assert.ok(!stands({ z: 1.5 }), 'past its end');
  assert.ok(!stands({ yaw: -Math.PI / 2 }), 'turned away');
  assert.ok(!stands({}, true), 'seated');
});

function visit(context: TestContext, first = viewOf('Officer')) {
  let now = 0;
  let view = first;
  context.mock.method(unionLink, 'current', () => view);
  const sent: unknown[] = [];
  context.mock.method(unionLink, 'order', (action: unknown) => void sent.push(action));
  const { shell, asked } = shellAt('orbit', { profile: fileOf({ cleared: true, save: 'orbit', planet: 'Nacre' }) });
  const handed: unknown[] = [];
  shell.handBack = (walks) => void handed.push(walks);
  const said: string[] = [];
  const platform = {
    view: VIEW,
    pad: null as Pad | null,
    menus: (one: MenuSaid) => void (one.kind === 'announce' && said.push(one.text)),
  };
  const logs: string[] = [];
  const told: (UnionOrders | undefined)[] = [];
  const painted: Behind[] = [];
  const chart: ConsoleView = {
    landing: undefined,
    course: undefined,
    settle: () => void logs.push('settle'),
    asked: () => undefined,
    tell: () => [],
    union: (orders) => void told.push(orders),
    open: (planet, guest) => void logs.push(`open ${planet}${guest ? ' held' : ''}`),
    glass: (_target, planet) => void logs.push('glass ' + planet),
    step: (_now, _size, events) => events.some((event) => event.kind === 'key' && event.down && event.key === 'b'),
    draw: () => void logs.push('draw'),
  };
  const galaxy = new GalaxyRoute({} as GPUDevice, platform, { glyphs: {} }, () =>
    Promise.resolve({ map: chart, glass: {} as GPUTexture, focus: { draw() {}, release() {} } }),
  );
  galaxy.fit(VIEW);
  galaxy.station('Nacre', false, null);
  let busy = false;
  const walks: InputEvent[][] = [];
  const clock = {
    get time() {
      return 60 + now / 1000;
    },
    walks: () => !busy,
  };
  const map = new FrigateChart(clock);
  map.walked = { ...standing, behind: (_target, _time, behind) => void painted.push(behind) };
  const home = {
    ...{ active: true, map },
    step: (_shell: unknown, _elapsed: number, events: InputEvent[]) => void (map.open || walks.push(events)),
  } as unknown as HomeRoute;
  joinMap(home, galaxy, shell, () => REF_SCREEN);
  const frame = (...events: InputEvent[]) =>
    stepVisit(home, galaxy, shell, REF_SCREEN, { now: (now += 100), elapsed: 0.1 }, events, []);
  const layers = {
    bridge: {} as GPUTexture,
    ctx: { clearRect() {} },
    draw() {},
    chart: () => ({}),
  } as unknown as Layers;
  return {
    ...{ galaxy, map, chart, shell, asked, handed, said, sent, logs, told, painted, walks, platform, frame },
    wait: (frames = 10) => {
      for (let i = 0; i < frames; i++) frame();
    },
    draw: () =>
      galaxy.draw(
        layers,
        () => undefined,
        shell,
        REF_SCREEN,
        () => assert.fail("the vessel's readings"),
      ),
    shows: (next: UnionView) => (view = next),
    menu: (up: boolean) => (busy = up),
  };
}

test("the frigate's table opens the same map over its own deck, and closing it gives the walk back", async (context) => {
  const { galaxy, frame, wait, draw, logs, walks, handed, said, painted, asked } = visit(context);
  await galaxy.prepare();
  assert.equal(frame(key('m')), true);
  assert.deepEqual([logs.at(-1), walks.length], ['open Raum', 0], "the frigate's planet, not the vessel's");
  assert.equal(said.at(-1), 'Galaxy map. B returns to the deck.');
  frame();
  assert.ok(draw());
  const [first] = painted;
  assert.ok(first!.readings > 0.5 && first!.readings < 1 && first!.lift > 0);
  wait();
  assert.ok(draw() && galaxy.full);
  assert.equal(painted.at(-1)!.readings, 0);
  // The lens settles over the table's own long side, and nothing of the walk was stepped.
  const { eye, front } = painted.at(-1)!.cam;
  assert.ok(eye[0] < FRIGATE_TABLE.x - 2 && Math.abs(eye[2]) < 0.01 && front[0] > 0.9);
  assert.equal(walks.length, 0);
  frame(key('b'));
  wait();
  assert.ok(!galaxy.active && walks.length > 0);
  assert.deepEqual(handed, [true]);
  assert.equal(said.at(-1), 'Lake Patrol. Union deck.');
  assert.ok(!asked.includes('lock true'), 'the walk takes the mouse back itself');
});

test('an officer sets a course for the frigate, and the mission locked in on the vessel stays', async (context) => {
  const { galaxy, chart, frame, wait, sent, logs, told, shell } = visit(context);
  await galaxy.prepare();
  frame(key('e'));
  wait();
  assert.deepEqual([told.at(-1)!.officer, told.at(-1)!.ships[0]!.crew], [true, 2]);
  Object.assign(chart, { course: 'Tern' });
  frame(key('b'));
  wait(20);
  assert.deepEqual(sent, [{ type: 'jump', planet: 'tern' }]);
  assert.ok(!logs.includes('settle') && !shell.take().acts?.length);
});

test('a member and a guest read the map, and give the frigate no course', async (context) => {
  for (const view of [viewOf('Member'), viewOf('Leader', 'ROSE')]) {
    const { galaxy, chart, frame, wait, sent, logs, said, told } = visit(context, view);
    await galaxy.prepare();
    frame(key('e'));
    wait();
    assert.ok(logs.includes('open Raum held'));
    assert.equal(told.at(-1)!.officer, false);
    Object.assign(chart, { course: 'Tern' });
    frame(key('b'));
    wait(20);
    assert.deepEqual([sent, said.at(-1)], [[], 'Warp canceled.']);
    context.mock.restoreAll();
  }
});

test('the open map follows the frigate to another planet, and goes with its deck', async (context) => {
  const { galaxy, map, frame, wait, logs, said, shows, walks } = visit(context);
  await galaxy.prepare();
  frame(key('e'));
  wait();
  shows(viewOf('Officer', 'LAKE', 'umbra'));
  frame();
  assert.deepEqual([logs.at(-1), said.at(-1)], ['open Umbra', 'Galaxy map. Your frigate is at Umbra.']);
  map.walked = undefined;
  assert.equal(frame(), false);
  assert.ok(!galaxy.active && walks.length === 1);
});

test("a menu over the deck closes the map, and the walk's own keys are its own away from the table", async (context) => {
  const { galaxy, map, frame, wait, walks, menu, platform, shell } = visit(context);
  await galaxy.prepare();
  frame(key('e'));
  wait();
  menu(true);
  assert.equal(frame(), false);
  assert.ok(!galaxy.active);
  menu(false);
  map.walked = { ...standing, player: { ...standing.player, x: 2 } };
  frame(key('m'), key('e'));
  assert.equal(walks.at(-1)!.length, 2);
  // A button held down all the way to the table does not open it.
  platform.pad = padOf([0]);
  frame();
  map.walked = standing;
  assert.equal(frame(), false);
  platform.pad = padOf();
  frame();
  platform.pad = padOf([0]);
  assert.equal(frame(), true);
  assert.equal(shell.padMode, true);
});

test('a finger opens the map by its prompt, and the deck never feels it', async (context) => {
  const { galaxy, frame, walks, shell, map } = visit(context);
  await galaxy.prepare();
  const box = stationButton(REF_SCREEN, VIEW);
  const scale = VIEW.width / VIEW.ratio / REF_SCREEN.width;
  const [x, y] = [(box.x + box.w / 2) * scale, (box.y + box.h / 2) * scale];
  for (const together of [true, false]) {
    map.walked = { ...map.walked!, touch: false };
    const [down, up] = [pointer('down', 'touch', x, y), pointer('up', 'touch', x, y)];
    if (together) frame(down, up);
    else {
      frame(down);
      frame(up);
    }
    assert.ok(galaxy.active, together ? 'in one frame' : 'over two');
    assert.ok(shell.touchMode);
    assert.ok(!walks.flat().some((event) => event.kind === 'pointer'));
    galaxy.stop();
  }
});

test('a finger on the deck lets a held mouse go, as in a mission, since a held one hides where it pressed', (context) => {
  const { frame, shell, asked } = visit(context);
  shell.locked = true;
  frame(pointer('down', 'mouse', 5, 5));
  assert.ok(!asked.includes('lock false'));
  frame(pointer('down', 'touch', -1, 0));
  assert.ok(asked.includes('lock false'));
});
