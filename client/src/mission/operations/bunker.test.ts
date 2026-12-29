import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { After } from '../../../../shared/war/aftermath.ts';
import { missionFrom, type MissionState } from '../../rules/mission.ts';
import type { FieldG } from '../render/g.ts';
import { drawBunker } from './bunkerArt.ts';
import { ShiftLog } from './expeditionLog.ts';
import { digs } from './fieldDamage.ts';
import { provinces } from './provinces.ts';
import { generateRegion } from './regions.ts';
import { shelterAt } from './shelter.ts';
import { amber, enamel, ice } from './shiftKit.ts';
import { lift } from './shiftStrata.ts';
import { sortieGround } from './sortieGround.ts';
import { assign } from './sortieOrders.ts';
import { planSortie } from './sortiePlan.ts';
import { Ways } from './ways.ts';

const seed = 101;
const surface = generateRegion(provinces[seed % provinces.length]!, seed);
const old = surface.heights.slice();
const original = planSortie(surface, seed, 0);
const restored = { ...original, field: { ...original.field, after: After.power } };
const plan = assign(restored, seed, 5);
const b = plan.bunker!;

test('one survey opens a ramp, a covered route around the shield and a connected nest below the field', () => {
  assert.equal(plan.order, 5);
  assert.ok(b && b.powered);
  assert.deepEqual(surface.heights, old);
  assert.equal(surface.shelter, undefined);
  assert.equal(plan.region.shelter, b);
  assert.equal(sortieGround(plan, seed, b.entry).region.shelter, b);
  assert.equal(plan.jobs[1]?.task, 'nest');
  assert.equal(plan.jobs[1]?.x, b.x);
  assert.equal(plan.jobs[1]?.z, b.z);
  const { ground } = plan;
  for (let n = 0; n <= 16; n += 2) {
    const at = { x: b.x, z: b.entry.z - n };
    const id = ground.near(at);
    assert.equal(ground.room[id], 2);
    const y = b.floor + (lift * (16 - n)) / 16;
    assert.ok(Math.abs(ground.floors[id]! - y) < 0.001);
    assert.ok(Math.abs(plan.region.height(at.x, at.z) - y) < 0.001);
  }
  const shelter = shelterAt({ parts: plan.parts, stands: () => true })!;
  assert.ok(shelter(b.x, b.floor + 1.62, b.z));
  assert.ok(!shelter(b.x, b.floor + lift + 1.62, b.z));
  assert.ok(!shelter(b.x, b.floor + 1.62, b.z + 14));
  assert.ok(!digs(plan.region, b.x, b.z));
  assert.ok(!digs(plan.region, b.entry.x, b.entry.z));
  const home = ground.near(b);
  assert.equal(ground.refuses(home, Infinity), 'No room to land');
  assert.equal(ground.room[home], 2);
  assert.ok(new Ways(ground).between(b.entry, b).length > 1);
  for (const point of [plan.camps[b.camp]!.nests[0]!, plan.containers.at(-1)!, { x: b.sign.x, z: b.sign.z + 1.55 }]) {
    const id = ground.near(point);
    assert.equal(ground.room[id], 2);
    assert.ok(!ground.outdoors(id));
  }
});

test('a previous power restoration changes the lights and searchable stores on the same excavation', () => {
  const backup = assign(original, seed, 5);
  assert.deepEqual({ ...backup.bunker, powered: true }, b);
  assert.equal(plan.containers.length, backup.containers.length + 1);
  assert.equal(plan.containers.at(-1)?.cache, 'engineering');
  assert.deepEqual(plan.region.heights, backup.region.heights);
  assert.equal(original.region.shelter, undefined);
});

