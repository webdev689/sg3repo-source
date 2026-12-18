import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COMPANDED,
  floorPassed,
  interrupts,
  MOST_VOICES,
  RoundRobin,
  uncompand,
  victim,
  Wobble,
} from './scoreTables.ts';

test('a byte stands for its sample by 8-bit log companding about 128, as the reference decodes it', () => {
  // Held to the reference's own table, run in Node: sign(i-128)*expm1(|i-128|/127*ln 256)/255, as 32-bit floats.
  assert.equal(COMPANDED[128], 0);
  assert.equal(COMPANDED[255], 1);
  assert.equal(COMPANDED[1], -1);
  assert.equal(COMPANDED[0], -1.0448050498962402, 'one step past full scale, below');
  assert.equal(COMPANDED[129], 0.00017501984257251024);
  assert.equal(COMPANDED[200], 0.08701974153518677);
  for (let k = 1; k < 128; k++) {
    assert.equal(COMPANDED[128 - k], -(COMPANDED[128 + k] ?? 0), 'even about 128');
    assert.ok((COMPANDED[128 + k] ?? 0) > (COMPANDED[127 + k] ?? 0), 'rising');
  }
});

test("an effect's bytes, its channels interleaved, come apart into each channel's samples", () => {
  const [left, right] = uncompand(new Uint8Array([128, 255, 1, 128, 129, 0]), 2);
  assert.deepEqual([...(left ?? [])], [0, -1, COMPANDED[129]]);
  assert.deepEqual([...(right ?? [])], [1, 0, COMPANDED[0]]);
  const [mono] = uncompand(new Uint8Array([200, 56]), 1);
  assert.deepEqual([...(mono ?? [])], [COMPANDED[200], COMPANDED[56]]);
});

test("the pitch's wobble comes from the reference's own generator, seeded 564074, the same every run", () => {
  const wobble = new Wobble();
  const drawn = Array.from({ length: 5 }, () => wobble.next());
  assert.deepEqual(
    drawn,
    [0.8443157526198775, 0.9141975743696094, 0.9535455468576401, 0.6374511863104999, 0.6719614577013999],
  );
});

test('footsteps take the room ground in turn, from alternate feet; the Gatling its breeches; three takes of others', () => {
  const roll = new RoundRobin();
  const steps = Array.from({ length: 9 }, () => roll.next('step', 'flats'));
  assert.deepEqual(
    steps.map(([name]) => name),
    ['dust0', 'dust1', 'dust3', 'dust2', 'dust1', 'dust0', 'dust2', 'dust3', 'dust0'],
  );
  assert.deepEqual(
    steps.map(([, pan]) => pan),
    [-0.16, 0.16, -0.16, 0.16, -0.16, 0.16, -0.16, 0.16, -0.16],
  );
  assert.deepEqual(roll.next('step', 'vault'), ['metal1', 0.16], 'the count runs on across rooms');
  assert.deepEqual(
    Array.from({ length: 10 }, () => roll.next('gatling', 'vault')[0]),
    ['breech0', 'breech2', 'breech1', 'breech2', 'breech0', 'breech1', 'breech0', 'breech1', 'breech2', 'breech0'],
  );
  assert.deepEqual(
    Array.from({ length: 7 }, () => roll.next('flesh', 'vault')[0]),
    ['flesh', 'flesh1', 'flesh2', 'flesh1', 'flesh', 'flesh2', 'flesh'],
  );
  assert.equal(roll.next('fragHit', undefined)[0], 'fragHit', 'each name counts its own turns');
  assert.deepEqual(roll.next('gun', 'vault'), ['gun', 0]);
});

test('an effect sounds again only once its floor has passed, the default floor where it has none', () => {
  const last = new Map<string, number>();
  assert.equal(floorPassed(last, 'click', 1), true);
  assert.equal(floorPassed(last, 'click', 1.03), false, 'within 40 ms');
  assert.equal(floorPassed(last, 'click', 1.041), true, 'counted from the last that sounded');
  assert.equal(floorPassed(last, 'heal', 2), true);
  assert.equal(floorPassed(last, 'heal', 2.041), false, 'the default floor is 42 ms');
  assert.equal(floorPassed(last, 'heal', 2.043), true);
  assert.equal(floorPassed(last, 'strafe', 0), true, "a first time at the clock's start sounds");
  assert.equal(floorPassed(last, 'strafe', 4.9), false);
});

test('at the cap, a new effect takes the place of the oldest of the lowest rank, and gives way to all higher', () => {
  assert.equal(MOST_VOICES, 26);
  const voices: [string, string][] = [
    ['a', 'bwDeath'],
    ['b', 'dash'],
    ['c', 'gun'],
    ['d', 'fragHit'],
    ['e', 'hit'],
  ];
  assert.equal(victim(voices, 'click'), undefined, 'a click outranks none');
  assert.equal(victim(voices, 'gun'), 'c', 'the oldest of rank 2, its equal');
  assert.equal(victim([...voices, ['f', 'step']], 'click'), 'f', 'an unranked one gives way to another');
  assert.equal(victim([['g', 'heal'], ...voices, ['f', 'step']], 'gun'), 'g', 'the oldest unranked first');
  assert.equal(
    victim(
      [
        ['a', 'transmat'],
        ['b', 'strafe'],
      ],
      'bwDeath',
    ),
    'a',
    'equals of the highest rank too',
  );
});

test("a lethal round or a new slam cuts the exposed core's cry short, and a death the brood's seeding", () => {
  for (const name of ['bwDeath', 'bwDeathR', 'bwWindup', 'bwSlam']) assert.equal(interrupts(name, 'bwRage'), true);
  assert.equal(interrupts('bwDeath', 'bwSeed'), true);
  assert.equal(interrupts('bwDeathR', 'bwSeed'), true);
  assert.equal(interrupts('bwSlam', 'bwSeed'), false, 'a slam leaves the seeding');
  assert.equal(interrupts('bwHit', 'bwRage'), false);
  assert.equal(interrupts('bwDeath', 'bwHatch'), false);
});
