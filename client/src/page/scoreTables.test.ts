import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Contacts, floorPassed, interrupts, MOST_VOICES, trimOf, VARIATION, victim, Wobble } from './scoreTables.ts';

test("the pitch's wobble comes from the reference's own generator, seeded 564074, the same every run", () => {
  const wobble = new Wobble();
  const drawn = Array.from({ length: 5 }, () => wobble.next());
  assert.deepEqual(
    drawn,
    [0.8443157526198775, 0.9141975743696094, 0.9535455468576401, 0.6374511863104999, 0.6719614577013999],
  );
});

test("each foot alternates sides on deck and dirt, and every other contact plays the v3 mix's own take", () => {
  const contacts = new Contacts();
  assert.deepEqual(contacts.next('step', 'flats'), ['orbit.dust', -0.16]);
  assert.deepEqual(contacts.next('gatling', 'flats'), ['orbit.gatling', 0]);
  assert.deepEqual(contacts.next('step', 'vault'), ['orbit.metal', 0.16]);
  assert.deepEqual(contacts.next('magout', 'vault'), ['magout', 0]);
  assert.deepEqual(contacts.next('step', 'gallery'), ['orbit.metal', -0.16]);
  for (const name of ['dash', 'rupture', 'ricochet', 'reloadDorset'])
    assert.deepEqual(contacts.next(name, 'vault'), ['orbit.' + name, 0]);
});

test('traversal uses shared recordings without advancing gait or masking the next contact', () => {
  const contacts = new Contacts();
  const last = new Map<string, number>();
  assert.deepEqual(contacts.next('step', 'gallery'), ['orbit.metal', -0.16]);
  for (const name of ['boot', 'landing', 'cloth', 'scrape']) {
    assert.equal(floorPassed(last, name, 1), true);
    assert.equal(floorPassed(last, name, 1.08), false);
    assert.equal(floorPassed(last, name, 1.3), true);
    assert.deepEqual(contacts.next(name, 'gallery'), [name, 0]);
    assert.deepEqual(contacts.next(name, 'flats'), [name, 0]);
  }
  assert.deepEqual(contacts.next('step', 'flats'), ['orbit.dust', 0.16]);
});

test("a gun's two frames share its reload's trim, and a name with none plays at its level", () => {
  assert.equal(trimOf('reloadHorizon0'), trimOf('reloadHorizon1'));
  assert.ok(trimOf('reloadUndertow1') < trimOf('reloadHorizon1'));
  assert.ok(trimOf('reloadCrimson') < 1);
  assert.equal(trimOf('reloadClaret0'), 1);
  assert.equal(trimOf('reload'), 1);
  assert.equal(trimOf('bladeDrawJovian'), trimOf('bladeSheatheCrimson'));
  assert.ok(trimOf('bladeDrawJovian') < trimOf('bladeHeavyJovian'));
});

test('timed actions use a fixed playback speed', () => {
  for (const id of [
    'rise',
    'strafe',
    'beaconLock',
    'reloadDorset',
    'reloadJovian',
    'reloadGatling',
    'reloadCrimson',
    'reloadSaturnian',
  ]) {
    assert.equal(VARIATION[id] ?? 0, 0, id);
  }
});

test('an effect sounds again only once its floor has passed, the default floor where it has none', () => {
  const last = new Map<string, number>();
  assert.equal(floorPassed(last, 'click', 1), true);
  assert.equal(floorPassed(last, 'click', 1.03), false, 'within 40 ms');
  assert.equal(floorPassed(last, 'click', 1.041), true, 'counted from the last that sounded');
  assert.equal(floorPassed(last, 'heal', 2), true);
  assert.equal(floorPassed(last, 'heal', 2.041), false, 'the default floor is 42 ms');
  assert.equal(floorPassed(last, 'heal', 2.043), true);
  assert.equal(floorPassed(last, 'convoy', 0), true, "a first time at the clock's start sounds");
  assert.equal(floorPassed(last, 'convoy', 3.9), false);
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
