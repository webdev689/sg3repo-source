import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { ART } from '../../platform/art.ts';
import { viewKey } from '../../platform/armory.ts';
import { missionFrom } from '../../rules/mission.ts';
import { factionKeys } from '../scene/shared.ts';
import { prepareView, type Firearm, type GunAtlas } from './firearmAtlas.ts';
import { firearmPort, firing } from './firearmMotion.ts';
import { rangeFrame, rangeReport, rangeTake } from './foundryReel.ts';
import { impulse } from './kick.ts';
import { arrivalOf, exposure, impactSparks } from './shotProjection.ts';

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

test('three-round presses preserve the fitted burst timing and respect steady camera', () => {
  const take = rangeTake(book, 'Jovian', 1)!;
  assert.equal(take.shots.length, 6);
  assert.equal(take.armory.interval, 60 / 350 / 2.25);
  assert.equal(take.shots[2]!.start, 0.42 + 2 * take.armory.interval);
  const at = (steady: boolean) => rangeFrame(take, 0.46, steady).state;
  assert.ok(impulse(at(false), 1.04, take.shots, 0.46).pitch > 0);
  assert.deepEqual(impulse(at(true), 1.04, take.shots, 0.46), { pitch: 0, yaw: 0 });
});

test('reports follow visible shots once per loop, without catch-up after stalls', () => {
  const take = rangeTake(book, 'Saturnian', 1)!;
  assert.equal(rangeReport(take, 0.2, 0.4), undefined);
  assert.deepEqual(rangeReport(take, 0.4, 0.42), { voice: 'fireFurrow1', at: 0.42 });
  assert.equal(rangeReport(take, 0.42, 0.44), undefined);
  assert.equal(rangeReport(take, 0.44, 1.2), undefined);
  for (const rate of [24, 30, 60, 120]) {
    const events = [];
    for (let frame = 1; frame <= 11 * rate; frame++) {
      const cue = rangeReport(take, (frame - 1) / rate, frame / rate);
      if (cue) events.push(cue.at);
    }
    assert.deepEqual(
      events,
      [0, 5.5].flatMap((cycle) => take.shots.map((shot) => cycle + shot.start)),
    );
  }
});

test('beam and tracer exposures, flight time and impact sparks follow the mission clock', () => {
  const beam = rangeTake(book, 'Saturnian', 0)!.shots[0]!;
  assert.equal(arrivalOf(beam), 0);
  assert.equal(exposure(beam, 0, 0).duration, 0.092);
  const rifle = { ...rangeTake(book, 'Crimson', 0)!.shots[0]!, distance: 40 };
  const arrival = arrivalOf(rifle);
  assert.equal(arrival, (40 - 0.55) / 1500);
  assert.equal(arrivalOf({ ...rifle, kind: 'Dorset' }), (40 - 0.55) / 350);
  assert.ok(exposure(rifle, 0, arrival).head < 1);
  assert.equal(exposure(rifle, arrival, arrival).tail, 1 - 25 / 40);
  const sparks = (age: number) => {
    const fragments: unknown[] = [];
    impactSparks(rifle, age, (...rod) => fragments.push(rod));
    return fragments;
  };
  assert.equal(sparks(-0.1).length, 0);
  assert.equal(sparks(0.1).length, 10);
  assert.notDeepEqual(sparks(0.1), sparks(0.2));
  assert.equal(sparks(0.3).length, 0);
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
      const seconds = shot.start + armory.shot;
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
      const range = firing(rangeFrame(take, seconds, false).state, view);
      const label = [armory.weapon, armory.variant, aim, tick].join(' ');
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
      const view = atlas.views[viewKey(armory.weapon, armory.sight)]!;
      assert.ok(view);
      prepareView(view);
      compareShots(room, take, view);
      assert.ok(armory.mag >= shots.length);
      assert.ok(shots.at(-1)!.start + armory.interval <= 2.6);
      const ready = rangeFrame(take, 5.4, false).state;
      assert.equal(ready.action, 'idle');
      assert.equal(ready.ammo, armory.mag);
    }
    assert.equal(models.size, 5);
  }
});
