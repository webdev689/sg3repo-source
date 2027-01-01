import type { HomeFrame } from './homeInput.ts';
import { escorts } from './unionWing.ts';
import { act, register, createRegistry, view as viewOf } from '../../../shared/union/registry.ts';
import assert from 'node:assert/strict';
import type { UnionView } from '../../../shared/union/types.ts';
import { unionLink } from '../net/unionLink.ts';
import type { Platform } from '../platform/platform.ts';
import { HomeRoute } from './homeRoute.ts';
import { fileOf, key, shellAt, VIEW } from './shellForTests.ts';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import { test } from 'node:test';
import type { City } from '../gpu/raumData.ts';
import { motion, resident } from '../gpu/raumData.ts';
import { lens } from '../gpu/raumPath.ts';
import { courtSight, courtObstructed } from '../gpu/courtSight.ts';
import { buildAvenue, unionmaster, unionStop, counter } from '../gpu/unionAvenue.ts';
import { buildUnionDeck, deckStations } from '../gpu/unionDeck.ts';
import { canAddress, courtResident } from './courtResidents.ts';
import { unionTarget } from './courtDirectory.ts';
import { clear, cityGuide, wardAt } from './courtGuide.ts';
import { courtWalk } from './courtWalk.ts';
import type { CommanderView } from './commanderView.ts';
import { deckStation, dutyAt, UnionRoom } from './unionRoom.ts';
import type { Signal } from '../mission/arms/painter.ts';
import { fittings, validPlacement } from '../../../shared/union/catalog.ts';
import type { Frigate, Formation } from '../../../shared/union/types.ts';
import { unionFlight } from './unionOrbit.ts';
import { UNION_PLACES } from '../mission/keel/neighbours.ts';
import { unionPortrait } from './unionPortrait.ts';
import { bands, frigateFaces } from '../gpu/unionPaint.ts';
import { sigilGrid, sigilColors } from '../platform/unionSigil.ts';
import { commandHull } from '../mission/keel/commandHull.ts';
import { flagshipBuffer } from '../mission/keel/flagship.ts';
import { factions } from '../../../shared/crew/portrait.ts';

const sigil = { base: 0, mark: 3, tint: 4 };
function city(): City {
  return {
    parts: [],
    blocks: [],
    lights: [],
    glows: [],
    movers: [],
    flora: [],
    people: [],
    tex: {},
    cutData: { clips: [], periods: { idle: 1, walk: 1, read: 1 }, aliases: {}, once: [], samples: '', poses: '' },
  };
}
const ship = (): Frigate => ({ level: 1, planet: 'raum', paint: 1, light: 2, props: [], foundry: 'Crimson' });

