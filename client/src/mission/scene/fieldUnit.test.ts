import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';
import { deck, planExpedition } from '../operations/expeditionPlan.ts';
import { elevation, tier } from '../operations/shiftStrata.ts';
import { PIECE } from '../ordnance/clock.ts';
import { projection, selectControl, Wrist } from '../wrist.ts';
import type { FoundThing } from '../../rules/operation.ts';
import { ice } from './draw.ts';
import { glow } from './watchInk.ts';
import { lootColor } from '../../platform/loot.ts';
import { FieldGuide } from './fieldGuide.ts';
import type { Run, Profile } from '../run.ts';

// The arms, the wrist and their sheets are art; these stand in for them.
const stubs: Record<string, string> = {
  '../arms/sheets.ts': 'export const ARMORY={glyphs:{}},iconAtlas={}',
  './elsewhere.ts': 'export const Arms={},Hostiles={},Raum={},Keel={},Crew={},Wreck={}',
  './wristArt.ts': 'export const drawWrist=()=>{},wristActor=()=>({})',
};
registerHooks({
  resolve: (specifier, context, next) =>
    stubs[specifier]
      ? { url: 'data:text/javascript,' + stubs[specifier], shortCircuit: true }
      : next(specifier, context),
});
const { Arms } = await import('./elsewhere.ts');
const { drawFieldUnit } = await import('./fieldUnit.ts');

/** What the arms are drawn with, the codex a little way up, and how far down they have gone. */
function raised(held: object) {
  const drawn: { with: unknown[]; down: number }[] = [];
  let down = 0;
  const set: Record<string | symbol, unknown> = { translate: (_x: number, y: number) => void (down = y) };
  const ctx = new Proxy(set, { get: (_, name) => set[name] ?? (() => ({ addColorStop() {} })) });
  Arms.draw = (...all) => void drawn.push({ with: all, down });
  const run = { t: 5, step: 'operation', p: { x: 0, z: 0, yaw: 0, bob: 0, hp: 50 }, ammo: {}, ...held };
  setFrame({ run, ctx, prefs: { steady: true }, profile: { look: {} }, screen: REF_SCREEN } as unknown as Frame);
  const wrist = { progress: 0.2, clock: 0, tap: -1, raised: true, pins: [], target: -1, zoom: false };
  drawFieldUnit({ ...wrist, tracked: () => -1 } as unknown as Parameters<typeof drawFieldUnit>[0]);
  return drawn;
}

test('what is in hand leaves the view as the codex rises, a utility as well as the gun', () => {
  const kit = { item: { kind: 'medkit', grade: 0, phase: 'use', ms: 200 }, held: true, stock: 1 };
  const drawn = [
    { gun: 'Crimson', utility: kit, dead: 0 },
    { gun: null, utility: kit, dead: 0 },
    { gun: 'Crimson', utility: undefined, dead: 0 },
    { gun: 'Crimson', utility: kit, dead: 1 },
    { gun: null, utility: { ...kit, held: false }, dead: 0 },
  ].flatMap(raised);
  // The pilot and the buffs are the HUD's, which the codex takes the place of.
  assert.deepEqual(
    drawn.map(({ with: [, , , pilot, buffs, utility] }) => [pilot, buffs, utility]),
    [kit, kit, undefined, undefined].map((utility) => [undefined, undefined, utility]),
  );
});

test('a blade goes as far down as its picture is high, which is further than a gun', () => {
  const [gun, blade] = [{}, { blade: { drawn: true, ready: true, action: 'idle', p: 0 } }].map(
    (more) => raised({ gun: 'Crimson', ...more })[0]!.down,
  );
  assert.ok(gun! > 0 && blade! / gun! > 432 / 255, `the blade ${blade} px, the gun ${gun} px`);
});

