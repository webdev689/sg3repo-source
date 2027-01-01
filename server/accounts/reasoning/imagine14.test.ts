import assert from 'node:assert/strict';
import { test } from 'node:test';
import { converse, exchange, initiate, notebook, validNotebook, type Notebook } from '../commandOpen.ts';
import { cleanLine } from '../../../shared/chat.ts';
import { imagine14, validImagination } from './imagine14.ts';

function say(book: Notebook, line: string, day = 1) {
  const answer = converse(book, 227, day, line);
  assert.equal(cleanLine(answer.text), answer.text);
  assert.ok(validNotebook(book), line);
  return answer.text;
}
function restore(book: Notebook) {
  const saved = JSON.stringify(book);
  assert.ok(saved.length <= 16000);
  const loaded: unknown = JSON.parse(saved);
  assert.ok(validNotebook(loaded));
  return loaded;
}
test('rehearse a cascade, compare alternatives, search independent inputs and test the proposal without learning it', () => {
  const book = notebook();
  say(book, 'The pump needs a relay. The relay needs power or backup.');
  say(book, 'Power is on. Backup is off.');
  const base = structuredClone(book.mechanisms);
  assert.match(say(book, 'Imagine power fails, then backup comes online. Would the pump work?'), /pump would be on/i);
  assert.match(say(book, 'Then cut backup.'), /pump would be off/i);
  const copy = restore(book);
  assert.match(say(copy, 'What if backup worked instead?'), /pump would be on/i);
  assert.match(say(copy, 'Compare the two.'), /off.*on/i);
  assert.match(say(copy, 'Why?'), /backup on.*relay needs.*pump needs/i);
  assert.match(say(copy, 'Switch to the other branch.'), /pump would be off/i);
  const before = structuredClone(copy.imagination?.steps);
  assert.match(say(copy, 'How could we restore the pump?'), /tested (power|backup) on/i);
  assert.deepEqual(copy.imagination?.steps, before);
  assert.match(say(copy, 'Try it.'), /pump would be on/i);
  assert.match(say(copy, 'Undo the last step.'), /pump would be off/i);
  assert.match(say(copy, 'In reality, is the pump on?'), /pump would be on/i);
  assert.deepEqual(copy.mechanisms, base);
  assert.equal(initiate(copy, 227, 2), undefined);
  assert.equal(exchange(copy, notebook(), 227, 5, 1), false);
  say(copy, 'Back to reality.');
  assert.equal(copy.imagination, undefined);
  assert.deepEqual(copy.mechanisms, base);
});
test('remove a past move, follow nested custody, and query the original scene independently', () => {
  const book = notebook();
  say(book, 'The coin is in a box. The box is on the desk.');
  say(book, 'Mira moved the box to the locker.');
  const events = structuredClone(book.extra11?.world.events);
  assert.match(say(book, 'Where would the coin be if Mira never moved the box?'), /box.*desk/);
  assert.match(say(book, 'Why?'), /skipped.*box/);
  const copy = restore(book);
  assert.match(say(copy, 'Then Mira gives the box to Lea.'), /with Lea/);
  assert.match(say(copy, 'Then Lea walks to the garden. Where would the coin be?'), /box.*Lea.*garden/);
  assert.match(say(copy, 'Who would have the box?'), /Lea has/);
  assert.match(say(copy, 'In reality, where is the coin?'), /box.*locker/);
  assert.deepEqual(copy.extra11?.world.events, events);
  assert.ok(copy.imagination?.prior);
  assert.match(say(copy, 'Where is the coin?'), /box.*locker/);
  assert.equal(copy.imagination, undefined);
});
test('a hypothetical category inherits a learned ability and admits a local exception', () => {
  const book = notebook();
  say(book, 'A finch is a bird. A bird can fly.');
  const memory = structuredClone(book.memory12);
  assert.match(say(book, 'Imagine a zeno is a finch. Could it fly?'), /zeno can fly/i);
  say(book, 'Then the zeno cannot fly.');
  assert.match(say(book, 'Could it fly?'), /zeno cannot fly/i);
  say(book, 'What if the zeno can fly instead?');
  assert.match(say(book, 'Compare them.'), /cannot fly.*can fly/i);
  assert.deepEqual(book.memory12, memory);
  assert.doesNotMatch(JSON.stringify(book.facts), /zeno/);
  const peer = notebook();
  exchange(book, peer, 227, 82, 1);
  assert.doesNotMatch(JSON.stringify(peer), /zeno/);
  say(book, 'Forget everything.');
  assert.deepEqual(book, { ...notebook(), pilot: 227, day: 1 });
});
test('a missing blocker, an unknown outcome and a loop never manufacture an observation', () => {
  const book = notebook();
  say(book, 'A leak triggers flooding. A barrier prevents flooding.');
  assert.match(say(book, 'Suppose a leak happens.'), /can’t tell.*barrier/i);
  assert.match(say(book, 'Then the barrier is offline.'), /flooding would follow/i);
  assert.match(say(book, 'What if the barrier is active instead?'), /flooding would be blocked/i);
  assert.match(say(book, 'Would the engine work?'), /no independent reading/i);
  say(book, 'Drop the scenario.');
  assert.match(say(book, 'Imagine a bell needs a cable. The cable needs a bell. Would the bell work?'), /independent/);
  assert.doesNotMatch(JSON.stringify(book.mechanisms), /bell|cable/);
});
test('a failed step rolls back the whole branch and the scratchpad rejects malformed, stale and sensitive inputs', () => {
  const book = notebook();
  say(book, 'The lamp needs a cell.');
  assert.equal(converse(book, 227, 1, 'Would the lamp work if the cell failed?').kind, 'mechanism');
  assert.match(say(book, 'Then restore the cell.'), /lamp would be on/i);
  const frozen = structuredClone(book);
  assert.equal(imagine14(book, 228, 1, 'Then the cell fails.'), undefined);
  assert.equal(imagine14(book, 227, 0, 'Then the cell fails.'), undefined);
  assert.equal(imagine14(book, 227, 4, 'Then the cell fails.'), undefined);
  imagine14(book, 227, 1, 'Then the cell fails. Then nothing whatsoever.');
  imagine14(book, 227, 1, 'Imagine the squad earns a reward.');
  imagine14(book, 227, 1, 'Imagine my password is flamingo.');
  assert.deepEqual(book, frozen);
  const pad = book.imagination!;
  for (const patch of [
    { day: 2 },
    { excess: 1 },
    { focus: ['status', 'password', ''] },
    { steps: [['move', []]] },
    { prior: [['set', [['light', 1]]]] },
    { steps: [['assume', 'lamp', 'message', 'hidden', false]] },
    { steps: Array.from({ length: 9 }, () => pad.steps[0]) },
    {
      proposal: [
        ['wire', true],
        ['wire', false],
      ],
    },
  ]) {
    assert.equal(validImagination({ ...pad, ...patch }, 1), false);
    assert.equal(validNotebook({ ...book, imagination: { ...pad, ...patch } }), false);
  }
});
test('dropping a legacy scenario clears its pins before and after a branch', () => {
  for (const adopt of [true, false]) {
    const page = notebook();
    say(page, 'The crane needs electricity.');
    say(page, 'Electricity is on.');
    const original = structuredClone(page.mechanisms?.rows);
    say(page, 'Would the crane work if electricity failed?');
    assert.ok(page.mechanisms?.pins);
    if (adopt) say(page, 'Then restore electricity.');
    const copy = restore(page);
    assert.match(say(copy, 'Back to reality.'), /dropped/);
    assert.equal(copy.mechanisms?.pins, undefined);
    assert.equal(copy.imagination, undefined);
    say(copy, 'Then restore electricity.');
    assert.equal(copy.imagination, undefined);
    assert.deepEqual(copy.mechanisms?.rows, original);
  }
});
test('a proposal survives the player checking its reasoning, but disappears after a new assumption', () => {
  const page = notebook();
  say(page, 'The crane needs electricity.');
  say(page, 'Electricity is on.');
  say(page, 'Imagine electricity fails. Would the crane work?');
  say(page, 'How could we restore the crane?');
  say(page, 'What did we assume?');
  say(page, 'Why?');
  const copy = restore(page);
  assert.match(say(copy, 'Try it.'), /crane would be on/i);
  say(page, 'Then the cell is on.');
  assert.equal(page.imagination?.proposal, undefined);
});
test('a scenario speaks of its things with their articles, and its reasons survive a real date', () => {
  const book = notebook();
  say(book, 'The reactor needs a coil.', 21000);
  say(book, 'The coil is offline.', 21000);
  assert.match(say(book, 'Imagine the fan fails. What happens to the reactor?', 21001), /The reactor would be off/);
  assert.equal(
    say(book, 'Why?', 21001),
    'In this scenario, the reactor needs the coil. You reported the coil off yesterday.',
  );
  assert.match(say(notebook(), 'What if the birds could talk?'), /A bird can talk/);
  assert.match(say(notebook(), 'What if Mara could fly?'), /(?<!A )Mara can fly/);
});