test('A continuous signed avenue walks to a visible desk. Traffic, door jambs and counters block entry.', () => {
  const site = city(),
    chunks: Float32Array[] = [];
  let first = 0;
  const signs = new Set<string>();
  buildAvenue(
    site,
    (key) => {
      signs.add(key);
      return [0, 0, 1, 1];
    },
    (mesh, id, track = []) => {
      const vertices = mesh.finish();
      assert.ok(vertices.every(Number.isFinite));
      chunks.push(vertices);
      site.parts.push({ id, track, first, count: vertices.length / 12, min: [-6, 0, 23], max: [6, 20, 72] });
      first += vertices.length / 12;
    },
  );
  assert.ok(signs.has('UNIONMASTER') && signs.has('UNION AVENUE'));
  const sight = courtSight(site, chunks);
  assert.equal(site.people.length, 5);
  const master = courtResident(site.people.find((item) => item.id === unionmaster)!);
  assert.equal(master.role, 'Unionmaster');
  assert.ok(canAddress(master));
  assert.equal(courtObstructed(sight, unionStop.x, unionStop.z, counter.x, counter.z), false);
  assert.equal(courtObstructed(sight, 2.62, 57, 2.62, 60), true);
  for (const [x, z] of [
    [2, 43],
    [2.76, 58.4],
    [0, 66.8],
    // The lit jambs and keypads beside the registry door.
    [-1.8, 57.7],
    [1.49, 57.7],
  ] as const)
    assert.equal(clear(site.blocks, x, z), false);
  const guide = cityGuide(site);
  assert.deepEqual(guide.goal(unionTarget), unionStop);
  const player = { x: 0, z: 20, yaw: Math.PI, pitch: 0, bob: 0 };
  const frame = {
    time: 90,
    touch: false,
    alias: 'Pilot',
    x: 0,
    z: 1,
    turn: 0,
    tilt: 0,
    dt: 0.05,
    use: false,
    lock: false,
    back: false,
    steady: true,
    sprint: true,
  };
  for (let step = 0; step < 220; step++) {
    const guidance = guide.follow(player, unionTarget);
    assert.ok(guidance);
    if (guidance.arrived) break;
    player.yaw += guidance.angle;
    courtWalk(player, frame, site.blocks, undefined, true);
    assert.ok(clear(site.blocks, player.x, player.z));
  }
  assert.ok(guide.follow(player, unionTarget)?.arrived);
  assert.equal(wardAt(player.x, player.z), unionTarget);
  const cam = lens([0, 1.65, 24], 0, 0, 0, 1);
  const vehicles = site.parts.filter((item) => item.track.length);
  assert.equal(vehicles.length, 6);
  for (const part of vehicles) {
    const frames = Array.from({ length: 112 }, (_unused, i) => motion(part, 60 + i * 0.05, cam));
    assert.ok(frames.some((frame) => frame === null));
    for (const [i, pose] of frames.entries()) {
      if (!pose) continue;
      assert.ok(!clear(site.blocks, pose[0], pose[2]));
      const before = frames[i - 1];
      if (before) assert.ok(Math.abs(pose[2] - before[2]) < 0.5);
    }
  }
  for (const item of site.people.slice(1)) {
    const route = item.track.map((_unused, i) => resident(item, i / 6));
    assert.ok(route.every((pose) => clear(site.blocks, pose.x, pose.z)));
    assert.ok(route.some((pose) => pose.action === 'walk'));
  }
});

test('A fully furnished deck keeps its stations and crew lanes open, with proper collisions and a free window', () => {
  const frigate = ship();
  for (let z = -4; z <= 4; z++)
    for (let x = -6; x <= 6; x++) {
      const id = frigate.props.length;
      const turn = id % 4;
      if (validPlacement(frigate, x, z, turn))
        frigate.props.push({ id, turn, x, z, by: 'owner', kind: fittings[id % fittings.length]! });
    }
  const deck = buildUnionDeck(city(), frigate, sigil);
  assert.equal(frigate.props.length, 96);
  assert.ok(deck.vertices.every(Number.isFinite));
  assert.equal(deck.vertices.length % 36, 0);
  assert.equal(
    deck.seats.length,
    frigate.props.filter((item) => item.kind === 'sofa' || item.kind === 'bench').length * 2,
  );
  for (const item of frigate.props) assert.equal(clear(deck.city.blocks, item.x * 2, item.z * 2), item.kind === 'rug');
  for (let i = 0; i < 320; i++) {
    const pos = dutyAt(0, i / 2);
    assert.ok(clear(deck.city.blocks, pos.x, pos.z));
  }
  const paths = cityGuide(deck.city).pathsFrom({ x: 0, z: 9.5 });
  for (const station of deckStations) {
    const x = station.place === 'vendor' ? -12 : station.place === 'map' ? 12 : station.x,
      z = station.z === 0 ? 0 : 10;
    const player = { x, z, yaw: Math.atan2(station.x - x, z - station.z) };
    assert.ok(paths(player).length, station.place);
    assert.equal(deckStation(player, deck)?.place, station.place);
    // A guest reads the map too. Only the fittings are the Union's own.
    assert.equal(deckStation(player, deck, true)?.place, station.place === 'layout' ? undefined : station.place);
    player.yaw += Math.PI;
    assert.equal(deckStation(player, deck), undefined);
  }
  assert.ok(!courtObstructed(deck.sight, 0, 9.5, 0, -17));
  for (const [x, z] of [
    [0, -12.13],
    [15.71, 6],
    [0, 12.17],
    [-15.7, -3],
  ] as const)
    assert.equal(clear(deck.city.blocks, x, z), false);
  const second = buildUnionDeck(city(), { ...ship(), planet: 'tern' }, sigil);
  assert.notDeepEqual(deck.sky, second.sky);
});