function expeditionMap(seed = 2) {
  const shift = planExpedition(seed, 1);
  const words = new Map<string, [number, number]>();
  let contacts = 0,
    deposits = 0;
  const strokes: { points: number[][]; color: unknown }[] = [];
  let points: number[][] = [];
  const point = (x: number, y: number) => points.push([x, y]);
  const set: Record<string | symbol, unknown> = {
    fillText: (word: string, x: number, y: number) => words.set(word, [x, y]),
    measureText: (word: string) => ({ width: word.length * 6 }),
    beginPath: () => (points = []),
    moveTo: point,
    lineTo: point,
    stroke: () => strokes.push({ points, color: set.strokeStyle }),
    fill: () => {
      if (set.fillStyle === lootColor({ kind: 'alloy', tier: 0 }) && points.length === 6) deposits++;
      if (set.fillStyle === '#ff796a') contacts++;
    },
  };
  const ctx = new Proxy(set, { get: (_, name) => set[name] ?? (() => ({ addColorStop() {} })) });
  const wrist = new Wrist();
  const run = {
    t: 45,
    step: 'operation',
    p: { x: 0, z: 0, yaw: 0, bob: 0, hp: 80 },
    craters: [],
    cover: [],
    host: [] as { x: number; z: number; hp: number; t: number }[],
    squad: { mates: [] as { p: { x: number; z: number }; fall: object | null }[], fall: null },
    worlds: [],
    expedition: {
      t: 45,
      powered: true,
      recovered: true,
      opened: false,
      shortcut: true,
      charge: null,
      finds: [] as FoundThing[],
      warning: { x: 10, z: 0, clock: 1.3, guard: null as null | 'self' | 'mate' },
      exit: { ...shift.exit, phase: 'closing', clock: 8.2, span: 10, radius: 8 },
      outcome: null,
    },
  };
  const field = { shift, solids: [], height: (_x: number, z: number) => deck + elevation(shift, z) };
  const state = run as unknown as Parameters<Wrist['input']>[1];
  wrist.input('m', state);
  wrist.advance(0.1, state, true, true);
  function draw(touchMode = false, padMode = false, zoom = false) {
    words.clear();
    deposits = contacts = strokes.length = 0;
    wrist.zoom = zoom;
    const screen = REF_SCREEN;
    const frame = { run, ctx, field, prefs: { steady: true }, profile: { look: {} }, screen, touchMode, padMode };
    setFrame(frame as unknown as Frame);
    drawFieldUnit(wrist);
    return { words, strokes, contacts, deposits };
  }
  return { run, shift, draw, wrist, state };
}

test('the open wrist keeps the site name, breach clock and extraction clock visible together', () => {
  const { run, shift, draw } = expeditionMap();
  const { words } = draw();
  for (const word of ['Nine Bell Mine', 'BASALT FLUES', 'BREACH', '2 S', 'Leaves in 9 S', 'UPHILL'])
    assert.ok(words.has(word), word);
  assert.ok(words.has('FLOOR 3'));
  run.p.z = shift.relay.z;
  run.expedition.warning.guard = 'mate';
  run.squad.mates.push({ p: shift.exit, fall: {} });
  draw();
  assert.ok(words.has('FLOOR 1'));
  assert.ok(!words.has('FLOOR 3'));
  assert.ok(words.has('F3 · Called'), 'The way out still shows the destination floor');
  assert.ok(words.has('F3'), 'A fallen soldier on a different floor stays marked');
  assert.ok(words.has('Cover your squadmate'));
});

test('the floor and zoom have separate space and agree with touch, keyboard and gamepad controls', () => {
  const { draw } = expeditionMap();
  for (const [touch, pad, key] of [
    [true, false, null],
    [false, true, 'A'],
    [false, false, 'E'],
  ] as const) {
    for (const zoom of [false, true]) {
      const { words } = draw(touch, pad, zoom);
      assert.equal(selectControl(...words.get('FLOOR 3')!), null);
      assert.equal(selectControl(...words.get(zoom ? 'ZOOM OUT' : 'ZOOM IN')!), 'zoom');
      if (key) assert.equal(selectControl(...words.get(key)!), 'zoom');
      else assert.ok(!words.has('A') && !words.has('E'));
      assert.equal(words.has('3 / 3'), zoom);
    }
  }
});

test('a touch pin and a directional key track the same optional route locally and both retire on call', () => {
  const { draw, wrist, state, run } = expeditionMap();
  run.expedition.exit.phase = 'ready';
  const second = new Wrist();
  assert.ok(second.input('m', state));
  draw(true);
  const pin = wrist.pins.find((p) => p.key === 'focusB')!;
  const key = selectControl(pin.x, pin.y, wrist.pins)!;
  assert.equal(key, 'focusB');
  assert.ok(wrist.input(key, state));
  assert.equal(wrist.tracked(state), 1);
  assert.equal(second.tracked(state), -1);
  assert.ok(second.input('down', state));
  assert.equal(second.tracked(state), 1);
  assert.ok(second.input('up', state));
  assert.equal(second.tracked(state), -1);
  run.expedition.exit.phase = 'arriving';
  assert.ok(draw(true).words.has('Transmat'));
  assert.equal(wrist.pins.length, 0);
  assert.equal(wrist.input(key, state), false);
  assert.equal(second.input('down', state), false);
});

