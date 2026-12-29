import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Assault, MissionEnemy } from '../rules/enemies.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import { runAt } from './shellForTests.ts';
import { SoundTracks } from './soundTracks.ts';
const unit = (id: number, changes: Partial<Assault> = {}): MissionEnemy =>
  ({
    id,
    t: 1,
    x: id,
    z: -4,
    kind: 'skitter',
    hp: 4,
    status: 'attack',
    assault: {
      move: 'pounce',
      born: 10,
      age: 0,
      wind: 0.72,
      active: 0.26,
      end: 1.7,
      beat: 0,
      hits: 1,
      hit: false,
      held: false,
      victim: 0,
      origin: [id, 0, -4],
      target: [1, 0, -2],
      path: [1, 0, -2],
      radius: 0.82,
      lanes: [],
      ...changes,
    },
  }) as MissionEnemy;
function tracked() {
  const sent: ScoreCommand[] = [];
  const track = new SoundTracks((cue) => sent.push(cue));
  const step = (t: number, host: MissionEnemy[], paused = false) => {
    sent.length = 0;
    track.follow(runAt('search', { t, host, paused }), false, []);
    return sent.filter(
      (entry): entry is Extract<ScoreCommand, { kind: 'fx' }> => entry.kind === 'fx' && !!entry.attack,
    );
  };
  step(9.9, []);
  return { step, sent };
}
test('the game sends a world warning, then one release per resolved beat and no impact for a miss', () => {
  const { step, sent } = tracked();
  const seen = step(10, [unit(7)]);
  assert.deepEqual(
    seen.map((cue) => cue.voice),
    ['attack.pounce.wind'],
  );
  assert.deepEqual(seen[0]!.at, [7, -4]);
  assert.ok(sent.some((cue) => cue.kind === 'ear'));
  assert.equal(step(10, [unit(7)]).length, 0);
  assert.equal(step(10.3, [unit(7, { age: 0.3 })]).length, 0);
  const miss = unit(7, { age: 0.73, beat: 1 });
  assert.deepEqual(
    step(10.73, [miss]).map((cue) => cue.voice),
    ['attack.pounce.strike'],
  );
  assert.equal(step(10.75, [miss]).length, 0);
  assert.equal(step(10.68, [unit(7)]).length, 0);
  assert.equal(step(10.76, [miss]).length, 0);
});
test('a dropped frame plays the latest eruption once at the resolved lane, with no catch-up barrage', () => {
  const { step } = tracked();
  const cast: Partial<Assault> = {
    move: 'eruption',
    hits: 3,
    wind: 1,
    active: 1,
    lanes: [
      [1, 0, 3],
      [4, 1, 6],
      [7, 2, 9],
    ],
  };
  step(10, [unit(6, cast)]);
  step(10.41, [unit(6, { ...cast, age: 0.41 })]);
  step(10.9, [unit(6, { ...cast, age: 0.9 })]);
  const events = step(11.4, [unit(6, { ...cast, age: 1.4, beat: 2, hit: true })]);
  assert.deepEqual(
    events.map((cue) => [cue.voice, cue.at]),
    [
      ['attack.eruption.strike', [4, 6]],
      ['attack.eruption.hit', [4, 6]],
    ],
  );
  const late = step(16, [unit(6, { ...cast, born: 14, age: 2, beat: 3, hit: true })]);
  assert.ok(late.every((cue) => cue.attack!.phase === 'stop'));
});
test('holding is heard at the body, pauses cleanly, and stops as soon as the player escapes', () => {
  const { step } = tracked();
  const latch = (age: number, held: boolean) => unit(8, { age, move: 'latch', wind: 0.85, beat: 1, held, hit: true });
  step(10, [unit(8, { move: 'latch' })]);
  step(10.4, [unit(8, { move: 'latch', age: 0.4 })]);
  const events = step(10.86, [latch(0.86, true)]);
  assert.deepEqual(events.find((cue) => cue.attack!.phase === 'held')?.at, [0, 0]);
  assert.equal(step(10.86, [latch(0.86, true)], true).length, 0);
  assert.equal(step(10.96, [latch(0.96, true)]).length, 0);
  assert.equal(step(11, [latch(1, false)])[0]?.attack?.phase, 'stop');
});
test('crowds keep the nearest tell on each side while bounding the burst', () => {
  const { step } = tracked();
  const crowd = Array.from({ length: 24 }, (_slot, i) => unit(i * 2 - 22));
  const events = step(10, crowd);
  assert.equal(events.length, 6);
  assert.ok(events.some((cue) => cue.at![0] === -2));
  assert.ok(events.some((cue) => cue.at![0] === 2));
});

test('a proximity trap stays silent at arming and timeout, but fires at the actual late contact', () => {
  const { step } = tracked();
  const trap = (age: number, hit = false) =>
    unit(3, { age, wind: 1.5, active: 4, move: 'trap', beat: hit ? 1 : 0, hit, ...(hit && { triggeredAt: 4.2 }) });
  step(10, [trap(0)]);
  for (let tick = 1; tick <= 10; tick++) {
    const age = tick * 0.4;
    assert.equal(step(10 + age, [trap(age)]).length, 0);
  }
  assert.deepEqual(
    step(14.2, [trap(4.2, true)]).map((cue) => cue.voice),
    ['attack.trap.strike', 'attack.trap.hit'],
  );
  assert.equal(step(14.3, [trap(4.3, true)]).length, 0);
  const quiet = tracked().step;
  quiet(15.3, [trap(5.3)]);
  assert.equal(quiet(15.6, [trap(5.6)]).length, 0);
});
