import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { cityGuide, clear, CourtGuide, courtStep, wardAt, goals } from './courtGuide.ts';
import { courtSeats, standFrom } from '../gpu/courtAnnex.ts';
import { lens } from '../gpu/raumPath.ts';
import { visibleCommanders } from './courtActors.ts';
import { CommanderLens, courtClearance } from './commanderLens.ts';
import { courtSeat, courtUse, residentInReach } from './courtUse.ts';
import { courtResident } from './courtResidents.ts';
import { CourtCrowd } from './courtCrowd.ts';
import { stopsOf } from './pilotCourt.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { onCourt } from '../../../shared/commanders.ts';
import { courtBoundary, expandCourt } from '../gpu/districts.ts';
import { courtObstructed, courtSight } from '../gpu/courtSight.ts';
import type { City, Person } from '../gpu/raumData.ts';
import { shopLane } from '../gpu/marketPlan.ts';
import { terminals } from '../gpu/courtMonument.ts';
import { destinations, memorialTarget, unionTarget } from './courtDirectory.ts';
import { unionmaster } from '../gpu/unionAvenue.ts';
import { envoyIndex } from '../platform/envoys.ts';

test('all four gateways point into the correct avenue and the walls remain neutral', () => {
  goals.forEach(({ x, z }, index) => assert.equal(wardAt(x, z), index));
  assert.equal(wardAt(23, 25), 4);
  assert.equal(wardAt(-15, 24.9), 2);
});
test('a walking guide goes around a wall, recalculates after a transfer and rotates with the viewer', () => {
  const guide = new CourtGuide((x, z) => courtBoundary(x, z) && !(Math.abs(x) < 4 && z > 10 && z < 13));
  const player = { x: 0, z: 20, yaw: 0 };
  const first = guide.follow(player, 4)!;
  assert.ok(first.distance > 12 && Math.abs(first.angle) > 0.1);
  assert.ok(Math.abs(guide.follow({ ...player, yaw: first.angle }, 4)!.angle) < 0.001);
  assert.ok(guide.follow({ x: 0, z: 8, yaw: 0 }, 4)!.arrived);
  assert.equal(guide.follow(player, 6), null);
  assert.equal(guide.follow(player, -1), null);
  const home = guide.follow({ x: 15.5, z: 35, yaw: Math.PI }, 3)!;
  assert.equal(home.distance, 29);
  assert.ok(Math.abs(home.angle) < 0.001);
  assert.ok(!guide.follow({ x: 15.5, z: 41, yaw: Math.PI }, 3)!.arrived);
  assert.ok(guide.follow({ x: 15.5, z: 64, yaw: Math.PI }, 3)!.arrived);
});
test('an isolated destination never directs someone through scenery', () => {
  const guide = new CourtGuide((x, z) => courtBoundary(x, z) && Math.abs(z - 11) > 1);
  assert.equal(guide.follow({ x: 0, z: 20, yaw: 0 }, 4), null);
});

test('the guide finds a shoulder-width aisle between map rows and respects a closed gap', () => {
  const route = (gap: number) => {
    const blocks = [-1, 1].map((sign) => ({
      x: -2,
      z: 10.25 + sign * (50 + gap / 2),
      w: 1,
      d: 100,
      s: 0,
      c: 1,
    }));
    const guide = cityGuide({ blocks, people: [] });
    const player = { x: -4, z: 11, yaw: 0 };
    for (let i = 0; i < 100; i++) {
      const way = guide.follow(player, 4);
      if (!way || way.arrived) return way;
      player.yaw += way.angle;
      courtStep(blocks, player, 0.08 * Math.sin(player.yaw), -0.08 * Math.cos(player.yaw));
      assert.ok(clear(blocks, player.x, player.z));
    }
    assert.fail('guide stopped inside the aisle');
  };
  assert.ok(route(0.74)?.arrived);
  assert.equal(route(0.66), null);
});

test('the lookout has its own ward and the walking guide reaches both ends of the span', () => {
  const guide = new CourtGuide(courtBoundary);
  const deck = goals[5]!;
  assert.equal(wardAt(0, -22), 4);
  assert.equal(wardAt(0, -36), 5);
  assert.equal(wardAt(8, deck.z), 5);
  assert.deepEqual(guide.follow({ x: 0, z: -22, yaw: 0 }, 5), { angle: 0, distance: 59, arrived: false });
  assert.ok(guide.follow({ ...deck, yaw: 0 }, 5)!.arrived);
  const back = guide.follow({ ...deck, yaw: Math.PI }, 4)!;
  assert.ok(Math.abs(back.angle) < 0.001);
  assert.equal(back.distance, 89);
});