test('Every Foundry hull keeps its original shape under Union paint and escorts use the real owner fits', () => {
  for (const [index, faction] of factions.entries()) {
    const original = flagshipBuffer(index),
      painted = flagshipBuffer(index, 3);
    assert.equal(original.byteLength, painted.byteLength);
    assert.notDeepEqual(new Uint8Array(original), new Uint8Array(painted));
    const group: Formation = {
      tag: 'UNIT',
      name: 'Construction',
      sigil,
      foundry: faction,
      planet: 'raum',
      paint: 3,
      level: 2,
      aboard: [
        {
          id: 'one',
          name: 'Iona',
          foundry: faction,
          ai: true,
          tag: 'UNIT',
          rank: 'Officer',
          aboard: 'UNIT',
          livery: 4,
          modules: 7,
          vessel: 'Arrow',
        },
        {
          id: 'two',
          name: 'Xan',
          foundry: faction,
          ai: false,
          tag: 'UNIT',
          rank: 'Member',
          aboard: 'UNIT',
          livery: 3,
          modules: 2,
          vessel: 'Vega',
        },
      ],
    };
    const ships = unionFlight([group], 'Raum', 'UNIT', 0, true);
    assert.equal(ships.length, 3);
    assert.deepEqual(
      ships.map(({ label, tag }) => [label, tag]),
      [
        ['Construction', 'UNIT'],
        ['Iona', 'UNIT'],
        ['Xan', 'UNIT'],
      ],
    );
    assert.equal(ships[0]?.capital, faction);
    assert.equal(ships[0]?.paint, 3);
    assert.deepEqual(ships[0]?.unionSigil, group.sigil);
    assert.equal(ships[1]?.vessel, 'Arrow');
    assert.equal(ships[1]?.modules, 7);
    assert.equal(ships[2]?.livery, 3);
    assert.deepEqual(unionFlight([group], 'tern', 'UNIT', 0, false), []);
    const busy = Array.from({ length: 12 }, (_unused, k) => ({
      ...group,
      tag: 'ROW' + k,
      aboard: Array.from({ length: 24 }, (_unused, n) => ({ ...group.aboard[n % 2]!, id: 'test' + n })),
    }));
    const visible = unionFlight(busy, 'raum', 'ROW7', 90000, false);
    assert.equal(visible[0]?.id, 'union:ROW7');
    assert.ok(visible.length <= UNION_PLACES);
    assert.equal(visible.length % 25, 0);
    assert.equal(new Set(visible.map((item) => item.id)).size, visible.length);
    const near = busy.slice(0, 3);
    for (const own of ['', 'ROW0']) {
      const hulls = new Set<string>();
      for (const now of [0, 45000, 90000])
        for (const item of unionFlight(near, 'raum', own, now, false)) if (item.capital) hulls.add(item.id);
      assert.equal(hulls.size, near.length);
    }
    const crowded = near.slice(0, 2).map((house) => ({
      ...house,
      aboard: [...house.aboard, ...house.aboard.map((person) => ({ ...person, id: 'guest' + person.id }))],
    }));
    const escorts = new Set<string>();
    for (const now of [0, 45000]) {
      const contacts = unionFlight(crowded, 'raum', 'ROW0', now, false);
      assert.equal(contacts.length, UNION_PLACES);
      for (const item of contacts) if (!item.capital) escorts.add(item.id);
    }
    assert.equal(escorts.size, 96);
  }
});

