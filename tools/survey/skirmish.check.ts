// Integration tests run against the operations build of the mission, like movement.check.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clearRoute, hullClearance } from './skirmishContact.ts';
import { circuit, shellOwner, skirmish } from './skirmish.ts';
import { patrol } from './skirmishPatrol.ts';
import { guns } from '../../client/src/mission/arms/guns.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { generateRegion } from '../../client/src/mission/operations/surveyRegion.ts';
import { fieldStop } from './fieldStops.ts';
import { roadAxes } from './substation.ts';

const wasm = new WebAssembly.Module(
  readFileSync(
    process.env['STARGRIM_SURVEY_WASM'] ??
      new URL('../../target/operations/wasm32-unknown-unknown/release/mission_wasm.wasm', import.meta.url),
  ),
);
const map = generateRegion(provinces[7], 7321, 'Timberline', 1024);
const grade = roadAxes(fieldStop(map, 'junction'), map.height).ground;
const start = () => skirmish(111, grade, wasm);
const idle = { x: 0, y: grade(0, 0) + 1.61, z: 0, yaw: 0, pitch: -0.01, fire: false };

test('Juniper player trigger, hand pose and mission magazine share the same Sentry cadence', () => {
  const arena = start();
  const p = { ...idle, fire: true };
  arena.step(1 / 60, p);
  assert.equal(arena.fired, 1);
  assert.equal(arena.ammo, guns.Dorset!.mag - 1);
  for (let i = 0; i < Math.floor(guns.Dorset!.interval * 60); i++) arena.step(1 / 60, p);
  assert.equal(arena.fired, 1);
  arena.step(1 / 60, p);
  assert.equal(arena.fired, 2);
});

test('catch-up expires old traces and preserves the age of the latest shot at every update', () => {
  function burst(dt: number, steps: number) {
    const sim = start();
    const samples = [];
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < steps; j++) sim.step(dt, { ...idle, fire: true });
      const ages = sim.shots.filter((s) => s.owner === 0).map((s) => s.age);
      samples.push({ rounds: sim.fired, ammo: sim.ammo, ages });
    }
    return samples;
  }
  const reference = burst(1 / 60, 12);
  assert.equal(reference[0]!.rounds, 1);
  assert.deepEqual(reference[0]!.ages, []);
  assert.deepEqual(burst(0.2, 1), reference);
});

test('simultaneous tank rounds follow their own muzzle, regardless of roster order', () => {
  function hull(id: number, x: number, fired: number, heavy: boolean) {
    const row = new Array<number>(21).fill(0);
    row[0] = id;
    row[9] = fired;
    row[11] = x;
    row[20] = Number(heavy);
    return row;
  }
  const rows = [hull(1, -5, 2, true), hull(2, 5.1, 2, true), hull(3, 5, 2, false), hull(4, 5, 1, true)];
  for (const order of [rows, [...rows].reverse()]) {
    assert.equal(shellOwner(order, { from: [5, 0, 0], born: 2 }), 2);
    assert.equal(shellOwner(order, { from: [-5, 0, 0], born: 2 }), 1);
    assert.equal(shellOwner(order, { from: [0, 0, 0], born: 0 }), undefined);
  }
});

test('Breaker requires contact. An offset shot misses, a shell hit cuts power once and reset restores it', () => {
  const sim = start();
  const z = circuit.z - 3;
  const aim = {
    ...idle,
    x: circuit.x,
    z,
    y: grade(circuit.x, z) + 1.61,
    pitch: Math.atan2(grade(circuit.x, circuit.z) + 1.2 - grade(circuit.x, z) - 1.61, 3),
    fire: true,
  };
  sim.step(1 / 60, { ...aim, yaw: -0.55 });
  assert.equal(sim.power, true);
  sim.step(0.2, idle);
  sim.step(0.2, idle);
  sim.step(1 / 60, aim);
  assert.equal(sim.power, false);
  sim.step(0.2, aim);
  sim.step(0.2, aim);
  assert.equal(sim.impacts.filter((mark) => mark.kind === 'cut').length, 1);
  assert.equal(start().power, true);
});

test('Three-post deployment uses the same mission authority at 20, 30 and 60 Hz', () => {
  function run(hz: number) {
    const sim = start();
    for (let i = 0; i < hz * 2; i++) sim.step(1 / hz, idle);
    return sim.units.map((u) => [u.id, u.team, u.kind, u.x, u.z, u.hp, u.fired]);
  }
  const first = run(60);
  assert.ok(first.some((u) => u[2] === 'panther'));
  assert.ok(first.some((u) => u[2] === 'rifle'));
  assert.deepEqual(run(30), first);
  assert.deepEqual(run(20), first);
});