test('stale seller poses cannot redirect the guide to a retired counter', () => {
  const seller = (id: string, track: Person['track']): Person => ({
    id,
    name: '',
    role: '',
    outfit: 0,
    lines: [],
    track,
  });
  const guide = cityGuide({
    blocks: [{ x: 4, z: 6, w: 2, d: 1, s: 0, c: 1 }],
    people: [
      seller('vendor-atelier', [[-9.5, 5, Math.PI / 2, 'idle', 0]]),
      seller('vendor-0', [[4, 3.5, 0, 'idle', 0]]),
      seller('vendor-2', [[-1, -8, 0, 'idle', 0]]),
      seller('vendor-1', []),
    ],
  });
  for (const destination of [9, 10, 11, 12]) {
    assert.equal(guide.goal(destination), undefined);
    assert.equal(guide.follow({ x: 0, z: 20, yaw: 0 }, destination), null);
  }
  assert.deepEqual(guide.goal(memorialTarget), { x: 0, z: 7 });
  goals.forEach((goal, i) => assert.deepEqual(guide.goal(i), goal));
});

test('a wall inside arrival range still needs a walk around it', () => {
  const guide = cityGuide({ people: [], blocks: [{ x: 0, z: 8.5, w: 3, d: 0.1, s: 0, c: 1 }] });
  const route = guide.follow({ x: 0, z: 9, yaw: 0 }, 4)!;
  assert.ok(!route.arrived && route.distance > 3 && Math.abs(route.angle) > 0.5);
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('walking Sol Court from Arrivals reaches every stop and faces all four envoys and the Unionmaster', () => {
    const file = gunzipSync(readFileSync(join(stage, 'homecoming', 'scene.bin')));
    const length = file.readUInt32LE();
    const city = JSON.parse(file.toString('utf8', 4, length + 4)) as City;
    const offset = 4 + Math.ceil(length / 4) * 4;
    const vertices = new Float32Array(file.buffer, file.byteOffset + offset, (file.byteLength - offset) / 4);
    const signs = new Set<string>();
    const mesh = expandCourt(city, vertices, (name) => {
      signs.add(name);
      return [0, 0, 1, 1];
    });
    assert.ok(signs.has('TRADE / RECRUITS') && signs.size <= 32, 'direction signs fit the city atlas');
    for (const name of ['UNION AVENUE', 'UNIONMASTER', 'AIRLOCK', 'GALACTIC MAP', 'FURNISH'])
      assert.ok(signs.has(name), 'city atlas includes ' + name);
    assert.ok(!city.parts.some((part) => part.id.includes('Atelier')));
    assert.ok(!city.people.some((person) => person.id.startsWith('vendor-')));
    assert.ok(city.parts.find((part) => part.id === 'Sol memorial / Meridian')!.max[1] > 8);
    for (const sign of [-1, 1])
      for (let dist = 12; dist <= 21; dist += 0.125)
        for (const z of [-0.35, 0, 0.35])
          assert.ok(clear(city.blocks, dist * sign, z), 'passage ' + [dist * sign, z].join(','));
    // All four former bays are open to walkers.
    for (let x = 12; x <= 20.5; x += 0.125) {
      assert.ok(clear(city.blocks, x, -shopLane));
      assert.ok(clear(city.blocks, x, shopLane));
      assert.ok(clear(city.blocks, -x, -shopLane));
      assert.ok(clear(city.blocks, -x, shopLane));
    }
    const sight = courtSight(city, [mesh]);
    for (const x of [-1.75, 0, 1.75]) {
      assert.equal(courtObstructed(sight, x, 22, x, 26.8), false, 'open Arrivals doors at eye level');
      for (let z = 22; z <= 26.6; z += 0.08)
        assert.ok(clear(city.blocks, x, z), 'no invisible wall across the doorway');
    }
    for (const x of [-4, 4]) assert.ok(!clear(city.blocks, x, 25.45), 'original side pier still solid');
    const guide = cityGuide(city);
    const crowd = new CourtCrowd({ ...city, people: city.people.map(courtResident) });
    const paths = guide.pathsFrom({ x: 0, z: 20 });
    // Every stop an AI commander's tasks can send them to, for each faction and a few hundred of them.
    const errands = onCourt
      .slice(0, -1)
      .flatMap((task) =>
        Array.from({ length: 400 }, (_unused, i) =>
          stopsOf({ task, seed: i * 5399, pledge: factions[i % 4]!, wing: 'Rook ' + i, id: 'p' + i }),
        ).flat(),
      );
    const patrol = [...new Map(errands.map((stop) => [`${stop.x.toFixed(1)} ${stop.z.toFixed(1)}`, stop])).values()];
    assert.ok(patrol.length > 60);
    for (const goal of patrol) {
      const trail = paths(goal);
      assert.ok(trail.length > 1, 'visitor has a route to ' + JSON.stringify(goal));
      assert.equal(trail.at(-1), goal);
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1]!;
        const b = trail[i]!;
        const steps = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) * 14);
        for (let j = 0; j < steps; j++) {
          const x = a.x + (b.x - a.x) * (j / steps);
          const z = a.z + (b.z - a.z) * (j / steps);
          assert.ok(clear(city.blocks, x, z), 'visitor clears ' + [x, z].join(','));
        }
      }
    }
    // They go from any one of them to any other.
    for (const [index, start] of patrol.entries()) {
      const onward = guide.pathsFrom(start);
      for (const end of patrol.slice(index % 7).filter((_stop, each) => each % 7 === 0))
        if (end !== start) assert.ok(onward(end, start).length > 1, JSON.stringify([start, end]));
    }
    assert.ok(clear(city.blocks, 3, 7.5), 'former board site is public floor');
    for (const { x, z, nx, nz, yaw } of terminals) {
      assert.ok(!clear(city.blocks, x, z));
      assert.ok(courtObstructed(sight, x + nx * 2, z + nz * 2, x - nx, z - nz));
      const peer = { x: x - nx, z: z - nz, id: 'far', account: 'far', name: 'Far', level: 1 };
      for (const gap of [0.67, 2.1]) {
        const player = { x: x + nx * gap, z: z + nz * gap, yaw, y: 1.65, pitch: 0 };
        assert.ok(clear(city.blocks, player.x, player.z));
        const shoulder = new CommanderLens().place(
          player,
          0,
          false,
          (from, to) => courtClearance(from, to, city.blocks, sight, false),
          0,
          true,
          true,
        );
        assert.ok(shoulder);
        for (const eye of [player, shoulder]) {
          const camera = lens([eye.x, eye.y, eye.z], eye.yaw, eye.pitch, 0, 1.095);
          assert.deepEqual(visibleCommanders([peer], 'self', camera.eye, camera, 16 / 9, sight), []);
          assert.equal(courtUse(player, [peer], sight, camera, 16 / 9)?.kind, 'terminal');
          assert.equal(guide.follow(player, memorialTarget, camera)?.turn, false);
        }
      }
    }
    assert.ok(!courtObstructed(sight, 0, 20, 0, 5), 'memorial in sight on arrival');
    for (let z = guide.goal(memorialTarget)!.z; z <= 20; z += 0.25) assert.ok(clear(city.blocks, 0, z));
    function walk(index: number, start = { x: 0, z: 20 }, stride = 0.08) {
      const goal = guide.goal(index)!;
      assert.ok(clear(city.blocks, goal.x, goal.z));
      const player = { ...start, yaw: 0 };
      for (let step = 0; ; step++) {
        const route = guide.follow(player, index);
        assert.ok(route && step < 1600, 'reachable stop ' + index);
        player.yaw += route.angle;
        if (route.arrived) break;
        const stepX = stride * Math.sin(player.yaw),
          stepZ = -stride * Math.cos(player.yaw);
        const nextX = player.x + stepX,
          nextZ = player.z + stepZ;
        assert.ok(clear(city.blocks, nextX, player.z), 'clear horizontal step to ' + index);
        assert.ok(clear(city.blocks, nextX, nextZ), 'clear vertical step to ' + index);
        courtStep(city.blocks, player, stepX, stepZ);
        assert.equal(player.x, nextX);
        assert.equal(player.z, nextZ);
      }
      if (index === memorialTarget) {
        const camera = lens([player.x, 1.65, player.z], player.yaw, 0, 0, 1.095);
        assert.equal(courtUse(player, [], sight, camera, 16 / 9)?.kind, 'terminal');
      }
      if (index >= 4 && index !== unionTarget) return;
      const speaker = city.people.find(({ id }) =>
        index === unionTarget ? id === unionmaster : envoyIndex(id) === index,
      )!;
      const live = crowd.sample(91.6, sight, player);
      assert.equal(residentInReach(player, live, sight)?.id, speaker.id);
      if (index === unionTarget) {
        assert.equal(residentInReach({ ...player, yaw: player.yaw + Math.PI }, live, sight), undefined);
        assert.ok(player.z > 60, 'inside the registry beyond the doorway');
      }
      const [x, z] = speaker.track[0]!;
      const range = Math.hypot(x - player.x, z - player.z);
      assert.ok(range < 3.9, speaker.id);
      assert.equal(courtObstructed(sight, player.x, player.z, x, z), false, speaker.id);
      assert.ok(Math.abs(Math.sin(player.yaw) - (x - player.x) / range) < 1e-6, speaker.id);
      assert.ok(Math.abs(Math.cos(player.yaw) - (player.z - z) / range) < 1e-6, speaker.id);
    }
    for (let index = 0; index < destinations.length; index++) walk(index);
    // The narrow south workshop aisle, lookout rail and north gate all
    // constrain diagonal turns that look clear from grid endpoints alone.
    walk(memorialTarget, { x: 0, z: -16 });
    walk(memorialTarget, { x: 8, z: 11.5 });
    walk(memorialTarget, { x: 3, z: 7.5 });
    walk(6, { x: -9.25, z: 54.5 }, 0.084);
    walk(7, goals[5], 0.067);
    walk(8, goals[0], 0.084);
    walk(8, { x: 14.42, z: -shopLane });
    // A shoulder-width gap beside the casting press falls between grid
    // rows. The angle out of the south workshop also needs a local turn.
    walk(4, { x: -8.43, z: -40.28 }, 0.084);
    walk(4, { x: -10.88, z: 53.74 }, 0.084);
    assert.equal(guide.goal(destinations.length), undefined);
    for (const seat of courtSeats) {
      const { x, z } = standFrom(seat);
      assert.ok(clear(city.blocks, seat.x, seat.z), 'seated at ' + [seat.x, seat.z].join(', '));
      assert.ok(clear(city.blocks, x, z), 'standing at ' + [x, z].join(', '));
      const use = courtSeat({ x, z, yaw: seat.yaw + Math.PI }, undefined, [], '', sight);
      assert.ok(use?.kind === 'seat' && use.seat === seat);
    }
    // Walk from the rear service approach to the memorial and between all four envoys.
    const door = guide.goal(memorialTarget)!;
    walk(memorialTarget, { x: -21.25, z: door.z });
    for (const other of [0, 1, 2, 3]) {
      walk(other, door);
      walk(memorialTarget, guide.goal(other));
    }
  });
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });

