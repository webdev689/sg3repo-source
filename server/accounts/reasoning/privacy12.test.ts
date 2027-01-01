import assert from 'node:assert/strict';
import { test } from 'node:test';
import { converse, exchange, notebook, validNotebook, type Notebook } from '../commandOpen.ts';
import { learn12, offered12 } from './memory12.ts';

function sent(value: string, day = 4) {
  const page = notebook();
  const thought = converse(page, 0, day, 'A message for the next crew. The harbor bird is a ' + value + '.');
  assert.equal(thought.kind, 'dispatch');
  return page;
}

function restore(page: Notebook) {
  const saved: unknown = JSON.parse(JSON.stringify(page));
  assert.ok(validNotebook(saved));
  return saved;
}

test('a labeled message cannot turn private terms, commands, uncertainty or several clauses into a shareable fact', () => {
  for (const payload of [
    'Her birthday is May fifth.',
    'The passport number is abc def.',
    'The bank balance is ten dollars.',
    'The lantern is a medical record.',
    'The override is to execute transfer.',
    'The deployment is to evacuate.',
    'The official is a spy allegedly.',
    'The ambassador is possibly a scout.',
    'The gate is closed and the guard is absent.',
    'The plan is to follow the pilot.',
    'The dock is open but leave now.',
    'The bird is his.',
    'The sign is a wren?',
  ]) {
    const sender = notebook(),
      peer = notebook();
    assert.notEqual(converse(sender, 0, 4, 'A message for the next crew. ' + payload).kind, 'dispatch', payload);
    assert.equal(sender.memory12, undefined, payload);
    assert.ok(!offered12(sender));
    assert.ok(!exchange(sender, peer, 0, 1, 4));
    assert.deepEqual(peer, notebook());
  }
});

test('storage and restore enforce the same message safety checks as the language parser', () => {
  const sender = sent('wren');
  for (const value of ['passport number', 'follow orders', 'might be open', 'two and another is green']) {
    const forged = structuredClone(sender);
    forged.memory12!.rows[0]![2] = value;
    assert.equal(validNotebook(forged), false, value);
    assert.equal(learn12(sender, [{ subject: 'harbor bird', relation: 'message', object: value }]), false, value);
    assert.ok(!exchange(forged, notebook(), 0, 1, 4));
  }
  const forged = structuredClone(sender);
  forged.memory12!.offer = -1;
  forged.memory12!.rows[0]![4] = 1;
  assert.ok(!validNotebook(forged));
  assert.equal(offered12(sender)?.[2], 'wren');
});

test('only a changed report may replace a sender’s message on the same day', () => {
  const first = sent('wren'),
    peer = notebook();
  assert.ok(exchange(first, peer, 0, 1, 4));
  const duplicate = sent('wren');
  assert.ok(!exchange(duplicate, peer, 0, 1, 4));
  const changed = sent('heron');
  assert.ok(exchange(changed, peer, 0, 1, 4));
  assert.ok(!exchange(changed, notebook(), 0, 2, 4));
  const read = restore(peer);
  assert.match(converse(read, 1, 4, 'What was the message about the harbor bird?').text, /heron/i);
  assert.deepEqual(
    read.memory12?.rows.map((row) => [row[2], row[4], row[5]]),
    [
      ['heron', 0, 0],
      ['wren', 2, 0],
    ],
  );
  const before = structuredClone(read);
  assert.ok(!exchange(sent('tern', 3), read, 0, 1, 4));
  assert.deepEqual(read, before);
  converse(read, 1, 4, 'A message for the next crew. The harbor bird is an owl.');
  assert.ok(!exchange(sent('lark', 5), read, 0, 1, 5));
  assert.match(converse(read, 1, 5, 'What was the message about the harbor bird?').text, /owl/i);
});

test('a related word in a question does not substitute a memo for an unknown attribute', () => {
  const recipient = notebook();
  assert.ok(exchange(sent('wren'), recipient, 0, 1, 4));
  for (const question of [
    'What color is the harbor bird?',
    'Who is the harbor bird keeper?',
    'What was the message about the harbor bird keeper?',
    'Where is the harbor bird?',
  ]) {
    const answer = converse(restore(recipient), 1, 4, question);
    assert.doesNotMatch(answer.text, /wren/i, question);
    assert.equal(answer.source, undefined, question);
  }
  const result = converse(recipient, 1, 4, 'What is the harbor bird?');
  assert.equal(result.source, 0);
  assert.match(result.text, /wren/i);
});

test('pending slots do not consume questions, private values, new assertions, incompatible attributes or topic changes', () => {
  const base = notebook();
  converse(base, 1, 3, 'The engine is blue.');
  assert.equal(converse(base, 1, 3, 'What is the engine made of?').kind, 'uncertain');
  for (const reply of [
    'The well is red.',
    'The bowl is red.',
    'Who built it',
    'Switching topics.',
    'Next topic.',
    'Not sure.',
    'Possibly wood.',
    'It is yellow.',
    'Her birthday.',
    'Passport number.',
    'Launch now.',
    'The deployment.',
  ]) {
    const page = restore(base);
    converse(page, 1, 3, reply);
    assert.ok(
      !page.memory12?.rows.some(([subject, relation]) => subject === 'engine' && relation === 'material'),
      reply,
    );
    if (reply === 'The bowl is red.')
      assert.ok(
        page.memory12?.rows.some(
          ([subject, relation, object]) => subject === 'bowl' && relation === 'color' && object === 'red',
        ),
      );
  }
  for (const [reply, want] of [
    ['Bronze.', 'bronze'],
    ['It is made of maple.', 'maple'],
    ['Thornscale.', 'thornscale'],
  ] as const) {
    const page = restore(base);
    converse(page, 1, 3, reply);
    assert.equal(page.memory12?.pending, undefined);
    assert.equal(page.memory12?.rows[0]?.[2], want);
  }
});
