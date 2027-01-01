import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { FOUNDRY_MODELS, type Foundry } from '../../../shared/armory.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import { missionFrom } from '../rules/mission.ts';
import { fileOf } from './shellForTests.ts';
import { EYE, RangeDrills, strike, crewTarget, neighbour } from './rangeDrills.ts';
import { RangeSession, type RangeTrigger } from './rangeSession.ts';

const code = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const blank = (): RangeTrigger => ({ yaw: 0, pitch: 0, aim: false, fire: false, tap: false, reload: false });
const member = { id: 'one', seed: 17, faction: 'Dorset', call: 'Rook', wait: 0 };
function bench(pledge: Foundry = 'Dorset', withPartner = false) {
  const writes = new Map<string, unknown>();
  const store = {
    read: (key: string) => Promise.resolve(writes.get(key)),
    keep: (key: string, value: unknown) => {
      writes.set(key, value);
      return Promise.resolve();
    },
  };
  const file = fileOf({ cleared: true, save: 'orbit', pledge });
  const sounds: ScoreCommand[] = [];
  const sound = {
    score: (event: ScoreCommand) => {
      sounds.push(event);
    },
    flush() {},
  };
  const rules = missionFrom(code);
  rules.make(null, { story: false, assist: false, steady: false }, 33);
  const key = rules.fingerprint();
  const session = new RangeSession(
    rules.separate,
    { store, sound },
    0,
    file,
    [member, { ...member, id: 'two', call: 'Vale' }],
    withPartner ? member : undefined,
    4,
  );
  return { session, drills: session.drills, store, writes, key, file, rules, sounds };
}

function aimAt(plate: { x: number; y: number; depth: number }): [number, number] {
  return [Math.atan2(plate.x, plate.depth), Math.atan2(plate.y - EYE, Math.hypot(plate.x, plate.depth))];
}

test('the closest face wins, including on a raised diagonal and behind the firing point', () => {
  const near = { x: 2, y: EYE + 2, depth: 5, radius: 0.5, face: 'ring' as const };
  const far = { ...near, x: 4, y: EYE + 4, depth: 10 };
  for (const list of [
    [near, far],
    [far, near],
  ]) {
    const hit = strike(list, ...aimAt(far));
    assert.equal(hit?.plate, near);
    assert.ok(hit.distance < 1e-10);
    assert.equal(strike(list, 0, 0), undefined);
    assert.equal(strike(list, Math.PI, 0), undefined);
  }
});
test('practice and interrupted drills cannot bank points. Ten shots finish and persist for just this commander', async () => {
  const { drills, store, writes, file } = bench();
  drills.shot(0, 0);
  assert.deepEqual([drills.shots, drills.hits, drills.centers, drills.points], [1, 1, 1, 0]);
  drills.start();
  assert.equal(drills.shot(0, 0), undefined);
  drills.tick(3);
  drills.shot(0, 0);
  drills.free();
  await Promise.resolve();
  assert.equal(writes.size, 0);
  drills.start();
  drills.tick(3);
  drills.shot(0.049, 0);
  drills.shot(-1, 0);
  for (let i = 2; i < 10; i++) drills.shot(...aimAt(drills.plates[0]!));
  assert.equal(drills.phase, 'result');
  assert.equal(drills.shot(0, 0), undefined);
  assert.deepEqual([drills.shots, drills.hits, drills.centers, drills.points, drills.accuracy], [10, 9, 8, 850, 90]);
  await Promise.resolve();
  assert.equal(writes.size, 1);
  const other = new RangeDrills(store, 1, file, 2);
  const same = new RangeDrills(store, 0, file, 9);
  await Promise.resolve();
  assert.deepEqual([same.record, other.record], [850, 0]);
  same.start();
  same.tick(3);
  same.shot(0, 0);
  same.tick(40);
  assert.equal(same.record, 850);
});
test('records ignore a corrupt or non-numeric value without disturbing valid courses', async () => {
  const { store, file } = bench();
  const drills = new RangeDrills({ ...store, read: () => Promise.resolve(['920', -8, 900]) }, 0, file, 0);
  await Promise.resolve();
  assert.equal(drills.record, 0);
  drills.free(true);
  assert.equal(drills.record, 0);
  drills.free(true);
  assert.equal(drills.record, 900);
});

