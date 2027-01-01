import assert from 'node:assert/strict';
import { test } from 'node:test';
import { converse, exchange, notebook, validNotebook } from '../commandOpen.ts';
import { facts12 } from './memory12.ts';

function conversation(pilot = 277) {
  let book = notebook();
  function say(line: string, day = book.day || 23) {
    const reply = converse(book, pilot, day, line);
    const restored: unknown = JSON.parse(JSON.stringify(book));
    assert.ok(validNotebook(restored), line);
    assert.ok(JSON.stringify(book).length <= 16000, line);
    assert.ok(reply.text.length > 0, line);
    book = restored;
    return reply;
  }
  return {
    say,
    get book() {
      return book;
    },
  };
}

test('ordinary names and corrections remain personal until there is a separate handoff', () => {
  const trial = conversation();
  trial.say('Our ferry is named Helio.');
  trial.say('Actually, its name is Brisk.');
  assert.match(trial.say('What is the ferry called?').text, /brisk/i);
  assert.equal(exchange(trial.book, notebook(), 277, 20, 23), false);
  trial.say('I brought my dog along. Her name is Ivy.');
  assert.match(trial.say('What is the hound named?').text, /ivy/i);
  assert.equal(exchange(trial.book, notebook(), 277, 20, 23), false);
  trial.say('Forget the name of the dog.');
  assert.doesNotMatch(JSON.stringify(trial.book), /ivy/i);
  assert.match(trial.say('What is my ride called?').text, /brisk/i);
  trial.say('Forget the ferry.');
  assert.doesNotMatch(JSON.stringify(trial.book), /helio|brisk/i);
});

test('role and character names stay in the play frame and the actual role survives the story', () => {
  const trial = conversation(51);
  trial.say('Our frigate is named Winter.');
  trial.say('Pretend our frigate is named Summer in a story.');
  assert.match(trial.say('What is it called in the story?').text, /summer/i);
  assert.doesNotMatch(JSON.stringify(facts12(trial.book)), /summer/);
  assert.match(trial.say('What is the frigate really named?').text, /winter/i);
  trial.say('I am the mechanic.');
  trial.say('Imagine I am a carpenter.');
  assert.match(trial.say('What is my role in the game?').text, /carpenter/i);
  assert.doesNotMatch(JSON.stringify(facts12(trial.book)), /carpenter/);
  trial.say('End our game.');
  assert.match(trial.say('What is my actual role?').text, /mechanic/i);
  assert.ok(!trial.book.extra11?.play.actor);
});

test('ownership and location corrections respect unrelated current items', () => {
  const trial = conversation();
  trial.say('Oona stores their compass in the cabin.');
  trial.say('I keep mine in the lab.');
  assert.match(trial.say('Where does Oona keep the compass?').text, /cabin/i);
  assert.match(trial.say('Where is the compass?').text, /lab/i);
  trial.say('Forget the compass.');
  assert.doesNotMatch(JSON.stringify(trial.book), /cabin|lab|compass/i);
  trial.say('The chalk is in the case.');
  trial.say('The ink is in the drawer.');
  trial.say('Correction. The chalk’s under the crate.');
  assert.match(trial.say('Where is the chalk now?').text, /crate/i);
  assert.match(trial.say('Where is the ink?').text, /drawer/i);
  assert.match(trial.say('Where was the chalk before?').text, /case/i);
});

test('select between parallel paths and pairs of objects, clarify an ambiguous third', () => {
  const trial = conversation();
  trial.say('The high road passes through Elkin.');
  trial.say('The low road leads via Dunwick.');
  assert.match(trial.say('Which place are we going through?').text, /which/i);
  trial.say("We'll take the higher road.");
  assert.match(trial.say('Which town are we passing through?').text, /elkin/i);
  trial.say('The purple bin contains a flask.');
  trial.say('The yellow bin has a key inside.');
  assert.match(trial.say('Skip the purple one. What is inside the other bin?').text, /key/i);
  trial.say('The pink bin contains an envelope.');
  assert.match(trial.say('Skip the purple one. What is inside the other bin?').text, /which/i);
});

