// Use a complete deployment to catch a working section planner disconnected from the field or the room state.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { postLine } from '../mission/scene/conquestHud.ts';
import { letters } from '../platform/postMark.ts';
import { conquest, flight, OPTIONS } from './deploymentForTests.ts';

// Late reserves can spend their first minute trading fire from the drop. Give all crews
// the same three-minute window and require a full 75 m of displacement from the beacon.
const WINDOW = 60 * 180;
const CLEAR = 75;
const FRAMES = ['panther', 'mastiff', 'meerkat'];

const crimson = { version: 3, alias: 'Mercer', save: 'pad', starter: 'Crimson', pledge: 'Crimson' } as const;
const reef = '?operation=conquest&at=calyx/battle-reef&level=4';
const battleRules = () =>
  new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));

test('an earlier room still sends the Crimson advance with just the allied section and post', async () => {
  // Recreate the pre-theater wire format on the same ground. The expanded army can already have
  // several sections on C, in which case Crimson correctly declines to send a second one.
  const { missionFrom } = await import('../rules/mission.ts');
  const { alone, askedMission, groundOf, supplied } = await import('./deployment.ts');
  const module = battleRules();
  // A contact or landing takes priority over an order. Follow the first minute on
  // two fronts so the real radio can clear without removing any higher-priority calls.
  for (const site of ['?operation=conquest&at=tern/cold-harbor&level=0', reef]) {
    const rules = missionFrom(module);
    const place = askedMission(site)!;
    const kit = supplied(crimson, site);
    const ground = groundOf(place, kit);
    const end = ground.orders.length - 12;
    assert.equal(new DataView(ground.orders.buffer, ground.orders.byteOffset).getInt32(end, true), 0x435101);
    alone(rules, place, kit).land({ ...ground, orders: ground.orders.slice(0, end) }, OPTIONS);
    const run = rules.state()!;
    assert.equal(run.conquest!.theater, undefined);
    assert.equal(run.conquest!.ours, 'Crimson');
    assert.equal(run.conquest!.directive, undefined);
    for (let tick = 0; tick < 60 * 60; tick++) {
      rules.tick();
      rules.events();
      if (tick % 15 !== 0) continue;
      const state = rules.state()!;
      const { directive, posts } = state.conquest!;
      if (!directive) continue;
      assert.deepEqual(Object.keys(directive).sort(), ['post', 'section']);
      assert.ok(Number.isInteger(directive.section) && directive.section >= 0);
      assert.ok(posts[directive.post]);
      const label = postLine({ ...state, conquest: state.conquest! })?.label;
      if (label === `Section ${directive.section + 1} joins the push on ${letters[directive.post]}`) return;
    }
  }
  assert.fail('no allied push reached the tally');
});

test('Three-Way War reports an actual allied contact at Battle Reef on the player tally', () => {
  const { mission, rules } = flight(battleRules(), reef + '&battle=three-way', crimson);
  const { run } = mission.land(OPTIONS);
  assert.equal(run.conquest!.theater?.variant, 6);
  assert.equal(run.conquest!.ours, 'Crimson');
  for (let tick = 0; tick < 60 * 20; tick++) {
    rules.tick();
    rules.events();
    if (tick % 15 !== 0) continue;
    const state = rules.state()!;
    const conquest = state.conquest!;
    if (conquest.directive) assert.deepEqual(Object.keys(conquest.directive).sort(), ['post', 'section']);
    const label = postLine({ ...state, conquest })?.label;
    if (!label?.includes(' in contact')) continue;
    const match = conquest.maneuvers?.some(({ section, task, x, z }) => {
      const range = Math.hypot(state.p.x - x, state.p.z - z);
      return task === 'support' && range < 120 && label === `Section ${section + 1} in contact   ${Math.ceil(range)} m`;
    });
    assert.ok(match, 'the reported section and range must come from this snapshot');
    return;
  }
  assert.fail('no nearby support section reached the tally');
});