test('Crossfire moves and resets streaks. Split second has twelve single-decision waves and a score floor', () => {
  const { drills } = bench();
  drills.free(true);
  drills.start();
  drills.tick(3);
  const x = drills.plates[0]!.x;
  drills.tick(0.2);
  assert.notEqual(drills.plates[0]!.x, x);
  drills.shot(...aimAt(drills.plates[0]!));
  assert.equal(drills.plates.length, 0);
  drills.tick(0.2);
  drills.shot(...aimAt(drills.plates[0]!));
  assert.equal(drills.points, 110);
  assert.equal(drills.shot(-1, 0), undefined, 'empty carrier cannot take a shot');
  assert.deepEqual([drills.shots, drills.streak], [2, 2]);
  drills.tick(0.2);
  drills.shot(-1, 0);
  assert.equal(drills.streak, 0);
  assert.equal(drills.peak, 2);
  drills.tick(24.4);
  assert.equal(drills.phase, 'result');
  drills.free(true);
  drills.start();
  drills.tick(3);
  for (let wave = 0; wave < 12; wave++) {
    const plate = drills.plates.find((target) => target.face === (wave === 1 || wave === 2 ? 'shield' : 'diamond'))!;
    drills.shot(...aimAt(plate));
    assert.equal(drills.plates.length, 0);
    if (wave === 1) assert.equal(drills.points, 25);
    if (wave === 2) assert.equal(drills.points, 0);
    drills.tick(2);
  }
  assert.deepEqual([drills.phase, drills.hits, drills.protectedHits, drills.points], ['result', 10, 2, 900]);
});
test('all twenty service models cycle their legal sights and register genuine discharges once', () => {
  for (const foundry of Object.keys(FOUNDRY_MODELS) as Foundry[]) {
    const { session, key, rules } = bench(foundry);
    for (const name of FOUNDRY_MODELS[foundry]) {
      assert.equal(session.arm.weapon, name);
      const n = session.sights.length;
      for (let i = 0; i < n; i++) {
        assert.equal(session.arm.sight, i, name);
        session.change('sight');
      }
      assert.equal(session.arm.sight, 0, name);
      for (let j = 0; j < 6; j++) session.frame(0.1, blank());
      session.frame(1 / 60, { ...blank(), tap: true });
      for (let j = 0; j < 7; j++) session.frame(0.1, blank());
      assert.ok(session.drills.shots > 0, name);
      assert.equal(session.drills.shots, session.drills.hits, name);
      assert.equal(rules.fingerprint(), key);
      session.change('weapon');
    }
  }
});
test('a short tap survives a high refresh frame. Partner reloads independently and never scores for the shooter', () => {
  const { session, drills, writes, rules, key, sounds } = bench('Dorset', true);
  assert.equal(session.shooter, 'Vale');
  const tap = { ...blank(), tap: true };
  for (let i = 0; i < 10; i++) session.frame(0.1, blank());
  session.frame(1 / 240, tap);
  session.frame(1 / 30, tap);
  assert.equal(tap.tap, false);
  const spent = session.arm.rounds;
  assert.equal(spent, session.arm.mag - 1);
  session.frame(0.1, { ...blank(), reload: true });
  assert.equal(session.action, 'reload');
  for (let i = 0; i < 400; i++) session.frame(0.1, blank());
  assert.equal(session.arm.rounds, session.arm.mag);
  assert.equal(drills.shots, 1);
  assert.ok(session.partner!.rounds > session.arm.mag);
  assert.equal(writes.size, 0);
  assert.equal(rules.fingerprint(), key);
  assert.ok(sounds.every((event) => ['guns', 'fx', 'ear'].includes(event.kind)));
  session.attend(undefined);
  assert.equal(session.partner, undefined);
});
test('both lanes put the second round on the climbing bore before its next kick', () => {
  const { session, drills } = bench('Dorset', true);
  const partner = session.partner!;
  for (let i = 0; i < 140 && partner.rounds < 2; ++i) partner.tick();
  assert.equal(partner.rounds, 2);
  const { kick, trace } = partner.snapshot();
  assert.ok(kick && trace);
  const depth = crewTarget.depth + neighbour.z;
  assert.ok(Math.abs(trace.x - (neighbour.x + depth * Math.tan(kick.shotYaw))) < 1e-8);
  assert.ok(Math.abs(trace.y - (EYE + (depth * Math.tan(kick.shotPitch)) / Math.cos(kick.shotYaw))) < 1e-8);
  assert.ok(trace.y > EYE && trace.x < crewTarget.x);
  assert.equal(partner.holes.count, 2);
  assert.equal(drills.shots, 0);
  partner.tick();
  assert.deepEqual(partner.snapshot().trace, trace);
  for (let i = 0; i < 100 && drills.shots < 2; ++i) session.frame(1 / 60, { ...blank(), fire: true });
  assert.equal(drills.shots, 2);
  const shot = session.gun.state.kick!;
  const hit = drills.last!.hit!;
  assert.ok(hit.x < 0 && hit.y > EYE);
  assert.deepEqual(hit, strike(drills.plates, shot.shotYaw, shot.shotPitch));
});

