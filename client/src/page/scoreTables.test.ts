import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  Contacts,
  EFFECT_RATE,
  floorPassed,
  interrupts,
  MOST_VOICES,
  VARIATION,
  victim,
  Wobble,
} from './scoreTables.ts';

test("the pitch's wobble comes from the reference's own generator, seeded 564074, the same every run", () => {
  const wobble = new Wobble();
  const drawn = Array.from({ length: 5 }, () => wobble.next());
  assert.deepEqual(
    drawn,
    [0.8443157526198775, 0.9141975743696094, 0.9535455468576401, 0.6374511863104999, 0.6719614577013999],
  );
});

test('each foot uses a different take across weapon changes and transitions between deck and dirt', () => {
  const contacts = new Contacts();
  assert.deepEqual(contacts.next('step', 'flats'), ['orbit.dust0', -0.12]);
  assert.deepEqual(contacts.next('gatling', 'flats'), ['orbit.breech0', 0]);
  assert.deepEqual(contacts.next('step', 'vault'), ['orbit.metal1', 0.12]);
  assert.deepEqual(contacts.next('magout', 'vault'), ['magout', 0]);
  assert.deepEqual(contacts.next('step', 'gallery'), ['orbit.metal3', -0.12]);
  const cycle = Array.from({ length: 6 }, () => contacts.next('step', 'flats'));
  assert.deepEqual(
    cycle.map(([name]) => name),
    [2, 1, 0, 2, 3, 0].map((take) => 'orbit.dust' + take),
  );
  assert.deepEqual(
    cycle.map(([, side]) => side),
    [0.12, -0.12, 0.12, -0.12, 0.12, -0.12],
  );
});

test('traversal uses shared recordings without advancing gait, consuming boosts or masking the next contact', () => {
  const contacts = new Contacts();
  const last = new Map<string, number>();
  assert.deepEqual(contacts.next('step', 'gallery'), ['orbit.metal0', -0.12]);
  assert.deepEqual(contacts.next('dash', 'gallery'), ['orbit.dash', 0]);
  for (const name of ['boot', 'landing', 'cloth', 'scrape']) {
    assert.equal(floorPassed(last, name, 1), true);
    assert.equal(floorPassed(last, name, 1.08), false);
    assert.equal(floorPassed(last, name, 1.3), true);
    assert.deepEqual(contacts.next(name, 'gallery'), [name, 0]);
    assert.deepEqual(contacts.next(name, 'flats'), [name, 0]);
  }
  assert.deepEqual(contacts.next('step', 'flats'), ['orbit.dust1', 0.12]);
  assert.deepEqual(contacts.next('dash', 'flats'), ['orbit.dash2', 0]);
});

test('rotary fire uses numbered breeches while impacts and boosts keep independent take counters', () => {
  const contacts = new Contacts();
  const names = ['skitterDown', 'fragHit', 'dash', 'flesh', 'rupture', 'ricochet'];
  for (const take of [0, 2, 1, 2, 0, 1, 0]) {
    assert.deepEqual(contacts.next('gatling', undefined), ['orbit.breech' + take, 0]);
    for (const name of names) {
      assert.deepEqual(contacts.next(name, 'vault'), ['orbit.' + name + (take || ''), 0]);
    }
  }
});

test('timed actions use a fixed playback speed and only split reloads receive a seating cue', () => {
  const contacts = new Contacts();
  assert.equal(EFFECT_RATE, 48_000);
  for (const gun of ['Jovian', 'Dorset', 'Gatling']) {
    assert.deepEqual(contacts.next('magout' + gun, 'gallery'), ['orbit.magout' + gun, 0]);
    assert.deepEqual(contacts.next('reload' + gun, 'gallery'), ['orbit.seat' + gun, 0]);
  }
  for (const gun of ['Crimson', 'Saturnian']) {
    assert.deepEqual(contacts.next('reload' + gun, 'gallery'), ['orbit.reload' + gun, 0]);
  }
  for (const id of [
    'rise',
    'strafe',
    'beaconLock',
    'reloadDorset',
    'reloadJovian',
    'reloadGatling',
    'reloadCrimson',
    'reloadSaturnian',
    'magoutDorset',
    'magoutJovian',
    'magoutGatling',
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
