import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { gunSounds } from '../../../../shared/armory.ts';
import { SOUNDS } from '../../platform/soundSheet.ts';
import { ART } from '../../platform/art.ts';
import { missionFrom } from '../../rules/mission.ts';
import { factionKeys } from '../scene/shared.ts';
import type { Firearm, GunAtlas } from './firearmAtlas.ts';
import { firearmPort, firing } from './firearmMotion.ts';
import { rangeFrame, rangeReport, rangeTake } from './foundryReel.ts';
import { rangeScale } from './foundryReelRange.ts';
import { recoilPixels } from './kick.ts';

const book = {
  founders: {
    Crimson: { arms: ['Claret'] },
    Jovian: { arms: ['Horizon'] },
    Saturnian: { arms: ['Furrow'] },
    Dorset: { arms: ['Sentry'] },
  },
  types: [
    { mag: 36, reload: 1.5, damage: 10, range: 18, rpm: 780, capacity: 600 },
    { mag: 24, reload: 1.52, damage: 20, range: 35, rpm: 350, capacity: 300 },
  ],
};

test('the range keeps a private magazine and seeks without advancing any simulation', () => {
  assert.equal(rangeTake(book, 'Dorset', 9), undefined);
  const take = rangeTake(book, 'Dorset', 0)!;
  const before = structuredClone(take);
  const at = (seconds: number) => rangeFrame(take, seconds, false).state;
  assert.equal(at(0.4).ammo, 36);
  assert.equal(at(0.42).ammo, 35);
  assert.equal(at(0.42).action, 'fire');
  assert.equal(at(0.42).aim, 0);
  assert.equal(at(1.56).aim, 1);
  assert.equal(at(2.8).action, 'reload');
  assert.equal(at(2.8).ammo, 36 - take.shots.length);
  assert.equal(at(4.3).ammo, 36);
  assert.deepEqual(at(5.5), at(0));
  assert.deepEqual(at(Number.NaN), at(0));
  assert.deepEqual(at(0.49), rangeFrame(before, 0.49, false).state);
  assert.deepEqual(take, before);
});

test('the lens magnifies the lane while the hand changes exposure at half aim', () => {
  const take = rangeTake(book, 'Dorset', 0)!;
  const aim = (at: number) => rangeFrame(take, at, false).state.aim;
  assert.equal(aim(1), 0);
  assert.ok(aim(1.15) > 0 && aim(1.15) < 0.5);
  assert.ok(aim(1.2) > 0.5 && aim(1.2) < 1);
  assert.equal(aim(1.56), 1);
  assert.ok(aim(2.31) > 0 && aim(2.31) < 0.5);
  assert.equal(aim(2.6), 0);
  assert.equal(rangeScale(0, 2.25), 1);
  assert.ok(Math.abs(rangeScale(1, 1) - Math.tan(1.23 / 2) / Math.tan(0.88 / 2)) < 1e-10);
  assert.ok(Math.abs(rangeScale(1, 2.25) - (2.25 * Math.tan(1.23 / 2)) / Math.tan(0.73 / 2)) < 1e-10);
});

test('venting cools the core without restoring spent charge and refilling draws from the reserve', () => {
  const claret = rangeTake(book, 'Crimson', 0)!;
  const horizon = rangeTake(book, 'Jovian', 0)!;
  const at = (take: typeof claret, seconds: number) => rangeFrame(take, seconds, false).state.armory!;
  const spent = claret.shots.length;
  assert.equal(at(claret, 2.6).heat, 1 - (36 - spent) / 36);
  assert.equal(at(claret, 4.1).heat, 0);
  assert.equal(at(claret, 4.1).reserve, 600 - spent);
  assert.equal(at(horizon, 2.6).reserve, 600 - 36);
  assert.equal(at(horizon, 4.1).reserve, 600 - 36 - spent);
  assert.equal(at(horizon, 0.42).pressure, 0);
  assert.ok(at(horizon, 1.1).pressure > 0 && at(horizon, 1.1).pressure < 1);
  assert.equal(at(horizon, 4.1).pressure, 1);
});

test('three-round presses preserve the fitted burst timing and respect steady camera', () => {
  const take = rangeTake(book, 'Jovian', 1)!;
  assert.equal(take.shots.length, 6);
  assert.equal(take.armory.interval, 60 / 350 / 2.25);
  assert.equal(take.shots[2]!.born, 0.42 + 2 * take.armory.interval);
  const at = (steady: boolean) => rangeFrame(take, 0.46, steady).state;
  assert.ok(recoilPixels(at(false), take.shots, 0.46).y > 0);
  assert.deepEqual(recoilPixels(at(true), take.shots, 0.46), { x: 0, y: 0 });
});