test('Server boarding takes input from the bridge or Court, releases public attendance, and returns to the correct location', async (context) => {
  const member = { id: 'host', aboard: 'UNIT' };
  const active = { me: member, union: { tag: 'UNIT', name: 'Construction', ship: ship() } } as unknown as UnionView;
  let aboard = false;
  context.mock.method(unionLink, 'current', () => (aboard ? active : undefined));
  const activated: string[] = [];
  context.mock.method(unionLink, 'open', (place: string) => activated.push(place));
  for (const direct of [true, false]) {
    const profile = fileOf({ cleared: true, save: 'orbit' });
    const { shell } = shellAt('orbit', { age: 18.5, profile }, false);
    const platform = { view: VIEW, pad: null, menus() {}, sound: { score() {} } } as unknown as Platform;
    let left = 0,
      frames = 0;
    const presence = {
      selfId: 'here',
      roster: () => [],
      stands() {},
      frame() {
        frames++;
      },
      leave() {
        left++;
      },
    };
    const home = new HomeRoute(platform, () => Promise.resolve({ presence, draw() {}, canBoard: () => true }));
    aboard = direct;
    if (direct) home.deckInput(shell, REF_SCREEN, 0, []);
    else home.enter(shell);
    assert.ok(home.active);
    await Promise.resolve();
    home.step(shell, 1.5, []);
    home.step(shell, 57, []);
    assert.ok(home.showsHome);
    if (!direct) {
      assert.ok(frames > 0);
      assert.equal(left, 0);
    }
    const before = frames;
    aboard = true;
    home.step(shell, 0.04, []);
    assert.equal(frames, before);
    if (!direct) assert.equal(left, 1);
    assert.equal(home.canVisit(shell), false);
    assert.equal(home.canChat, false);
    home.step(shell, 0.04, [key('Tab')]);
    assert.equal(activated.pop(), 'social');
    aboard = false;
    home.step(shell, 0.04, []);
    assert.equal(home.active, !direct);
    if (!direct) {
      assert.ok(frames > before);
      home.stop();
    }
  }
});

test('the observation window tracks a commander arriving and leaving across a jump', () => {
  const state = createRegistry(1);
  const actor = register(state, { id: 'pilot', name: 'River', ai: false, credits: 6800, foundry: 'Jovian' });
  const inspect = () => {
    const data = viewOf(state, actor.id);
    return escorts(city(), data, data.union!, 0, true);
  };
  act(state, actor.id, { type: 'apply' });
  act(state, actor.id, { type: 'found', name: 'High Tide', tag: 'TIDE', sigil });
  act(state, actor.id, { type: 'pledge', credits: 6000 });
  act(state, actor.id, { type: 'frigate' });
  assert.equal(inspect(), undefined);
  act(state, actor.id, { type: 'board' });
  const first = inspect()!;
  assert.ok(first.length > 0 && first.every(Number.isFinite));
  const room = viewOf(state, actor.id);
  const fleet = room.formations[0]!;
  fleet.aboard = Array.from({ length: 48 }, (_unused, i) => ({ ...fleet.aboard[0]!, id: 'crew' + i }));
  room.formations.push({ ...fleet, tag: 'ALLY' });
  const full = escorts(city(), room, room.union!, 0, true)!;
  assert.ok(full.every(Number.isFinite));
  const faction = factions.indexOf(actor.foundry);
  assert.equal(
    full.length,
    36 * (6 * commandHull(faction).faces.length + 42 * commandHull(faction, true).faces.length),
  );
  // From the centre aisle every flight clears the sill and sloping corners.
  for (let i = 0; i < full.length; i += 12) {
    const ratio = -12 / full[i + 2]!;
    const height = 1.65 + (full[i + 1]! - 1.65) * ratio;
    assert.ok(height > 1.02 && height < 6.47);
    assert.ok(Math.abs(full[i]! * ratio) < 10.49);
  }
  for (let i = 2; i < first.length; i += 12) assert.ok(first[i]! < -13);
  act(state, actor.id, { type: 'jump', planet: 'juniper' });
  assert.deepEqual(inspect(), first);
  act(state, actor.id, { type: 'exit' });
  assert.equal(inspect(), undefined);
});