test('Shoulder movement clears a turned hull, its sides and its nose on either drive train', () => {
  for (const kind of ['panther', 'meerkat'] as const) {
    for (const yaw of [0, 0.37, Math.PI / 2, -2.3]) {
      const unit = { kind, x: 0, z: 8, yaw };
      for (const sign of [-1, 1]) {
        for (const pose of [
          { x: sign * Math.sin(yaw) * 2.42, z: 8 + sign * Math.cos(yaw) * 2.42 },
          { x: sign * Math.cos(yaw), z: 8 - sign * Math.sin(yaw) },
        ]) {
          const next = clearRoute(pose, [unit]);
          assert.ok(hullClearance(unit, next).gap > 0.35);
          assert.deepEqual(clearRoute(next, [unit]), next);
        }
      }
    }
  }
});

test('a narrow slot between two wrecks cannot trap the eye inside either hull', () => {
  const hulls = [-1.45, 1.45].map((x) => ({ x, z: 8, yaw: 0, kind: 'panther' as const }));
  for (const order of [hulls, [...hulls].reverse()]) {
    const outside = clearRoute({ x: 0, z: 10.32 }, order);
    assert.ok(outside.z > 10.8 && outside.z < 11);
    for (const car of hulls) assert.ok(hullClearance(car, outside).gap > 0.35);
    assert.deepEqual(clearRoute(outside, order), outside);
  }
});

test('A ninety second patrol receives both armies, actual armoured fire and persistent wrecks', () => {
  const arena = start(),
    shots = new Set<string>(),
    identities = new Set<number>();
  let worst = 0;
  let lastImpact = 0;
  let blasts = 0;
  let shortest = Infinity;
  let clearance = Infinity;
  let firstCut = -1;
  const verbose = process.env['JUNIPER_TRACE'] === '1';
  for (let n = 0; n < 5400; n++) {
    const pose = patrol(arena, 1 / 60);
    assert.ok(Math.abs(pose.x) < 5.6 && pose.z >= 0 && pose.z <= 32);
    arena.step(1 / 60, pose);
    for (const unit of arena.units) {
      if (unit.fired >= 0) shots.add(unit.kind + unit.team);
      identities.add(unit.id);
      if (unit.kind !== 'rifle') {
        shortest = Math.min(shortest, Math.hypot(unit.x - pose.x, unit.z - pose.z));
        clearance = Math.min(clearance, hullClearance(unit, pose).gap);
      }
    }
    for (const mark of arena.impacts) {
      if (mark.id <= lastImpact) continue;
      lastImpact = mark.id;
      if (mark.kind === 'blast') blasts++;
      if (mark.kind === 'cut') firstCut = arena.time;
      if (verbose && ['wreck', 'blast', 'cut'].includes(mark.kind))
        console.log('event', arena.time.toFixed(2), mark.kind, mark.x.toFixed(1), mark.z.toFixed(1));
    }
    if (verbose && n % 60 === 0) {
      const hulls = arena.units
        .filter((u) => u.kind !== 'rifle')
        .map((u) => [u.kind, u.team, ...[u.x, u.z, u.hp, u.fired].map(Math.round)]);
      console.log(
        'patrol',
        n / 60,
        Math.round(arena.hp),
        arena.fired,
        arena.hits,
        arena.kills,
        +arena.power,
        arena.units.length,
        Math.round(pose.yaw * 57),
        JSON.stringify(hulls),
      );
    }
    worst = Math.max(worst, arena.units.length);
    assert.ok(arena.impacts.length <= 110 && arena.shots.length < 100);
  }
  if (verbose)
    console.log(
      'report',
      JSON.stringify({
        worst,
        blasts,
        firstCut,
        shortest,
        clearance,
        shots: [...shots],
        count: identities.size,
        kills: arena.kills,
        hits: arena.hits,
        fire: arena.fired,
        dead: arena.dead,
        seconds: arena.time,
      }),
    );
  assert.ok(Math.abs(arena.time - 90) < 0.001);
  assert.ok(clearance > 0);
  assert.ok(arena.fired > 0);
  assert.equal(arena.power, false);
  assert.ok(shots.has('rifle0') && shots.has('rifle1'));
  assert.ok(shots.has('panther0') || shots.has('panther1'));
  assert.ok(shots.has('meerkat0') || shots.has('meerkat1'));
  assert.ok(arena.units.some((u) => u.kind !== 'rifle' && u.death >= 0));
  assert.ok(identities.size > worst);
  assert.ok(worst < 72);
});