test('a rounded shoulder clears a cabinet tip and a head-on push cannot move the viewer', () => {
  const cabinet = [{ x: 0, z: 0, w: 2, d: 2, c: 1, s: 0 }];
  assert.equal(clear(cabinet, 1.25, 1.25), true);
  assert.equal(clear(cabinet, 1.23, 1.23), false);
  const player = { x: 0, z: 1.35 };
  for (let i = 0; i < 10; i++) courtStep(cabinet, player, 0, -0.08);
  assert.ok(Math.abs(player.z - 1.35) < 1e-9);
});

test('a forward stride glides along either diagonal facade without slipping over a lookout rail', () => {
  for (const sign of [-1, 1]) {
    const wall = [{ x: 0, z: 0, w: 10, d: 0.2, c: Math.SQRT1_2, s: sign * Math.SQRT1_2 }];
    const player = { x: 0, z: 0.63 };
    for (let i = 0; i < 24; i++) {
      courtStep(wall, player, 0, -0.08);
      assert.ok(clear(wall, player.x, player.z));
    }
    assert.ok(player.x * sign > 0.9 && player.z < -0.3);
    const pier = { x: sign * 2.5, z: -40 };
    courtStep([], pier, sign * 0.05, -0.04);
    assert.deepEqual(pier, { x: sign * 2.5, z: -40.04 });
  }
});

test('Following a swept straight run reuses it, while leaving the run triggers a new clearance check', () => {
  let checked = 0;
  const guide = new CourtGuide((x, z) => {
    checked++;
    return Math.abs(x) < 6 && Math.abs(z) < 40;
  });
  const commander = { x: 0, z: 24, yaw: 0 };
  const first = guide.follow(commander, 4)!;
  const initial = checked;
  for (let i = 0; i < 100; i++) {
    commander.z -= 0.08;
    const update = guide.follow(commander, 4)!;
    assert.ok(update.distance < first.distance);
    assert.equal(update.angle, 0);
  }
  assert.equal(checked, initial);
  commander.x = 2;
  assert.ok(guide.follow(commander, 4));
  assert.ok(checked > initial);
});