test('an expedition scans nearby threats without dropping contacts across a ramp midpoint', () => {
  const { run, shift, draw } = expeditionMap();
  const legend = draw().contacts;
  const enemy = { hp: 10, t: 1, x: 0, z: 0 };
  run.host.push({ ...enemy, x: 60 }, { ...enemy, z: shift.rises[1]! });
  assert.equal(draw().contacts, legend, 'out of scan range or one full floor below');
  run.host.push({ ...enemy, x: 59 });
  assert.equal(draw().contacts, legend + 1);
  const mid = (shift.rises[0]! + shift.rises[1]!) / 2;
  run.p.z = mid + 1;
  run.host.splice(0, run.host.length, { ...enemy, z: mid - 1 });
  assert.notEqual(tier(shift, mid - 1), tier(shift, mid + 1));
  assert.equal(draw().contacts, legend + 1);
});

test('the Codex and field lesson agree on intact ore, scan range and the current expedition floor', () => {
  const { run, shift, draw } = expeditionMap();
  const ore = { x: 10, z: run.p.z, kind: 'alloy', taken: null, count: 2, ore: 'intact' } as const;
  const marks = run.expedition.finds;
  const hint = () =>
    new FieldGuide().hint(
      {
        ...run,
        expedition: { ...run.expedition, warning: null, exit: { phase: 'locked' } },
        gun: 'Dorset',
        action: 'idle',
      } as unknown as Run,
      { alias: 'Mercer' } as Profile,
      'keys',
      false,
      1,
      false,
    );
  for (const [touch, pad] of [
    [false, false],
    [false, true],
    [true, false],
  ] as const) {
    for (const zoom of [true, false]) {
      marks.length = 0;
      marks.push(
        { ...ore, x: 60 },
        { ...ore, x: 0, z: shift.rises[1]! },
        { ...ore, x: 12, taken: 0 },
        { ...ore, x: 5, ore: 'broken' },
        { kind: 'alloy', container: 'locker', x: 7, z: 0, taken: null, count: 2 },
      );
      const { words, deposits } = draw(touch, pad, zoom);
      assert.equal(deposits, 1, 'legend only');
      assert.equal(hint(), undefined);
      let end = projection.mapX;
      for (const label of ['YOU', 'ROUTE', 'UPHILL', 'ALLOY', 'CACHE', 'TRANSMAT', 'HOSTILE']) {
        const [start] = words.get(label)!;
        assert.ok(start - 14 >= end, label);
        end = start + label.length * 6;
      }
      assert.ok(end < projection.mapX + projection.mapWidth);
      marks.push(ore);
      assert.equal(draw(touch, pad, zoom).deposits, 2);
      assert.match(hint()!, /Mine Alloy/);
    }
  }
});

test('every ramp points uphill and a loose find without height points to the correct floor', () => {
  for (const seed of [1, 2, 3]) {
    const { run, shift, draw } = expeditionMap(seed);
    const rises = shift.halls.filter((h) => tier(shift, shift.rooms[h.a]!.z) !== tier(shift, shift.rooms[h.b]!.z));
    run.expedition.finds.push({ x: 0, z: shift.rises[1]!, taken: null, kind: 'alloy', count: 2 });
    const { strokes } = draw();
    const chevrons = strokes.filter((s) => s.color === ice && s.points.length === 6);
    assert.equal(chevrons.length, rises.length + 1, 'one pair per ramp and one in the legend');
    const direction = shift.descending ? 1 : -1;
    for (const { points } of chevrons) assert.equal(Math.sign(points[1]![1]! - points[0]![1]!), direction);
    const loot = strokes.find((s) => s.color === glow && s.points.length === 3)!;
    assert.equal(Math.sign(loot.points[1]![1]! - loot.points[0]![1]!), direction);
  }
});