test('correction of a role and a subsequent visit use explicit evidence, not the most recent name', () => {
  const trial = conversation();
  trial.say('Sorin is the pilot.');
  trial.say('Sorin is the engineer and Alma is the pilot.');
  trial.say('I talked to the pilot.');
  trial.say('The cook is called Bea.');
  assert.match(trial.say('Who did I talk to? Just the name.').text, /alma/i);
  assert.match(trial.say('What is the engineer’s current name?').text, /sorin/i);
  trial.say('Forget the pilot.');
  assert.doesNotMatch(JSON.stringify(trial.book), /alma/i);
  assert.match(trial.say("What is the cook's name?").text, /bea/i);
});

test('time, uncertainty and a suggested wrong value do not displace direct evidence', () => {
  const trial = conversation();
  trial.say('We are berthed at Roselane.');
  trial.say('If we sailed tonight we could go to Darkridge.');
  assert.match(trial.say('Where are we moored?').text, /roselane/i);
  trial.say('I am carrying salt.');
  trial.say("Maybe we're carrying pepper.");
  assert.match(trial.say('What is our cargo?').text, /salt/i);
  trial.say('We purchased a basket of pears.');
  trial.say('I wish we purchased a basket of grapes.');
  assert.match(trial.say('What did we buy?', 24).text, /pears/i);
  trial.say('My favorite snack is cheese.');
  trial.say("Correction, it's peanuts.");
  assert.match(trial.say('Is cheese my current favorite snack?').text, /peanuts/i);
  assert.match(trial.say('What is my favorite snack?').text, /peanuts/i);
  assert.doesNotMatch(trial.say('What is my favorite snack?').text, /cheese/i);
});

test('different quantities, safe travel details and stowed objects survive reloads without replaying authority', () => {
  const trial = conversation();
  trial.say('There are nine sailors on our team.');
  trial.say('Suppose there were thirty instead.');
  assert.match(trial.say('What is the crew size?').text, /nine/i);
  trial.say('We have three backup radios.');
  trial.say("It's five radios, sorry.");
  assert.match(trial.say('How many backup radios?').text, /five/i);
  trial.say('I stowed the reserve batteries behind the toolbox.');
  assert.match(trial.say('Where are the reserves?').text, /toolbox/i);
  trial.say('We are heading to Bromley after lunch.');
  assert.match(trial.say('Where are we going?', 30).text, /bromley/i);
  trial.say('My password is sierra. We are heading to Chime.');
  assert.doesNotMatch(JSON.stringify(trial.book), /sierra|chime/i);
  trial.say('We have six mission rewards.');
  assert.ok(!facts12(trial.book).some((row) => row.relation === 'count' && row.object === 'six'));
});

test('an old memo is retired on correction, and a new name needs fresh permission', () => {
  const trial = conversation(27);
  trial.say('The cutter is called Jade.');
  assert.equal(trial.say("Please tell the next pilot the cutter's name.").kind, 'dispatch');
  trial.say('Correction. Its name is Garnet.');
  assert.match(trial.say('What is the cutter called?').text, /garnet/i);
  assert.doesNotMatch(trial.say('Any messages?').text, /jade|garnet/i);
  assert.equal(exchange(trial.book, notebook(), 27, 98, 23), false);
  trial.say("Forget the cutter's name.");
  assert.doesNotMatch(JSON.stringify(trial.book), /jade|garnet/i);
});

test('a later account of yesterday stays separate from current cargo and preference corrections', () => {
  const trial = conversation();
  trial.say('We are hauling steel.');
  trial.say('Yesterday we carried copper.');
  assert.match(trial.say('What did we haul yesterday?').text, /copper/i);
  assert.match(trial.say('What are we hauling?').text, /steel/i);
  trial.say('My preferred snack is toast.');
  trial.say('My favorite snack is kiwi.');
  assert.match(trial.say('What is my current favorite snack?').text, /kiwi/i);
});
