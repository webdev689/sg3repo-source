import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hire, newRoster, pledge } from '../../../shared/crew/recruitRoster.ts';
import { crewKeys } from '../../../shared/crew/starfarer.ts';
import { watchMembers, type WatchReply } from '../platform/deckRoster.ts';
import { CrewBooks } from './crewBook.ts';
import { WatchReader } from './watchReader.ts';

const who = 'Sable';
const roster = () => pledge(newRoster(who), 'Dorset', 0, 100, { seed: 123, points: 0, kills: 0 });

test('a watch belongs to its commander, includes reserves and carries only identity and availability', () => {
  const crew = roster();
  crew.credits = 100000;
  for (let n = 0; n < 5; n++) hire(crew, crew.candidates[0]!, 'credits', 100);
  const duty = watchMembers(crew, who, 150);
  assert.equal(duty.length, 6);
  assert.equal(watchMembers(crew, 'Someone else', 150).length, 0);
  const [lead, second] = crew.soldiers;
  assert.deepEqual(duty[0], { id: lead!.id, seed: lead!.seed, call: lead!.call, faction: 'Dorset', wait: 0 });
  const unavailable = ['dead', 'candidate', 'retired'].map((status) => ({ ...lead, status }));
  const invalid = [
    { ...lead, owner: 'Others' },
    { ...lead, faction: 'Jovian' },
    { ...lead, recoveryUntil: NaN },
    { ...lead, recoveryUntil: -1 },
    { ...lead, recoveryUntil: 1.5 },
  ];
  const soldiers = [...unavailable, ...invalid, { ...second, recoveryUntil: 201 }, second];
  assert.deepEqual(watchMembers({ ...crew, soldiers }, who, 150), [{ ...duty[1], wait: 51 }]);
});

test('account replies reach the active watch only, a console refresh sees new recruits, leaving detaches', () => {
  const messages: WatchReply[] = [];
  const reader = new WatchReader((answer) => messages.push(answer));
  const books = new CrewBooks(() => assert.fail('Watching must not request a transaction'));
  const book = books.book({ alias: who, localCrew: false }, 1, () => {
    throw Error('Never use local crew for an account');
  });
  const read = { kind: 'readWatch', request: 2, commander: who, localCrew: false, slot: 1 } as const;
  reader.read(read, book);
  const crew = roster();
  const update = () => books.heard({ kind: 'crew', slot: 1, crew: JSON.stringify(crew), now: 150, refused: null });
  update();
  assert.deepEqual(
    messages.map((message) => message.members.length),
    [0, 1],
  );
  crew.credits = 100000;
  hire(crew, crew.candidates[0]!, 'credits', 150);
  update();
  assert.equal(messages.at(-1)?.members.length, 2);
  reader.read({ ...read, commander: null, request: 3 }, null);
  crew.credits++;
  update();
  reader.refresh();
  assert.equal(messages.length, 3);
});

test('only the active slot can update the watch, including a corrected account recovery clock', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 10000 });
  const answers: WatchReply[] = [];
  const reader = new WatchReader((answer) => answers.push(answer));
  const books = new CrewBooks(() => assert.fail('No order'));
  const book = books.book({ alias: who, localCrew: false }, 2, () => assert.fail('No local crew'));
  const crew = roster();
  crew.soldiers[0]!.recoveryUntil = 400;
  const reply = { kind: 'crew', slot: 2, crew: JSON.stringify(crew), now: 250, refused: null } as const;
  books.heard(reply);
  reader.read({ kind: 'readWatch', request: 4, commander: who, localCrew: false, slot: 2 }, book);
  books.heard({ ...reply, slot: 1, now: 300 });
  assert.equal(answers.length, 1);
  books.heard({ ...reply, now: 410 });
  books.heard({ ...reply, now: 460, crew: JSON.stringify({ ...crew, credits: 50 }) });
  assert.deepEqual(
    answers.map((answer) => answer.members[0]?.wait),
    [150, 0],
  );
  reader.close();
  reader.close();
  books.heard({ ...reply, crew: null });
  assert.equal(answers.length, 2);
});

test('local cross-tab changes are scoped by commander and slot, and a desk close catches same-tab hires', (t) => {
  const target = new EventTarget();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: target });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  });
  const fire = (key: string | null) => target.dispatchEvent(Object.assign(new Event('storage'), { key }));
  const answers: WatchReply[] = [];
  const reader = new WatchReader((answer) => answers.push(answer));
  const books = new CrewBooks(() => assert.fail('No accounts'));
  const crew = roster();
  crew.credits = 100000;
  let reads = 0;
  let stored: string | null = JSON.stringify(crew);
  const book = books.book({ alias: who, localCrew: true }, 1, () => ({
    getItem: () => {
      reads++;
      return stored;
    },
    setItem: () => assert.fail('No writes'),
  }));
  reader.read({ kind: 'readWatch', request: 1, commander: who, localCrew: true, slot: 1 }, book);
  const { primary } = crewKeys(who);
  fire(primary);
  fire('slot-2.' + crewKeys('Other').primary);
  assert.equal(reads, 1);
  hire(crew, crew.candidates[0]!, 'credits', 150);
  stored = JSON.stringify(crew);
  reader.refresh();
  fire('slot-2.' + primary);
  assert.equal(reads, 3);
  stored = null;
  fire(null);
  assert.deepEqual(
    answers.map((answer) => answer.members.length),
    [1, 2, 0],
  );
  reader.close();
  const closed = reads;
  fire('slot-2.' + primary);
  reader.refresh();
  assert.equal(reads, closed);
});
