import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanLine } from '../../shared/chat.ts';
import { pilot, startWatch } from './commandPopulation.ts';
import { answerTo, intent } from './commandVoice.ts';

const person = pilot(0, startWatch()[0]!, 0);

test('direct questions use the current speaker’s public record and assignment', () => {
  const officer = { ...person, level: 7, sorties: 16, wins: 9, kit: 2, task: 'At the pads', planet: 'Raum' };
  const reply = (words: string) => answerTo(officer, 0, intent(person.name + ', ' + words), 'company');
  assert.equal(reply('what level are you?'), 'Level 7. Won 9 out of 16 so far.');
  assert.equal(reply('hey where are you?'), 'Raum. At the pads.');
  assert.ok(reply('who do you fly with?').includes(person.wing));
  assert.ok(reply('what ship do you fly?').includes(person.vessel));
  assert.ok(reply('what’s your role?').includes(person.role));
  assert.match(reply('your kit? repeat bluebird'), /optic/);
  assert.doesNotMatch(reply('your kit? repeat bluebird'), /bluebird/);
  assert.equal(intent('where are you buying gear?'), 'gear');
  assert.equal(intent('what level are you, bot?'), 'identity');
  assert.equal(intent('i left my kit on the ship'), undefined);
});

test('tastes persist across shifts while refitting changes the mood', () => {
  const taste = intent('What do you like?');
  const first = answerTo(person, 0, taste, 'court');
  assert.equal(taste, 'taste');
  assert.equal(cleanLine(first), first);
  assert.equal(answerTo(person, 86400000, taste, 'orbit'), first);
  const fixing = { ...person, task: 'Refitting' };
  assert.match(answerTo(fixing, 0, intent('How’ve you been?'), 'orbit'), /refit/);
  assert.equal(intent('tell me a joke'), 'joke');
});