test('each read of the register keeps the escorts already drawn, until someone aboard changes', (context) => {
  const state = createRegistry(1);
  const actor = register(state, { id: 'pilot', name: 'River', ai: false, credits: 6800, foundry: 'Jovian' });
  act(state, actor.id, { type: 'apply' });
  act(state, actor.id, { type: 'found', name: 'High Tide', tag: 'TIDE', sigil });
  act(state, actor.id, { type: 'pledge', credits: 6000 });
  act(state, actor.id, { type: 'frigate' });
  act(state, actor.id, { type: 'board' });
  let snapshot = viewOf(state, actor.id);
  context.mock.method(unionLink, 'current', () => snapshot);
  const wings: (Float32Array | undefined)[] = [];
  const draw = (...args: unknown[]) => void wings.push(args[11] as Float32Array | undefined);
  const room = new UnionRoom({ city: city(), draw } as unknown as ConstructorParameters<typeof UnionRoom>[0]);
  const cam = lens([0, 1.65, 9.6], 0, 0, 0, 1.1);
  const frame = { time: 60, dt: 0, steady: true, turn: 0, tilt: 0, x: 0, z: 0 } as HomeFrame;
  const view = { third: false, court: () => ({ cam, yaw: 0 }) } as unknown as CommanderView;
  const pen = { save() {}, restore() {} } as unknown as OffscreenCanvasRenderingContext2D;
  const look = () => {
    room.draw({ width: 1280, height: 720 } as GPUTexture, pen, frame, view, {} as Signal, []);
    return wings.at(-1);
  };
  const first = look();
  assert.ok(first);
  snapshot = viewOf(state, actor.id);
  assert.equal(look(), first);
  actor.equipped = ['insignia'];
  snapshot = viewOf(state, actor.id);
  assert.notEqual(look(), first);
});

test('the furnishing editor updates the live camera on each draft change without playing held input', async () => {
  const profile = fileOf({ cleared: true, save: 'orbit' });
  const { shell } = shellAt('orbit', { age: 18.5, profile }, false);
  const platform = { view: VIEW, pad: null, menus() {}, sound: { score() {} } } as unknown as Platform;
  const frames: HomeFrame[] = [];
  const home = new HomeRoute(platform, () =>
    Promise.resolve({
      draw(_target, _ctx, frame) {
        frames.push(frame);
      },
      canBoard: () => true,
    }),
  );
  home.enter(shell);
  await Promise.resolve();
  const advance = (dt: number) => home.step(shell, dt, []);
  advance(0);
  advance(2);
  advance(57);
  const drawn = () => frames.length;
  const draw = () => {
    const ctx = { save() {}, restore() {}, clearRect() {} } as unknown as OffscreenCanvasRenderingContext2D;
    home.draw({ width: 960, height: 540 } as GPUTexture, ctx, { glyphs: {} });
    return frames.at(-1)!;
  };
  const count = drawn();
  try {
    unionLink.open('layout');
    advance(0.1);
    draw();
    assert.equal(drawn(), count);
    unionLink.draft = { kind: 'plant', id: 0, x: 1, z: 1, turn: 0 };
    const preview = draw();
    assert.equal(drawn(), count + 1);
    assert.deepEqual([preview.dt, preview.x, preview.use], [0, 0, false]);
    draw();
    assert.equal(drawn(), count + 1);
    unionLink.draft = { ...unionLink.draft, turn: 1 };
    draw();
    assert.equal(drawn(), count + 2);
    unionLink.draft = undefined;
    draw();
    assert.equal(drawn(), count + 3);
  } finally {
    unionLink.close();
  }
});

