import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { readChatFeed } from '../../shared/chat.ts';
import { PILOT_LIMIT, POPULATION, validPilot } from '../../shared/commanders.ts';
import { encodePlan } from '../../shared/commandPlan.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { causeBook } from './commandCause.ts';
import { mind8 } from './commandCognition.ts';
import { decide, teach } from './commandLearning.ts';
import { missionAsk } from './commandMissionAsk.ts';
import { identity, nameOf, pilotNames, vesselName } from './commandNames.ts';
import { converse, exchange, notebook, validNotebook } from './commandOpen.ts';
import { startWatch } from './commandPopulation.ts';
import { callsignOf, skeleton, usernameRefusal } from './names.ts';

test('the name and vessel of each founder survive expansion, and every new callsign is unique and addressable', () => {
  assert.equal(POPULATION, 500);
  assert.equal(PILOT_LIMIT, 1500);
  const founders = Array.from({ length: POPULATION }, (_unused, id) => [identity(id), vesselName(id)]);
  // Before the first expansion, including seed, role and pledge.
  assert.equal(
    createHash('sha256').update(JSON.stringify(founders)).digest('hex'),
    'c286c6e751b302618e3aac3170241e81662da13064acffe0d5f1fa956c6170cd',
  );
  const names = new Set<string>(),
    ships = new Set<string>();
  for (let id = 0; id < PILOT_LIMIT; id++) {
    const name = nameOf(id),
      ship = vesselName(id);
    names.add(skeleton(name));
    ships.add(ship);
    assert.ok(pilotNames.has(name.toLowerCase()), name);
    assert.equal(refusalForLine(foldedLine('@' + name)), null, name);
    assert.equal(refusalForLine(foldedLine(ship)), null, ship);
    assert.equal(missionAsk('Hey ' + name + ', what mission are we taking on?')?.topic, 'brief', name);
    if (id >= POPULATION) {
      assert.equal(usernameRefusal(name), null, name);
      assert.equal(callsignOf(name), name);
    }
  }
  assert.equal(names.size, PILOT_LIMIT);
  assert.equal(ships.size, PILOT_LIMIT);
  assert.equal(pilotNames.size, PILOT_LIMIT);
});

test('the ID boundary matches the radio, including four digit pilots and malformed aliases', () => {
  const read = (pilot: unknown) =>
    readChatFeed({
      self: 'Ben',
      scope: '2'.repeat(64),
      lines: [{ id: '12345678-1234-1234-1234-123456789abc', name: nameOf(1499), text: 'Hello.', at: 1, pilot }],
    });
  for (const pilot of ['p0', 'p499', 'p500', 'p999', 'p1000', 'p1499']) {
    assert.ok(validPilot(pilot));
    assert.equal(read(pilot)?.lines[0]?.pilot, pilot);
  }
  for (const pilot of [
    'p',
    'p00',
    'p01',
    'p0500',
    'p-1',
    'p1.5',
    'P1',
    'p500 ',
    'p1000\n',
    'p1500',
    'p9999',
    'p10000',
    null,
    1499,
  ]) {
    assert.equal(validPilot(pilot), false, String(pilot));
    assert.equal(read(pilot), null, String(pilot));
  }
});

test('four digit owners, lesson sources and private transfers survive a reload without aliasing a founder', () => {
  const source = PILOT_LIMIT - 1,
    id = source - 1;
  const record = startWatch()[0]!;
  const hour = 888;
  const report = { source, scene: 19, plan: encodePlan(63, 19, 5, 1), score: 42 };
  assert.ok(mind8.cognitionReport(id, record, hour, report));
  assert.equal(mind8.cognitionReport(id, record, hour, { ...report, source: PILOT_LIMIT }), false);
  const drill = { when: 'down', act: 'rescue', by: 'nearest', then: 'cover' } as const;
  teach(id, record, drill, hour);
  const revived = structuredClone(record);
  assert.equal(mind8.cognitionView(id, revived, hour).beliefs[0]?.source, source);
  assert.deepEqual(decide(id, revived, hour)?.drill, drill);
  assert.equal(causeBook(id).id, id);
  assert.throws(() => causeBook(PILOT_LIMIT));
  const book = notebook(),
    other = notebook();
  converse(book, source, 2, 'A ribbonwing is a glider. A glider can cross a canyon.');
  assert.ok(exchange(book, other, source, id, 2));
  assert.ok(validNotebook(JSON.parse(JSON.stringify(other))));
  assert.equal(other.pilot, id);
  assert.equal(book.pilot, source);
  const before = JSON.stringify(other);
  assert.equal(converse(other, id % POPULATION, 2, 'Forget everything').kind, 'unknown');
  assert.equal(JSON.stringify(other), before);
});
