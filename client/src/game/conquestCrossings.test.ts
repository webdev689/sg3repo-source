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

test('a Crimson advance reaches the tally through the mission snapshot with just the allied section and post', () => {
  const module = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
  const { mission, rules } = flight(module, '?operation=conquest&at=calyx/battle-reef&level=4', {
    version: 3,
    alias: 'Mercer',
    save: 'pad',
    starter: 'Crimson',
    pledge: 'Crimson',
  });
  const { run } = mission.land(OPTIONS);
  assert.equal(run.conquest!.ours, 'Crimson');
  assert.equal(run.conquest!.directive, undefined);
  for (let tick = 0; tick < 60 * 20; tick++) {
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
  assert.fail('no allied push reached the tally');
});

test('Battle Reef has simultaneous fights beyond the posts and mobile armour on both sides', () => {
  const module = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
  const { mission, rules } = flight(module, '?operation=conquest&at=calyx/battle-reef&level=4');
  const { run } = mission.land(OPTIONS);
  const posts = run.conquest!.posts;
  const clear = (x: number, z: number) => posts.every((post) => Math.hypot(x - post.x, z - post.z) > 30);
  const last = new Map<number, number>();
  const places = new Map<string, Set<number>>();
  const frames = new Map<number, { type: string; x: number; z: number; distance: number }>();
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
    for (const crew of fight.armour.crews) {
      const car = state.vehicles?.find((vehicle) => vehicle.id === crew.id);
      if (!car || car.wrecked !== null) continue;
      if (crew.side === 'theirs') assert.equal(crew.support, undefined);
      const hull = frames.get(car.id) ?? { type: crew.side + ' ' + car.frame, x: car.x, z: car.z, distance: 0 };
      hull.distance = Math.max(hull.distance, Math.hypot(car.x - hull.x, car.z - hull.z));
      frames.set(car.id, hull);
    }
    if (
      frames.size >= 6 &&
      first &&
      supported &&
      changed &&
      new Set([...frames.values()].filter((hull) => hull.distance > CLEAR).map((hull) => hull.type)).size === 6
    )
      break;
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
  for (const side of ['ours', 'theirs'])
    for (const frame of FRAMES) {
      const key = side + ' ' + frame;
      assert.ok(
        [...frames.values()].some((hull) => hull.type === key && hull.distance > CLEAR),
        key + ' left its landing site',
      );
    }
});

// A full wheel odometer can hide a crew turning in the same pocket for the whole match.
// Follow the first hull of each class, even if the motor pool sends a replacement. One battle proves little, as a hull
// may be lost where it landed: a crew with no way off the plateau fails to leave it in every one.
test('Stone Choir reserves get off the plateau and fight on Hard', () => {
  const module = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url))),
    left = new Map(FRAMES.map((frame) => [frame, [] as string[]]));
  for (let battle = 0; battle < 3; battle++) {
    const { mission, rules } = conquest(module, '?operation=conquest&at=cairn/stone-choir&level=2', battle);
    mission.land(OPTIONS);
    const first = new Map<string, { id: number; x: number; z: number; distance: number; fired: boolean }>();
    for (let tick = 0; tick < WINDOW; tick++) {
      rules.tick();
      rules.events();
      if (tick % 12 !== 0) continue;
      const state = rules.state()!;
      for (const crew of state.conquest!.armour.crews) {
        if (crew.side !== 'theirs') continue;
        const car = state.vehicles?.find((vehicle) => vehicle.id === crew.id);
        if (!car || car.wrecked !== null) continue;
        const hull = first.get(car.frame) ?? { id: car.id, x: car.x, z: car.z, distance: 0, fired: false };
        if (hull.id !== car.id) continue;
        hull.distance = Math.max(hull.distance, Math.hypot(car.x - hull.x, car.z - hull.z));
        hull.fired ||= car.turret.fired !== null;
        first.set(car.frame, hull);
      }
      if (first.size === 3 && [...first.values()].every((hull) => hull.fired && hull.distance > CLEAR)) break;
    }
    for (const [frame, battles] of left) {
      const hull = first.get(frame);
      battles.push(`${hull && hull.fired && hull.distance > CLEAR ? 'left' : 'held'} ${hull?.distance.toFixed(1)} m`);
    }
  }
  for (const [frame, battles] of left)
    assert.ok(battles.filter((battle) => battle.startsWith('left')).length >= 2, `${frame}: ${battles.join(', ')}`);
});