test('turning back from a frigate that will not load keeps the vessel, until the player boards again', async (context) => {
  const active = { me: { id: 'host', aboard: 'UNIT' }, union: { tag: 'UNIT', name: 'Construction', ship: ship() } };
  let aboard = true;
  context.mock.method(unionLink, 'current', () => (aboard ? (active as unknown as UnionView) : undefined));
  const platform = { view: VIEW, pad: null, menus() {}, fault() {}, sound: { score() {} } } as unknown as Platform;
  for (const load of [() => new Promise<never>(() => {}), () => Promise.reject(Error('offline'))]) {
    const profile = fileOf({ cleared: true, save: 'orbit' });
    const { shell } = shellAt('orbit', { age: 18.5, profile }, false);
    const home = new HomeRoute(platform, load);
    const deck = () => home.deckInput(shell, REF_SCREEN, 0, [key('w')]);
    deck();
    assert.ok(home.active);
    for (let i = 0; i < 3; i++) {
      home.step(shell, 1, [key('Escape')]);
      await Promise.resolve();
    }
    assert.equal(home.active, false);
    assert.equal(deck().length, 1, 'the deck has its keys again');
    assert.equal(home.active, false);
    // Another trip is the player's to ask for: by the deck's own control, or by leaving the frigate and boarding again.
    home.enter(shell);
    assert.ok(home.active);
    home.step(shell, 1, [key('Escape')]);
    await Promise.resolve();
    home.step(shell, 1, []);
    aboard = false;
    deck();
    aboard = true;
    deck();
    assert.ok(home.active);
    home.stop();
  }
});

test('An etched design reaches both sides of every Foundry frigate and its matching Unionmaster portrait', () => {
  const crest = { base: 5, mark: 11, tint: 1, pattern: 3, accent: 0, metal: 2, frame: 3 };
  const altered = { ...crest, accent: 4 };
  const inks = sigilColors(crest);
  const colors = sigilGrid(crest).map((row) => Array.from(row, (digit) => inks[Number(digit)]!));
  const woven = colors.map((row) => row.map(() => 'transparent'));
  for (const [start, end, row, color] of bands(crest)) woven[row]!.fill(color, start, end);
  assert.deepEqual(woven, colors);
  assert.notDeepEqual(bands(crest), bands(altered));
  for (const [index, foundry] of factions.entries()) {
    const steel = frigateFaces(index);
    const faces = frigateFaces(index, crest);
    assert.equal(faces.length, steel.length + 4 * bands(crest).length);
    for (const side of [-1, 1]) {
      const sideFaces = faces.slice(steel.length).filter(({ a }) => Math.sign(a[2]) === side);
      assert.equal(sideFaces.length, 2 * bands(crest).length);
      for (const [i, run] of bands(crest).entries()) {
        const face = sideFaces[i * 2]!;
        assert.equal(face.color, run[3]);
        assert.ok(face.a[1] > face.b[1]);
        assert.ok((face.c[0] - face.a[0]) * side > 0);
      }
    }
    const painted = new Uint8Array(flagshipBuffer(index, 2, crest));
    const original = new Uint8Array(flagshipBuffer(index, 2));
    assert.deepEqual(painted.subarray(0, original.length), original);
    const model = unionPortrait(foundry, crest);
    assert.equal(model.paths.length, faces.length * 7);
    assert.equal(unionPortrait(foundry, { ...crest }), model);
    const replaced = unionPortrait(foundry, altered);
    assert.notEqual(model, replaced);
    assert.ok(replaced.colors.some((row) => row.every((ink) => ink === sigilColors(altered)[6])));
  }
});