test('the drawing in the pump room enters the same archive only after a live, face-on inspection', () => {
  const log = new ShiftLog();
  const pack = { width: 6, height: 6, items: [] };
  const inspect = (height: number, yaw: number, t = 4, behind = false, searching = false) => {
    const run = {
      sortie: { cargo: { pad: 0, revision: 2, opened: 1, pack, ...(searching && { index: 0, source: pack }) } },
      hurt: 0,
      aim: 0,
      t,
      p: { x: b.sign.x, z: b.sign.z + 1.55, yaw, motion: { kind: 'ground', height } },
    } as unknown as MissionState;
    return log.pump(b, surface.province.name, run, behind);
  };
  assert.equal(inspect(b.floor + lift, 0), null);
  assert.equal(inspect(b.floor, Math.PI), null);
  assert.equal(inspect(b.floor, 0, 4, true), null);
  assert.equal(inspect(b.floor, 0, 4, false, true), null);
  assert.equal(log.drain(), null);
  const line = inspect(b.floor, 0);
  assert.ok(line);
  assert.equal(log.drain()?.text, line.text);
  assert.equal(inspect(b.floor, 0, 30), null);
  assert.equal(log.drain(), null);
});

test('the power state controls the actual expedition plates, fittings and local lights below the roof', () => {
  const gradient = () => ({ addColorStop() {} });
  globalThis.OffscreenCanvas = class {
    readonly getContext = () => ({
      fillRect() {},
      drawImage() {},
      createLinearGradient: gradient,
      createRadialGradient: gradient,
    });
  } as unknown as typeof OffscreenCanvas;
  for (const powered of [true, false]) {
    const active = powered ? ice : amber;
    const sign = enamel(powered ? 'GRID LIVE' : 'BACKUP', active);
    let lights = 0,
      plates = 0,
      found = false;
    const check = (...args: unknown[]) => {
      for (const arg of args.flat()) if (typeof arg === 'number') assert.ok(Number.isFinite(arg));
    };
    const pen: Pick<FieldG, 'cam' | 'tri' | 'quad' | 'tile' | 'box' | 'rod' | 'glow' | 'light' | 'cache'> = {
      cam: { x: b.x, y: b.floor + 1.6, z: b.z, yaw: 0, pitch: 0 },
      tri: check,
      quad: check,
      box: check,
      rod: check,
      glow: check,
      tile(image, ...points) {
        check(...points);
        plates++;
        if (image === sign) found = true;
      },
      light(_x, y, z, colour) {
        if (Math.abs(z - b.z) < 12 && y > b.floor && y < b.floor + 4.35 && colour === active) lights++;
      },
      cache(_key, draw) {
        draw();
      },
    };
    drawBunker(pen as FieldG, { ...b, powered }, 0, true);
    assert.ok(found && plates > 64);
    assert.equal(lights, 3);
  }
});

test('the live order marks the freight ramp and a soldier can descend, take cover and climb back out', () => {
  const module = new WebAssembly.Module(
    readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
  );
  const { land, orders } = sortieGround(plan, seed, b.entry);
  const mission = missionFrom(module);
  mission.make(
    { version: 3, alias: 'Kestrel', save: 'pad', starter: 'Dorset' },
    { assist: false, story: false, steady: true },
    1847,
  );
  mission.deploy(land, orders);
  mission.tick();
  const run = mission.state()!;
  assert.ok(run.sortie);
  assert.equal(run.sortie.order, 5);
  assert.deepEqual(run.sortie.jobs[1]?.mark, b.entry);
  const under = run.sortie.camps[b.camp]!;
  assert.equal(under.nests[0]?.x, plan.camps[b.camp]!.nests[0]?.x);
  assert.equal(under.nests[0]?.z, plan.camps[b.camp]!.nests[0]?.z);
  const walk = (z: number, y: number) => {
    for (let i = 0; i < 300; i++) {
      const { p, dead } = mission.state()!;
      assert.ok(!dead);
      if (Math.hypot(b.x - p.x, z - p.z) < 0.16) {
        assert.ok(Math.abs(p.motion!.height - y) < 0.1);
        return;
      }
      mission.tick({ look: [Math.atan2(b.x - p.x, p.z - z), 0], z: 1, sprint: true });
    }
    assert.fail('The soldier could not reach the other end of the ramp.');
  };
  walk(b.z + 8, b.floor);
  walk(b.entry.z, b.floor + lift);
});
