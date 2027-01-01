import assert from 'node:assert/strict';
import { test } from 'node:test';
import { converse, notebook, validNotebook } from './commandOpen.ts';
import { discuss, mechanism } from './commandMechanism.ts';
import { cleanLine } from '../../shared/chat.ts';

test('requirements, alternative routes and sufficient triggers support different conclusions', () => {
  const graph = mechanism();
  const ask = (line: string) => discuss(graph, 19, 3, line)!;
  ask('Thruster needs fuel.');
  ask('Thruster needs either battery or cable.');
  assert.match(ask('Does fuel guarantee the thruster will run?'), /No guarantee/);
  assert.match(ask('Is cable necessary for the thruster?'), /battery/);
  assert.match(ask('Is fuel necessary for the thruster?'), /requirement/);
  assert.match(ask('Does the thruster prove fuel?'), /requires fuel/);
  ask('Spark triggers thruster.');
  assert.match(ask('Does spark guarantee thruster?'), /other conditions/);
  ask('Signal triggers beacon.');
  assert.match(ask('Is signal enough for beacon?'), /by itself triggers beacon/);
  assert.match(ask('Does beacon prove signal?'), /only possible cause/);
  ask('Relay triggers beacon.');
  assert.match(ask('Does beacon prove signal?'), /also listed relay/);
});

test('separating two candidate causes asks for a distinguishing input and never edits the reports', () => {
  const book = notebook();
  const ask = (line: string) => converse(book, 47, 200, line);
  ask('A and B cause a flash.');
  ask('A and C cause a flash.');
  const saved = JSON.stringify(book.mechanisms);
  const unknown = ask('How can I tell what caused the flash?');
  assert.equal(unknown.kind, 'mechanism');
  assert.match(unknown.text, /Check b\./);
  assert.match(unknown.text, /a and c/);
  assert.equal(saved, JSON.stringify(book.mechanisms));
  ask('B is off.');
  assert.match(ask('What could explain the flash?').text, /One recorded possibility is a and c/);
  ask('C is off.');
  assert.match(ask('What could explain the flash?').text, /ruled out/);
  assert.ok(validNotebook(book));
});

test('analytical replies use only unambiguous existing links and never take authority over a plan', () => {
  const graph = mechanism();
  const ask = (line: string) => discuss(graph, 90, 2, line)!;
  ask('Red engine requires a key.');
  ask('Blue engine requires a switch.');
  assert.match(ask('Is a key enough for the engine?'), /full names/);
  assert.match(ask('What should I check for blue engine?'), /no recorded trigger/);
  ask('Smoke is linked to heat.');
  assert.match(ask('Does heat prove smoke?'), /can’t infer/);
  const saved = JSON.stringify(graph);
  assert.ok(cleanLine(ask('What else could explain heat?')));
  assert.equal(discuss(graph, 21, 3, 'Does heat prove smoke?'), undefined);
  assert.equal(discuss(graph, 90, 1, 'Does heat prove smoke?'), undefined);
  assert.equal(JSON.stringify(graph), saved);
});

test('a guarantee question can refer back to a single known requirement, never to a guessed one', () => {
  const book = mechanism();
  const tell = (line: string) => discuss(book, 97, 5, line)!;
  tell('A charged cell is required to start the rover.');
  assert.match(tell('Does that guarantee the rover will run?'), /No guarantee/);
  tell('The rover needs a driver.');
  assert.match(tell('Does that guarantee the rover will run?'), /Which condition/);
  assert.match(discuss(book, 97, 19, 'Does that guarantee the rover will run?')!, /full names/);
});
