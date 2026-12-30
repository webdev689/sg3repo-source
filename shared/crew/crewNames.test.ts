import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewOf } from './crewForTests.ts';
import { gunRecord } from './marketWeapon.ts';
import { factions } from './portrait.ts';
import { callKey, drawCall, recruitCalls } from './recruitIdentity.ts';
import { recruitFile } from './recruitSave.ts';
import { hire, newRoster, pledge, preview, redraw, refresh, startingKit, storeGun } from './recruitRoster.ts';
import { tradeCalls } from './serviceCalls.ts';
import { rollFind, storeFind } from './weaponFind.ts';
import { nameOfMark, weaponLabel, weaponMark } from './weaponNames.ts';

test('a full watch uses the last available plain call before adding a number', () => {
  const calls = new Set(recruitCalls.map(callKey));
  assert.equal(calls.size, recruitCalls.length);
  for (const call of Object.values(tradeCalls).flat()) assert.ok(calls.has(callKey(call)));
  calls.delete('stitch');
  assert.equal(drawCall('Deck 2', 'Medic', calls, 'Kai Fell'), 'Stitch');
  assert.match(drawCall('Deck 2', 'Medic', calls, 'Stitch Fell'), /-2$/);
  calls.add(callKey('STITCH'));
  assert.match(drawCall('Deck 2', 'Medic', calls, 'Kai Fell'), /-2$/);
});

test('a preview, pin, refresh, hire and workshop share the same callsign and weapon name', () => {
  for (const faction of factions) {
    const base = newRoster('cLoVeR');
    const board = preview(base, faction, 0);
    const crew = pledge(base, faction, 0, 0);
    const calls = board.candidates.map((one) => callKey(one.call));
    assert.ok(!calls.includes('clover'));
    assert.equal(new Set(calls).size, calls.length);
    const marks = board.candidates.map((one) => startingKit(one).nameMark);
    assert.equal(new Set(marks).size, marks.length);
    const person = crew.candidates[0]!;
    const before = board.candidates[0]!;
    crew.pinned = person.id;
    redraw(crew, 0);
    refresh(crew, 125);
    assert.deepEqual(
      crew.candidates.find((one) => one.id === person.id),
      before,
    );
    crew.credits = person.price;
    hire(crew, person, 'credits', 1);
    assert.equal(person.call, before.call);
    const gun = crew.guns.find((one) => one.id === person.weapon)!;
    assert.equal(gun.nameMark, marks[0]);
    const name = nameOfMark(marks[0]);
    assert.ok(name);
    assert.equal(gunRecord(gun)?.nickname, name);
    Object.assign(gun, { level: 20, plus: 10, xp: 0 });
    assert.equal(gunRecord(gun)?.nickname, name);
    assert.equal(person.signingMark, undefined);
  }
});

test('issued serials on older saves have a stable label without rewriting the save', () => {
  const crew = { ...newRoster('Keel'), faction: 'Jovian' as const };
  storeGun(crew, 3, 'Issued.');
  const gun = crew.guns[0]!;
  const expected = gunRecord(gun)?.nickname;
  assert.ok(expected);
  delete gun.nameMark;
  const before = JSON.stringify(gun);
  assert.equal(gunRecord(gun)?.nickname, expected);
  assert.equal(JSON.stringify(gun), before);
  assert.equal(nameOfMark(-1), undefined);
  assert.equal(nameOfMark(1000.5), undefined);
  assert.equal(nameOfMark('1000'), undefined);
  assert.equal(weaponLabel('Horizon', { nickname: '<invalid>' }), 'Horizon');
  assert.equal(weaponLabel('Horizon', { nickname: expected }), 'Horizon “' + expected + '”');
});

test('a case keeps its name when inspected, recovered and assigned a new serial', () => {
  for (const faction of factions) {
    const crew = { ...newRoster('Heron'), faction };
    for (let level = 0; level < 5; level++) {
      const id = 'case-' + level;
      const find = rollFind(crew, id, level);
      assert.ok(find.weapon.nickname);
      storeFind(crew, { id, place: 'Relay' }, level);
      const gun = crew.guns.at(-1)!;
      assert.notEqual(gun.id, id);
      assert.equal(gunRecord(gun)?.nickname, find.weapon.nickname);
    }
  }
});

test('marks have fixed meanings, with a deterministic alternative for a duplicate on the same board', () => {
  assert.equal(nameOfMark(1000), 'Back Pay');
  assert.equal(nameOfMark(30000), 'Black Rain');
  assert.equal(nameOfMark(30008), 'White Rain');
  const mark = weaponMark('Crimson', 0, 'lot', 'West');
  assert.equal(weaponMark('Crimson', 1, 'lot', 'West'), mark);
  const other = weaponMark('Crimson', 0, 'lot', 'West', new Set([mark]));
  assert.ok(nameOfMark(other));
  assert.notEqual(nameOfMark(other), nameOfMark(mark));
  assert.throws(() => weaponMark('Crimson', -1, 'field', 'West'), /model/);
});

test('a crew still reads after the version before this one hired from its board', () => {
  const { open, owner, crew, kept } = crewOf(2);
  const saved = crew();
  const [first] = saved.candidates;
  // That version did not know what a waiting recruit brings, so it left both on the soldier.
  const { arrivalFrame, signingMark } = first!;
  assert.ok(arrivalFrame !== undefined && signingMark !== undefined);
  Object.assign(saved.soldiers[1]!, { arrivalFrame, signingMark });
  for (const key of kept.keys()) kept.set(key, JSON.stringify(saved));
  const hired = recruitFile(open, owner.alias).crew!.soldiers[1]!;
  assert.ok(!('arrivalFrame' in hired) && !('signingMark' in hired));
});