/** The words the open wrist writes in a fight for posts, each with its place, its size and how wide it comes out. */
function fightMap(theater: object, p: object = {}, touchMode = false, encounter: object = {}) {
  const words: { word: string; x: number; y: number; size: number; end: number }[] = [];
  const set: Record<string | symbol, unknown> = {
    font: '',
    measureText: (word: string) => ({ width: word.length * 0.46 * parseFloat(String(set['font'])) }),
    fillText: (word: string, x: number, y: number) => {
      const size = parseFloat(String(set['font']));
      words.push({ word, x, y, size, end: x + word.length * 0.46 * size });
    },
  };
  const ctx = new Proxy(set, { get: (_, name) => set[name] ?? (() => ({ addColorStop() {} })) });
  const post = { name: 'Mine', radius: 12, holder: 'theirs', near: [0, 0], changed: null, hold: -1 };
  const army = { strength: 100, full: 110, sweep: 0 };
  const conquest = {
    ...{ t: 62, level: 1, ours: 'Crimson', theirs: 'Dorset', attacks: true, armies: [army, army], friends: [] },
    ...{ medics: [], finds: [], won: null, hunted: false, use: null, outcome: null },
    exit: { x: 0, z: 90, radius: 4, phase: 'locked', clock: 0, span: 0 },
    armour: { pool: null, crews: [], falls: [], shells: [] },
    posts: [-200, -100, 0, 100, 200].map((x) => ({ ...post, x, z: 0 })),
    theater: {
      ...{
        variant: 1,
        sector: 1,
        held: 0,
        beachhead: false,
        phase: 2,
        serial: 1,
        started: 60,
        blocked: 0,
        damaged: 0,
        scars: 0,
        roles: [2, 2, 2, 2, 2],
      },
      ...theater,
    },
  };
  const run = {
    ...{ t: 62, step: 'operation', craters: [], cover: [], host: [], worlds: [], works: [], vehicles: [] },
    ...{ p: { x: 0, y: 1.7, z: 0, yaw: 0, bob: 0, hp: 80, ...p }, squad: { mates: [], fall: null }, conquest },
    ...encounter,
  };
  const state = run as unknown as Parameters<Wrist['input']>[1];
  const wrist = new Wrist();
  wrist.input('m', state);
  wrist.advance(0.1, state, true, true);
  const field = { solids: [], height: () => 0, stands: () => true };
  const frame = { run, ctx, field, prefs: { steady: true }, profile: { look: {} }, screen: REF_SCREEN };
  setFrame({ ...frame, touchMode, padMode: false } as unknown as Frame);
  drawFieldUnit(wrist);
  return words;
}

test('the raised wrist says to get clear of a Fleetfall on the player, and only of one on them', () => {
  const says = (theater: object, p: object = {}) => fightMap(theater, p).some(({ word }) => word === 'GET CLEAR');
  const falling = { event: 2, target: 2, x: 0, z: 0 };
  assert.equal(says(falling), true);
  assert.equal(says(falling, { x: 90 }), false);
  assert.equal(says({ ...falling, event: 0 }), false);
});

test('the mounted map warns when enemy artillery catches the end of a turning Panther', () => {
  const shot = { slot: PIECE.artillery, army: 'theirs', age: 1, x: 0, y: 1, z: 0, yaw: 0, seed: 3 };
  const car = { id: 4, frame: 'panther', x: 14, y: 0, z: 0, hp: 80, full: 100, wrecked: null };
  const warn = (yaw: number, aboard = true, army = shot.army) => {
    const vehicles = [{ ...car, yaw }];
    const ride = aboard ? { id: car.id } : undefined;
    const words = fightMap({}, { x: car.x }, false, { vehicles, ride, works: [{ ...shot, army }] });
    assert.equal(
      words.some(({ word }) => word === 'HULL 80%'),
      aboard,
    );
    return words.some(({ word }) => word === 'GET CLEAR');
  };
  assert.ok(warn(Math.PI / 2));
  assert.ok(!warn(0));
  assert.ok(!warn(Math.PI / 2, false));
  assert.ok(!warn(Math.PI / 2, true, 'ours'));
});

test('the map reserves 100% for a fully repaired vehicle', () => {
  const ride = { id: 4 };
  const car = { ...ride, frame: 'panther', x: 0, y: 0, z: 0, yaw: 0, full: 100, wrecked: null };
  for (const [hp, side, expected] of [
    [100, 0, 100],
    [99.99, 0, 99],
    [100, 0.01, 99],
    [98, 0.8, 80],
  ] as const) {
    const vehicles = [{ ...car, hp, roam: { sides: [side, 0, 0, 0] } }];
    const words = fightMap({}, {}, false, { vehicles, ride });
    assert.ok(words.some(({ word }) => word === `HULL ${expected}%`));
  }
});

test('the longest name of a post keeps clear of the key beside it on the wrist', () => {
  for (const [damaged, state] of [
    [0, 'Motor pool fortified'],
    [0b11111, 'Motor pool offline'],
  ] as const) {
    const words = fightMap({ event: 0, target: 0, x: 0, z: 0, damaged, scars: 0b11111 << 5 });
    const posts = words.filter(({ word }) => word.endsWith(state));
    assert.equal(posts.length, 2, words.map(({ word }) => word).join());
    const limit = projection.right - 16 - 18 - 8;
    for (const { word, end, size } of posts) assert.ok(end <= limit && size > 11, `${word} at ${size} ends at ${end}`);
  }
});
