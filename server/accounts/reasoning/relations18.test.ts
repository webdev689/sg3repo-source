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

test('named multiword objects preserve separate feature colors, attachments, sizes and locations', () => {
  const trial = conversation();
  trial.say('I call my small copper ring Roku.');
  trial.say('It has a black border.');
  assert.match(trial.say('What is its name again?').text, /roku/i);
  assert.match(trial.say('Which color is its border?').text, /black/i);
  trial.say('The large one is called Hali.');
  assert.match(trial.say('What is the tiny ring named?').text, /roku/i);
  assert.match(trial.say('And the big one?').text, /hali/i);
  trial.say('I attached a silk cord to it.');
  assert.match(trial.say('What did I attach to Hali?').text, /silk cord/i);
  trial.say('I put it inside the yellow cabinet.');
  assert.match(trial.say('Where did I put Hali?').text, /yellow cabinet/i);
  assert.equal(exchange(trial.book, notebook(), 277, 35, 23), false);
});

test('story changes are not facts and an imagined name leaves the named thing in focus', () => {
  const trial = conversation();
  trial.say('My copper spoon is silver.');
  trial.say('Suppose it was blue.');
  assert.match(trial.say('In the imagined version, what color is the spoon?').text, /blue/i);
  assert.match(trial.say('What color is my copper spoon?').text, /silver/i);
  trial.say('My wooden plane has a nickname, Breeze.');
  trial.say('Imagine I called it Zephyr.');
  assert.match(trial.say('In the imagined scene, what was the plane called?').text, /zephyr/i);
  assert.match(trial.say('What did I name it?').text, /breeze/i);
  assert.doesNotMatch(JSON.stringify(facts12(trial.book)), /blue|zephyr/i);
});

test('a color correction, label and count can return to a noun after a digression', () => {
  const trial = conversation();
  trial.say('My silk ribbon is red.');
  trial.say('My silk robe is white.');
  trial.say('Sorry, my silk ribbon is blue, not red.');
  assert.match(trial.say('What color is my silk ribbon?').text, /blue/i);
  assert.match(trial.say('What color is my silk robe?').text, /white/i);
  trial.say('The tag on my brass tray reads Rindle.');
  trial.say('I have two beads in the bag.');
  trial.say('The tag was wrong. It really says Torlin.');
  trial.say('There are seven beads in the bag.');
  assert.match(trial.say('What is written on the tag on the tray?').text, /torlin/i);
  assert.match(trial.say('How many beads were there?').text, /seven/i);
});

test('ending a roleplay pauses it and retains the character for a later return', () => {
  const trial = conversation();
  trial.say('Pretend you are a pirate in a tavern.');
  trial.say('What do you see?');
  trial.say('I offer you a silver coin.');
  trial.say('End roleplay.');
  assert.match(trial.book.extra11!.play.actor, /pirate/);
  assert.equal(trial.book.extra11!.play.active, false);
});

test('a second article introduces a nickname, not a longer object descriptor', () => {
  const trial = conversation();
  trial.say('I call the south tower the candle.');
  trial.say('A comet is a traveler.');
  assert.match(trial.say('What was my nickname for the south tower again?').text, /candle/i);
  assert.doesNotMatch(JSON.stringify(trial.book), /south tower the"/i);
});

test('a one-turn fictional relocation has an origin and destination distinct from the previous real move', () => {
  const trial = conversation();
  trial.say('The compass is on a bench.');
  trial.say('I put the compass in the cabin.');
  const events = structuredClone(trial.book.extra11?.world.events);
  const facts = facts12(trial.book);
  const projected = trial.say(
    'Imagine the compass were under the stairs for this exercise. In the exercise, where could we retrieve it?',
  );
  assert.match(projected.text, /under the stairs/i);
  assert.doesNotMatch(projected.text, /cabin|bench/i);
  assert.equal(trial.book.imagination, undefined);
  const back = trial.say('Pretend we carried the compass to the hangar. Which place did it leave?');
  assert.match(back.text, /cabin/i);
  assert.doesNotMatch(back.text, /bench|hangar/i);
  assert.match(
    trial.say('During a short tale, I hid the compass in a crate. Where was it before that?').text,
    /cabin/i,
  );
  assert.deepEqual(trial.book.extra11?.world.events, events);
  assert.deepEqual(facts12(trial.book), facts);
  assert.match(trial.say('Where is the compass?').text, /cabin/i);
  assert.match(trial.say('Where was the compass before?').text, /bench/i);
});

test('a fictional container move follows its contents, and a missing origin is not inferred from the destination', () => {
  const trial = conversation();
  trial.say('The badge is in the satchel.');
  trial.say('The satchel is under the desk.');
  const before = structuredClone(trial.book.extra11?.world.events);
  assert.match(
    trial.say('In our story, I took the satchel to the office. Where can I find the badge?').text,
    /satchel.*office/i,
  );
  assert.match(
    trial.say('During a game I carried the satchel to the loft. Where is the badge in real life?').text,
    /satchel.*desk/i,
  );
  const unknown = trial.say('Suppose I put the flute in the drawer. Where was it originally?');
  assert.equal(unknown.kind, 'uncertain');
  assert.doesNotMatch(unknown.text, /drawer|desk|satchel/i);
  assert.deepEqual(trial.book.extra11?.world.events, before);
});

test('a place keeps its article in the middle of a sentence and its capital when it is a name', () => {
  for (const [line, want] of [
    ['I was stationed at the old mill.', 'What was the old mill like?'],
    ['I was stationed at Kell.', 'What was Kell like?'],
    ['We are docked at the long pier.', 'You’re at the long pier now.'],
    ['My first posting was at the old fort.', 'What do you remember of the old fort?'],
    ['The long way goes through the swamp.', 'The long way goes through the swamp.'],
    ['The north path goes through Kell.', 'The north path goes through Kell.'],
  ] as const)
    assert.equal(conversation().say(line).text, want);
  const trial = conversation();
  trial.say('We are docked at the long pier.');
  assert.equal(trial.say('Where are we docked?').text, 'You said “Long pier”.');
});
test('a note is told in words, never by the name it is filed under', () => {
  for (const [line, ask, want] of [
    ['A beacon with a red light is a trap.', 'Tell me about trap.', 'For trap, you gave “red light”.'],
    ['Around here, a gull is a smuggler.', 'Tell me about gull.', 'Gull means a smuggler around here.'],
    [
      'In the harbor, a gull means a smuggler.',
      'Tell me about a gull.',
      /^A gull means a smuggler\. You tied that to “harbor”\.$/,
    ],
    ['Today only, Ben wears green.', 'Tell me about Ben.', 'For Ben, you gave “green”.'],
    ['Mara keeps her flute in the attic.', 'Tell me about Mara.', 'For Mara, you gave “attic”.'],
    ['If the kettle whistles, report to the cook.', 'Tell me about kettle.', 'For kettle, you gave “cook”.'],
    ['The north path goes through Kell.', 'Tell me about the north path.', /“kell”|through Kell/i],
    ['We have three lanterns.', 'Tell me about lanterns.', /three/],
  ] as const) {
    const trial = conversation();
    trial.say(line);
    const { text } = trial.say(ask);
    if (typeof want === 'string') assert.equal(text.toLowerCase(), want.toLowerCase(), ask);
    else assert.match(text, want, ask);
    assert.doesNotMatch(text, /vias|counts|\(/, ask);
  }
});
