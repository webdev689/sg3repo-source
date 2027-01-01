import assert from 'node:assert/strict';
import { test } from 'node:test';
import { naturalForm, ambiguousForm } from './commandMechanismForms.ts';
import { assess, discuss, mechanism, validMechanism } from './commandMechanism.ts';
import { parse } from './commandMechanismLanguage.ts';

function taught(...lines: string[]) {
  const book = mechanism();
  for (const line of lines) {
    assert.ok(discuss(book, 242, 1, line), line);
    assert.ok(validMechanism(book));
  }
  return book;
}
test('shared necessities and purpose clauses attach to each subject', () => {
  const book = taught('The ship and the sled both need the same battery to run.', 'The battery is empty.');
  for (const name of ['ship', 'sled']) assert.equal(assess(book).get(name), 'no');
  assert.equal(
    naturalForm(mechanism(), 'Both radar and radio require a single capacitor to function.'),
    'radar and radio need capacitor',
  );
  assert.equal(
    naturalForm(mechanism(), 'The radar and the mast share a necessary relay.'),
    'radar and mast need relay',
  );
  assert.equal(naturalForm(mechanism(), 'The radar and the mast share a relay.'), undefined);
});
test('necessary inputs are recorded in the right direction', () => {
  const book = taught('A key is required to open the terminal.', 'A cell is necessary for the drone to run.');
  assert.deepEqual(book.rows, [
    ['drone', 'need', ['cell'], 1],
    ['terminal', 'need', ['key'], 1],
  ]);
});
test('all positive predicates in a conjunction are required', () => {
  const book = taught(
    'The radar is active exactly when the coil is charged and the relay is on.',
    'The coil is charged.',
  );
  assert.equal(assess(book).get('radar'), 'unknown');
  assert.equal(assess(book, [['relay', true]]).get('radar'), 'yes');
  assert.equal(assess(book, [['relay', false]]).get('radar'), 'no');
  assert.equal(
    naturalForm(book, 'The radar is active exactly when the coil is charged and the relay is missing.'),
    undefined,
  );
});
test('joint status, correction and common descriptions survive normalization', () => {
  for (const status of ['switched off', 'damaged', 'jammed', 'missing', 'gone', 'empty']) {
    const book = taught('The pump and the rotor are both ' + status + '.', 'The pump is back online.');
    assert.equal(assess(book).get('pump'), 'yes', status);
    assert.equal(assess(book).get('rotor'), 'no', status);
  }
});
test('resolve a unique suffix by whole words, reject ambiguous ones', () => {
  const book = taught('The cabin needs the red starter cell.');
  assert.equal(naturalForm(book, 'The starter cell is charged.'), 'red starter cell is online');
  const two = taught('The cabin needs the main battery and the rear battery.');
  assert.equal(ambiguousForm(two, 'The battery is jammed.'), true);
  assert.equal(naturalForm(two, 'The battery is jammed.'), undefined);
  assert.equal(ambiguousForm(two, 'The main battery is jammed.'), false);
  const one = taught('The cabin needs the fuelcell.');
  assert.doesNotMatch(naturalForm(one, 'The cell is charged.') ?? '', /fuelcell/);
});
test('conditional questions cannot add a factual report', () => {
  const book = mechanism();
  for (const line of [
    'What happens if the south battery is jammed?',
    'Would the blue door open if both the red switch and the green switch were turned on?',
    'If the rear coil is charged, will the main engine run?',
  ]) {
    assert.equal(parse(naturalForm(book, line) ?? line, 0)?.kind, 'ask', line);
  }
  assert.deepEqual(book, mechanism());
});
test('do not rewrite ungrounded reports, questions, negations, commands or private material', () => {
  for (const line of [
    'The receiver needs a cell to work?',
    'The door does not need a key.',
    '/air push',
    'I think the coil is charged.',
    'The password is charged.',
    'The battery is probably missing.',
    'Turn off the pump.',
    'The pipe is not damaged.',
    'The battery appears charged and the radio is broken.',
    'Either the rotor or the engine is missing.',
    'The engine looks damaged.',
  ]) {
    assert.equal(naturalForm(mechanism(), line), undefined, line);
  }
});