test('drift into the crew lane inhibits fire until the trigger is released', () => {
  const { session, drills } = bench('Dorset', true);
  for (let i = 0; i < 6; i++) session.frame(0.1, blank());
  const boundary = Math.atan2(crewTarget.x + crewTarget.radius, crewTarget.depth);
  const trigger = { ...blank(), fire: true, yaw: boundary + 0.0001 };
  session.frame(1 / 60, trigger);
  assert.equal(drills.shots, 1);
  session.frame(1 / 60, trigger);
  assert.match(session.interlock, /disabled/);
  for (let i = 0; i < 6; i++) session.frame(0.1, trigger);
  assert.equal(drills.shots, 1);
  assert.equal(session.interlock, 'Release trigger');
  session.frame(0.05, blank());
  session.frame(1 / 60, { ...blank(), tap: true });
  assert.equal(drills.shots, 2);
});
test('a held trigger is not a fresh press at go, regardless of tick grouping', () => {
  for (const rate of [30, 60, 120]) {
    const { session } = bench();
    session.change('start');
    session.change('weapon');
    assert.equal(session.arm.variant, 0);
    for (let i = 0; i < rate * 4; i++) session.frame(1 / rate, { ...blank(), fire: true });
    assert.equal(session.drills.phase, 'live');
    assert.equal(session.drills.shots, 0);
    session.frame(0.05, blank());
    session.frame(0.05, { ...blank(), fire: true });
    assert.equal(session.drills.hits, 1);
    session.change('start');
    assert.equal(session.drills.phase, 'free');
  }
});