test('reports follow each visible shot and reload once per loop, without catch-up after stalls', () => {
  const take = rangeTake(book, 'Saturnian', 1)!;
  assert.equal(rangeReport(take, 0.2, 0.4), undefined);
  assert.deepEqual(rangeReport(take, 0.4, 0.42), { voice: 'fireFurrow1', at: 0.42 });
  assert.equal(rangeReport(take, 0.42, 0.44), undefined);
  assert.equal(rangeReport(take, 0.44, 1.2), undefined);
  assert.deepEqual(rangeReport(take, 2.59, 2.6), { voice: 'reloadFurrow1', at: 2.6 });
  assert.equal(rangeReport(take, 2.6, 2.61), undefined);
  assert.equal(rangeReport(take, 2.59, 3), undefined);
  for (const offset of [0, 5.5, 55, 550]) {
    for (const pulse of take.shots) {
      const at = offset + pulse.born;
      assert.equal(rangeReport(take, at - 0.01, at)?.at, at);
      assert.equal(rangeFrame(take, at, false).state.action, 'fire');
    }
    const reload = rangeFrame(take, offset + 2.6, false).state;
    assert.equal(reload.action, 'reload');
    assert.equal(reload.age, 0);
  }
  for (const rate of [24, 30, 60, 120]) {
    const events = [];
    for (let frame = 1; frame <= 11 * rate; frame++) {
      const cue = rangeReport(take, (frame - 1) / rate, frame / rate);
      if (cue) events.push(cue.at);
    }
    assert.deepEqual(
      events,
      [0, 5.5].flatMap((cycle) => [...take.shots.map((shot) => cycle + shot.born), cycle + 2.6]),
    );
  }
});

const stage = process.env.STARGRIM_REFERENCE;
/** Sample the room's actual shot ages. Its 60 Hz trigger may advance a
 * fraction of a tick later than a film's continuous clock. */
function compareShots(
  room: ReturnType<typeof missionFrom>,
  take: NonNullable<ReturnType<typeof rangeTake>>,
  view: Firearm,
) {
  const count = take.shots.length / 2;
  for (const aim of [false, true]) {
    for (let i = 0; i < 30; i++) room.tick({ aim });
    let fired = 0;
    for (let tick = 0; tick < 43; tick++) {
      room.tick({ aim, fire: fired < count });
      const live = room.state()!;
      const armory = live.armory!;
      if (armory.shot === 0) fired++;
      const shot = take.shots[(aim ? count : 0) + fired - 1]!;
      const seconds = shot.born + armory.shot;
      const field = firing(
        {
          gun: live.gun,
          armory,
          aim: live.aim,
          action: live.action,
          age: live.act,
          walk: live.walk,
          sprint: live.sprint,
        },
        view,
      );
      const sample = rangeFrame(take, seconds, false).state;
      const range = firing(sample, view);
      const label = [armory.weapon, armory.variant, aim, tick].join(' ');
      assert.equal(sample.armory!.reserve, armory.reserve, label);
      assert.ok(Math.abs(sample.armory!.heat - armory.heat) < 1e-6, label);
      assert.ok(Math.abs(sample.armory!.pressure - armory.pressure) < 1e-6, label);
      assert.equal(field.aim, aim, label);
      assert.equal(field.rounds, range.rounds, label);
      assert.equal(field.moving, range.moving, label);
      if (range.moving) assert.equal(field.tick, range.tick, label);
      assert.deepEqual(firearmPort(field, view), firearmPort(range, view), label);
    }
    assert.equal(fired, count);
    for (let i = 0; i < 35; i++) room.tick({ aim });
  }
}

test('every staged take matches the room loadout and has time to fire, recover and reload', { skip: !stage }, () => {
  const wasm = new WebAssembly.Module(
    readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
  );
  const room = missionFrom(wasm);
  const catalog = JSON.parse(readFileSync(resolve(stage!, ART['mission/arms/catalog'][0]), 'utf8')) as typeof book;
  const atlas = JSON.parse(readFileSync(resolve(stage!, ART['mission/arms/firearms'][0]), 'utf8')) as GunAtlas;
  for (const faction of factionKeys) {
    const models = new Set<string>();
    for (const variant of catalog.types.keys()) {
      const take = rangeTake(catalog, faction, variant)!;
      const { armory, shots } = take;
      room.make(
        {
          version: 3,
          alias: 'Range',
          save: 'breach',
          starter: faction,
          armory: { foundry: faction, variant, sight: 0 },
        },
        { assist: false, story: false, steady: false },
        1847,
      );
      room.tick({ acts: ['begin'] });
      for (let i = 0; i < 180 && !room.events().some((e) => e.kind === 'scene' && e.step === 'breach'); i++)
        room.tick();
      const live = room.state()?.armory;
      assert.ok(live);
      for (const key of Object.keys(armory) as (keyof typeof armory)[]) assert.equal(armory[key], live[key], key);
      models.add(armory.weapon);
      const view = atlas[armory.weapon]!.views[armory.sight]!;
      assert.ok(view);
      compareShots(room, take, view);
      const { fire, reload } = gunSounds(armory);
      for (const voice of [fire, reload]) assert.ok(SOUNDS[voice]?.recording, voice);
      assert.equal(rangeReport(take, 0.41, 0.43)?.voice, fire);
      assert.equal(rangeReport(take, 2.59, 2.61)?.voice, reload);
      assert.equal(rangeFrame(take, 2.6, false).state.action, 'reload');
      assert.equal(rangeFrame(take, 2.6 + armory.commit, false).state.ammo, armory.mag);
      if (view.zoom > 1) assert.ok(shots[0]!.distance > 4);
      assert.ok(armory.mag >= shots.length);
      assert.ok(shots.at(-1)!.born + armory.interval <= 2.6);
      const ready = rangeFrame(take, 5.4, false).state;
      assert.equal(ready.action, 'idle');
      assert.equal(ready.ammo, armory.mag);
    }
    assert.equal(models.size, 5);
  }
});
