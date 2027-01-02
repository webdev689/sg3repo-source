// What the radio has loaded becomes the commander who talks, with nothing added, and nobody the player silenced.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pilot, type RecordOfService } from '../commandPopulation.ts';
import { nameOf } from '../commandNames.ts';
import { listenerOf, selfOf } from './selfOf.ts';
import { fleet } from './selfForTests.ts';

const { records, now } = fleet();
const lifeOf = (index: number, more: Partial<Parameters<typeof selfOf>[0]> = {}) => {
  const record = records[index]!;
  return selfOf({ pilot: pilot(index, record, now), record, crew: record.hold?.crew, contacts: [], now, ...more });
};
const all = (pick: (record: RecordOfService) => unknown) =>
  records.flatMap((record, index) => (pick(record) ? [index] : []));

test('the crew, the dead and the flights are the ones in the vessel', () => {
  const lost = all((record) => record.hold?.crew.memorial.length);
  assert.ok(lost.length > 10, `${lost.length} commanders have lost somebody`);
  for (const index of lost) {
    const { crew } = records[index]!.hold!;
    const life = lifeOf(index);
    assert.deepEqual(life.lost.map(({ name }) => name).toSorted(), crew.memorial.map(({ call }) => call).toSorted());
    const aboard = new Set(crew.soldiers.map(({ call }) => call));
    for (const { name } of life.crew) assert.ok(aboard.has(name), `${name} is aboard`);
    assert.ok(life.flights.length <= 12);
    assert.ok(life.flights.every(({ at }) => at <= now));
  }
});

test('the newest flight comes where a talk looks for it', () => {
  const index = all((record) => (record.hold?.crew.reports?.length ?? 0) > 2)[0]!;
  const times = lifeOf(index).flights.map((flight) => flight.at);
  assert.ok(
    times.every((time, index) => index === 0 || time <= times[index - 1]!),
    'newest first',
  );
});

test('a commander the player muted or blocked is never named', () => {
  let silenced = 0;
  for (const [index] of records.entries()) {
    const open = lifeOf(index);
    for (const name of [...open.friends, ...open.rivals.map((rival) => rival.name), open.mentor]) {
      // A soldier may have a commander's callsign, and is somebody else.
      if (!name || open.crew.some((soldier) => soldier.name === name)) continue;
      const id = records.findIndex((_record, other) => nameOf(other) === name);
      const contact = { id: `p${id}`, bond: 'blocked' as const, muted: false };
      const life = lifeOf(index, { contacts: [contact] });
      // A ship may share a word with somebody: the Silent Shore is not Shore.
      const found = JSON.stringify({ ...life, ship: '' }).match(new RegExp(`(?<!\\w)${name}(?!\\w)`));
      assert.equal(found, null, `${name} was blocked and is in the life of ${life.name}`);
      const muted = lifeOf(index, { contacts: [{ ...contact, bond: 'none', muted: true }] });
      assert.ok(!JSON.stringify(muted).includes(`"${name}"`));
      silenced++;
    }
  }
  assert.ok(silenced > 50, `${silenced} names were silenced`);
});

test('without the vessel they still know who they are, and say that the book was not read', () => {
  const index = all((record) => record.hold?.crew.memorial.length)[0]!;
  const life = lifeOf(index, { crew: undefined });
  assert.equal(life.unread, true);
  assert.equal(life.name, lifeOf(index).name);
  assert.equal(life.ship, lifeOf(index).ship);
});

test('a player nobody has flown with is new to them', () => {
  const listener = listenerOf('Juno', 'Crimson', undefined);
  assert.equal(listener.name, 'Juno');
  assert.equal(listener.flown, 0);
  assert.deepEqual(listener.notes, []);
});