test('Battle Reef has simultaneous fights beyond the posts', () => {
  const module = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
  const { mission, rules } = flight(module, '?operation=conquest&at=calyx/battle-reef&level=4');
  const { run } = mission.land(OPTIONS);
  const posts = run.conquest!.posts;
  const clear = (x: number, z: number) => posts.every((post) => Math.hypot(x - post.x, z - post.z) > 30);
  const last = new Map<number, number>();
  const places = new Map<string, Set<number>>();
  let first = false,
    supported = false,
    changed = false;
  for (let tick = 0; tick < WINDOW; tick++) {
    rules.tick();
    rules.events();
    if (tick % 12 !== 0) continue;
    const state = rules.state()!;
    const fight = state.conquest!;
    if (tick === 0) {
      const wings = fight.maneuvers!.filter((order) => order.task === 'flank');
      first = wings.length === 2 && wings.every((order) => Math.hypot(order.x - order.toX, order.z - order.toZ) < 75);
    }
    supported ||= !!fight.maneuvers?.some((order) => order.task === 'support');
    changed ||= fight.posts.some((post, i) => post.holder !== posts[i]!.holder);
    for (const [side, units] of [fight.friends, state.host].entries()) {
      for (const soldier of units) {
        const rifle = soldier.rifle;
        if (!rifle?.launch || rifle.fired === null || last.get(soldier.id) === rifle.fired) continue;
        last.set(soldier.id, rifle.fired);
        const [x, , z] = rifle.launch,
          [endX, , endZ] = rifle.tracer;
        if (!clear(x, z) || !clear(endX, endZ)) continue;
        // Both armies fired in this 40 m square during the same ten seconds.
        const key = [Math.floor(tick / 600), Math.round((x + endX) / 80), Math.round((z + endZ) / 80)].join('/');
        const sides = places.get(key) ?? new Set<number>();
        sides.add(side);
        places.set(key, sides);
      }
    }
    for (const crew of fight.armour.crews) if (crew.side === 'theirs') assert.equal(crew.support, undefined);
  }
  assert.ok(first && supported && changed, 'both wings deployed, a contact was reported and a post changed hands');
  const exchanges = new Map<number, [number, number][]>();
  let simultaneous = false;
  for (const [key, sides] of places) {
    if (sides.size < 2) continue;
    const [time, x, z] = key.split('/').map(Number) as [number, number, number];
    const active = exchanges.get(time) ?? [];
    simultaneous ||= active.some(([east, south]) => Math.hypot(x - east, z - south) >= 2);
    active.push([x, z]);
    exchanges.set(time, active);
  }
  assert.ok(simultaneous, 'two off-post firefights at least two cells apart in the same ten seconds');
});

// A full wheel odometer can hide a crew turning in the same pocket for the whole match.
// Follow the first hull of each class, even if the motor pool sends a replacement. One battle proves little, as a hull
// may be lost where it landed, or hold there until it is out of ammo: a crew with no way off leaves in none of them.
// It ends once each has left `enough` times.
function departures(site: string, sides: readonly string[], enough: number, battles: number) {
  const module = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url))),
    types = sides.flatMap((side) => FRAMES.map((frame) => `${side} ${frame}`)),
    left = new Map(types.map((type) => [type, [] as string[]]));
  for (let battle = 0; battle < battles && [...left.values()].some((told) => often(told) < enough); battle++) {
    const { mission, rules } = conquest(module, `?operation=conquest&at=${site}`, battle);
    mission.land(OPTIONS);
    const first = new Map<string, { id: number; x: number; z: number; distance: number; fired: boolean }>();
    for (let tick = 0; tick < WINDOW; tick++) {
      rules.tick();
      rules.events();
      if (tick % 12 !== 0) continue;
      const state = rules.state()!;
      for (const crew of state.conquest!.armour.crews) {
        if (!sides.includes(crew.side)) continue;
        const car = state.vehicles?.find((vehicle) => vehicle.id === crew.id);
        if (!car || car.wrecked !== null) continue;
        const type = `${crew.side} ${car.frame}`,
          hull = first.get(type) ?? { id: car.id, x: car.x, z: car.z, distance: 0, fired: false };
        if (hull.id !== car.id) continue;
        hull.distance = Math.max(hull.distance, Math.hypot(car.x - hull.x, car.z - hull.z));
        hull.fired ||= car.turret.fired !== null;
        first.set(type, hull);
      }
      if (first.size === types.length && [...first.values()].every((hull) => hull.fired && hull.distance > CLEAR))
        break;
    }
    for (const [type, told] of left) {
      const hull = first.get(type);
      told.push(`${hull && hull.fired && hull.distance > CLEAR ? 'left' : 'held'} ${hull?.distance.toFixed(1)} m`);
    }
  }
  return left;
}
const often = (told: readonly string[]) => told.filter((battle) => battle.startsWith('left')).length;

test('Dry Lightning reserves get down off the ridge and fight on Hard', () => {
  for (const [type, told] of departures('kestrel/dry-lightning&level=2', ['theirs'], 2, 3))
    assert.ok(often(told) >= 2, `${type}: ${told.join(', ')}`);
});

test('every vehicle of both armies finds a way off its landing site at Battle Reef', () => {
  for (const [type, told] of departures('calyx/battle-reef&level=4', ['ours', 'theirs'], 1, 8))
    assert.ok(often(told) >= 1, `${type}: ${told.join(', ')}`);
});