test('a fresh shot on the first live tick counts, and a new decision requires a release', () => {
  const { session, drills } = bench();
  session.change('start');
  for (let i = 0; i < 179; i++) session.frame(1 / 60, blank());
  assert.equal(drills.phase, 'count');
  session.frame(1 / 60, { ...blank(), fire: true });
  assert.deepEqual([drills.phase, drills.shots, drills.points], ['live', 1, 100]);
  session.change('start');
  session.change('course');
  session.change('course');
  session.change('start');
  for (let i = 0; i < 31; i++) session.frame(0.1, blank());
  for (let i = 0; i < 24; i++) session.frame(0.1, { ...blank(), fire: true });
  assert.equal(drills.shots, 1);
  assert.equal(session.interlock, 'Release trigger');
  session.frame(0.1, blank());
  session.frame(0.1, { ...blank(), tap: true });
  assert.equal(drills.shots, 2);
});
test('the training lane interlock protects the recruit and target without trimming the seven metre ring', () => {
  const { session, drills } = bench('Dorset', true);
  const full = session.arm.rounds;
  for (const yaw of [
    Math.atan2(neighbour.x, -neighbour.z),
    ...[-1, 0, 1].map((i) => Math.atan2(crewTarget.x + i * crewTarget.radius, crewTarget.depth)),
  ]) {
    for (let i = 0; i < 8; i++) session.frame(0.1, { ...blank(), fire: true, aim: true, yaw });
    assert.match(session.interlock, /disabled/);
    assert.equal(session.gun.state.aim, 0);
  }
  session.frame(0.1, { ...blank(), fire: true });
  assert.equal(session.arm.rounds, full);
  assert.equal(drills.shots, 0);
  session.frame(0.1, blank());
  const plate = drills.plates[0]!;
  const [yaw, pitch] = aimAt({ ...plate, x: plate.x - plate.radius * 0.99 });
  session.frame(0.1, { ...blank(), tap: true, yaw, pitch });
  assert.equal(drills.hits, 1);
});
test('a new roster can arrive after entry, change callsigns and remove either shooter during practice', () => {
  const { session } = bench();
  session.muster([], undefined);
  assert.equal(session.shooter, 'Training rig');
  const reserve = { ...member, id: 'two', call: 'Vale' };
  session.muster([member, reserve], member);
  assert.equal(session.shooter, 'Vale');
  const first = session.partner;
  const changed = { ...member, call: 'Wren' };
  session.muster([reserve, changed], changed);
  assert.equal(session.partner, first);
  assert.equal(first?.member.call, 'Wren');
  session.muster([changed], changed);
  assert.equal(session.shooter, 'Training rig');
  session.muster([changed], undefined);
  assert.equal(session.shooter, 'Wren');
  assert.equal(session.partner, undefined);
});
test('each twelve-wave sequence is balanced, changes on retry and ends with a clean practice option', () => {
  const { session, drills } = bench();
  session.change('course');
  session.change('course');
  const marks: number[][] = [];
  for (let i = 0; i < 2; i++) {
    session.change('start');
    drills.tick(3);
    const order: number[] = [];
    for (let wave = 0; wave < 12; wave++) {
      const target = drills.plates.find((plate) => plate.face === 'diamond')!;
      order.push(target.x);
      drills.shot(...aimAt(target));
      assert.equal(drills.shot(...aimAt(target)), undefined);
      drills.tick(2);
    }
    marks.push(order);
    for (const x of [-2.65, 0, 2.65]) assert.equal(order.filter((pos) => pos === x).length, 4);
    assert.equal(drills.points, 1200);
    assert.equal(drills.newBest, i === 0);
  }
  assert.notDeepEqual(marks[0], marks[1]);
  session.change('practice');
  assert.deepEqual(
    [drills.phase, drills.record, drills.course, drills.shots, drills.newBest],
    ['free', 1200, 2, 0, false],
  );
});
test('rapid visits merge valid saved results before writing, rejecting impossible scores', async () => {
  const { file, writes, store } = bench();
  const pending = Promise.resolve([1200, 450, 1250]);
  const slow = { ...store, read: () => pending };
  const first = new RangeDrills(slow, 0, file, 0);
  first.start();
  first.tick(3);
  first.shot(0, 0);
  first.tick(40);
  const second = new RangeDrills(slow, 0, file, 1);
  assert.equal(second.record, 100);
  second.start();
  second.tick(3);
  for (let i = 0; i < 10; i++) second.shot(...aimAt(second.plates[0]!));
  await pending;
  await Promise.resolve();
  assert.deepEqual([...writes.values()], [[1000, 450, 0]]);
  assert.equal(first.newBest, false);
  assert.equal(second.newBest, true);
});

test('practice retains all punctures. Retracted targets leave no holes in the air and misses reach the hall', () => {
  const { drills } = bench();
  drills.shot(0, 0);
  drills.tick(0.3);
  drills.shot(0.02, 0);
  drills.shot(0.09, 0);
  assert.equal(drills.holes.count, 3);
  drills.start();
  drills.tick(3);
  drills.shot(0, 0);
  assert.equal(drills.holes.count, 0);
  drills.shot(0.09, 0);
  assert.equal(drills.holes.count, 1);
  drills.free();
  assert.equal(drills.holes.count, 0);
});
