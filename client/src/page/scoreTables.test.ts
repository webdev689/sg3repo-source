import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ART } from '../platform/art.ts';
import { MUSIC, ROOMS, SOUNDS, soundOf, takesOf } from '../platform/soundSheet.ts';
import { Contacts, floorPassed, interrupts, MOST_VOICES, Takes, victim, Wobble } from './scoreTables.ts';

test("the pitch's wobble comes from the reference's own generator, seeded 564074, the same every run", () => {
  const wobble = new Wobble();
  const drawn = Array.from({ length: 5 }, () => wobble.next());
  assert.deepEqual(
    drawn,
    [0.8443157526198775, 0.9141975743696094, 0.9535455468576401, 0.6374511863104999, 0.6719614577013999],
  );
});

test('each foot alternates sides on deck and dirt, and only a sound with one of its own is another outside', () => {
  const contacts = new Contacts();
  assert.deepEqual(contacts.next('step', 'flats'), ['step.flats', -0.16]);
  assert.deepEqual(contacts.next('gatling', 'flats'), ['gatling', 0]);
  assert.deepEqual(contacts.next('step', 'vault'), ['step', 0.16]);
  for (const name of ['boot', 'landing', 'cloth', 'scrape']) assert.deepEqual(contacts.next(name, 'flats'), [name, 0]);
  assert.deepEqual(contacts.next('foe.soldierStep', 'flats'), ['foe.soldierStep.flats', 0]);
  assert.deepEqual(contacts.next('step', 'gallery'), ['step', -0.16]);
});

test("a fitted gun's two frames share its line of the sheet, and a blade's makers theirs", () => {
  assert.equal(soundOf('reloadHorizon0'), SOUNDS['reloadHorizon']);
  assert.equal(soundOf('reloadHorizon1'), SOUNDS['reloadHorizon']);
  assert.equal(soundOf('reloadCrimson'), SOUNDS['reloadCrimson'], 'a starter is no blade');
  assert.equal(soundOf('bladeDrawJovian'), SOUNDS['bladeDraw']);
  assert.equal(soundOf('doorHit1'), SOUNDS['doorHit1'], 'nor is a number of its own a frame');
  assert.equal(soundOf('constructor').recording, undefined);
});

test('timed actions use a fixed playback speed', () => {
  for (const id of ['rise', 'strafe', 'beaconLock', ...Object.keys(SOUNDS).filter((name) => name.startsWith('reload'))])
    assert.equal(soundOf(id).stray, undefined, id);
});

test('each cue plays in a room of the sheet, and each sound is cut only by sounds of it', () => {
  for (const [name, { room, piece, level, plays, mood, standIn }] of Object.entries(MUSIC)) {
    assert.ok(ROOMS[room], name);
    // A planet's own music is made as it plays, and has a piece of the album's to stand in for it.
    if (mood) {
      assert.ok(!piece && MUSIC[standIn!]?.piece, name);
      continue;
    }
    // It plays a piece the art holds, or says why it plays none.
    assert.ok(plays ? !piece : level !== undefined && Object.hasOwn(ART, piece ?? ''), name);
  }
  const names = Object.keys(SOUNDS);
  for (const [name, { stoppedBy = [] }] of Object.entries(SOUNDS))
    for (const cut of stoppedBy)
      assert.ok(
        cut.endsWith('*') ? names.some((each) => each.startsWith(cut.slice(0, -1))) : cut in SOUNDS,
        `${name}: ${cut}`,
      );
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

test('a sound of several takes plays each once a round, and none twice running', () => {
  const names = takesOf({ recording: 'husk', takes: [0, 1, -1, 0] });
  assert.deepEqual(names, ['husk', 'husk.2', 'husk.3', 'husk.4']);
  const takes = new Takes();
  const played = Array.from({ length: 40 }, () => takes.next('husk', names));
  for (let from = 0; from < 40; from += 4) assert.equal(new Set(played.slice(from, from + 4)).size, 4);
  assert.ok(played.every((take, index) => take !== played[index - 1]));
  assert.notDeepEqual(played.slice(0, 4), played.slice(4, 8), 'in another order');
  assert.equal(takes.next('step', takesOf({ recording: 'step' })), 'step');
  assert.equal(takes.next('shot', takesOf({})), undefined);
});
