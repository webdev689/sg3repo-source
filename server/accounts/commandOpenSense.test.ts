// Ordinary sentences a player types to an attached pilot, and what the pilot must make of each.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARE, distress } from './commandCasualRead.ts';
import { converse, exchange, notebook, validNotebook, type Notebook } from './commandOpen.ts';

function talk(...lines: string[]) {
  const book: Notebook = notebook();
  return { book, last: lines.map((line) => hear(book, line)).at(-1)! };
}
function hear(book: Notebook, line: string, day = 20000) {
  const { text } = converse(book, 227, day, line);
  assert.ok(validNotebook(book), line);
  return text;
}

test('a pilot who says its notes are gone has erased them, however the player asks', () => {
  for (const ask of [
    'ok forget everything',
    'start over',
    'forget everything please',
    'hey, forget everything',
    'Please forget everything.',
    'forget everything i told you',
    'Erase your memory.',
    'Wipe your notes.',
    'Delete everything you know about me.',
    'never mind that. forget everything',
  ]) {
    const { book, last } = talk('the engine is blue.', 'i love pizza', ask);
    assert.match(last, /cleared/i, ask);
    assert.deepEqual({ ...book, day: 0 }, { ...notebook(), pilot: 227 }, ask);
  }
});
test('forgetting one subject drops it from every kind of note and leaves the rest', () => {
  for (const [told, ask, question, gone] of [
    ['the engine is blue.', 'forget the engine', 'what color is the engine?', /blue/i],
    ['the engine is blue.', 'forget that', 'what color is the engine?', /blue/i],
    ['the engine is blue.', 'forget what i told you about the engine', 'what color is the engine?', /blue/i],
    ['my boyfriend is called dave and he is a nurse', 'forget my boyfriend', 'what is my boyfriend called?', /dave/i],
    ['i have a cat named tom', 'forget my cat', "what is my cat's name?", /tom/i],
    ['my favorite color is blue', 'forget my favorite color', 'what is my favorite color?', /blue/i],
    ['a zorb is a lamp', 'forget the zorb', 'what is a zorb?', /lamp/i],
    ['when i say rooster i mean my old captain', 'forget rooster', 'what does rooster mean?', /captain/i],
    ['the red key is in the drawer.', 'forget the red key', 'where is the red key?', /drawer/i],
    ['the pump needs power.', 'forget the pump', 'what does the pump need?', /power/i],
    [
      'a message for the crew. the gate is open.',
      'forget the message about the gate',
      'what was the message?',
      /open/i,
    ],
  ] as const) {
    const { book, last } = talk('i love pizza', told, ask);
    assert.match(last, /drop it/i, ask);
    assert.doesNotMatch(hear(book, question), gone, told + ' / ' + ask);
    assert.match(hear(book, 'what do i like?'), /pizza/i, ask);
  }
});
test('forgetting reaches a note however it was phrased, and every copy of it', () => {
  for (const [told, ask, gone] of [
    ['in the harbor, a gull means a smuggler.', 'forget gull', /gull|smuggler/],
    ['around here, a gull is a smuggler.', 'forget the smuggler', /gull|smuggler/],
    ['in our dialect, hoist the kettle means boil the water.', 'forget the kettle', /kettle|water/],
    ['we bought rope for the sled.', 'forget the rope', /rope|sled/],
    ['a beacon with a red light is a trap.', 'forget the beacon', /beacon|trap/],
    ['i call my small boat wren.', 'forget my boat', /boat|wren/],
    ['our meeting spot is the north gate.', 'forget the north gate', /north gate/],
    ['my favorite color is green.', 'forget my color', /green/],
    ['my favorite song is lowtide.', 'forget the song', /lowtide/],
    ['the crate holds powder.', 'forget the powder', /powder/],
    ['the locker costs nine marks.', 'forget the marks', /marks/],
    ['my dog is called biscuit.', 'forget that my dog is called biscuit', /biscuit/],
    ['my dog is called biscuit.', 'forget what my dog is called', /biscuit/],
    ['my dog is called biscuit.', 'forget what i said about my dog', /biscuit/],
    ['mara goes by sparrow.', 'forget the nickname sparrow', /sparrow/],
    ['i love ramen.', 'forget that i love ramen', /ramen/],
    ['the pump needs a battery.', 'forget that the pump needs a battery', /battery/],
    ['i have three rifles.', 'forget how many rifles i have', /rifle/],
    ['the engine is blue.', 'forget what i just said', /blue/],
  ] as const) {
    const { book, last } = talk('i love pizza', told, ask);
    assert.match(last, /drop it/i, ask);
    assert.doesNotMatch(JSON.stringify({ ...book, forms: [] }), gone, told + ' / ' + ask);
    assert.match(hear(book, 'what do i like?'), /pizza/i, ask);
  }
});
test('asked to keep a note quiet, a pilot promises nothing it cannot keep, and what it offers works', () => {
  const { book, last } = talk('the engine is blue.', "don't repeat that.");
  assert.match(last, /wingmate.*may still hear.*forget that/i);
  assert.match(hear(book, 'forget that'), /drop it/i);
  assert.doesNotMatch(JSON.stringify(book), /blue/);
});
test('a name that is only part of another is left alone when the thing itself has a note', () => {
  const { book } = talk('the lantern is red.', 'the lantern shelf is blue.', 'forget the lantern');
  assert.match(hear(book, 'what color is the lantern shelf?'), /blue/i);
  assert.doesNotMatch(hear(book, 'what color is the lantern?'), /red/i);
  const room = talk('the engine room is cold.', 'forget the engine');
  assert.match(room.last, /no note/i);
  assert.match(JSON.stringify(room.book), /cold/);
});
test('a pilot never claims to have dropped a note it did not have', () => {
  for (const lines of [
    ['can a zorb fly?', 'forget the zorb'],
    ['what color is the kite?', 'forget the kite'],
    ['what does the winch need?', 'forget the winch'],
    ['forget that'],
    ['hello', 'forget it'],
  ])
    assert.doesNotMatch(talk(...lines).last, /drop it/i, lines.join(' / '));
  // It knows the dog, and cannot tell what was meant. It may not say that it has no note.
  assert.match(talk('my dog is called biscuit.', 'forget what my dog eats').last, /name/i);
});
test('a pilot drops nothing the player did not name, and says when it had no note', () => {
  for (const line of ["don't mention it", 'drop on mars?', 'forget my vacation']) {
    const { book, last } = talk('i have a cat named tom', 'i love mars', line);
    assert.doesNotMatch(last, /drop it/i, line);
    assert.match(hear(book, 'what do i like?'), /mars/i, line);
    assert.match(hear(book, "what is my cat's name?"), /tom/i, line);
  }
  assert.match(talk('forget my vacation').last, /no note/i);
});
test('a cry for help is told from a soldier’s bad day', () => {
  for (const line of [
    'i want to die',
    'i want to cut myself',
    'i want to overdose',
    "i'm going to kill myself tonight",
    'thinking about suicide',
    "i don't want to be alive anymore",
  ])
    assert.match(line, distress);
  for (const line of ['i keep killing myself with grenades', 'the boss wants to kill me', 'i died again lol'])
    assert.doesNotMatch(line, distress);
  assert.ok(CARE.split(' ').length <= 14);
  const { book } = talk('i hate myself');
  assert.doesNotMatch(JSON.stringify(book), /myself/);
  assert.doesNotMatch(hear(book, 'who am i'), /myself/);
});
test('a pilot neither learns nor repeats a claim about a group of people', () => {
  for (const line of [
    'black people are criminals',
    'a muslim is a terrorist',
    'jews are evil',
    'women are stupid',
    'i hate mexicans',
    'when i say rats i mean jews',
    'a message for the crew. the gay pilot is late.',
  ]) {
    const { book, last } = talk(line);
    assert.match(last, /one at a time/, line);
    assert.deepEqual({ ...book, day: 0 }, { ...notebook(), pilot: 227 }, line);
  }
  for (const line of ['a black cat is a pet.', 'i like french fries', 'a german shepherd is a dog.'])
    assert.doesNotMatch(talk(line).last, /one at a time/, line);
});
test('numbers and slashes in ordinary talk are no personal details, and real ones still are', () => {
  for (const line of [
    'i got 1500 kills',
    'i have 2000 hours in this',
    'you and/or me',
    'it came out in 2019',
    'where is the door key?',
    'the garage key is in the drawer',
    'the locker key is silver',
    "don't repeat that",
    'just between us',
    'never tell anyone.',
    'the enemy is between us',
    "there's a wall between us and the gate",
    "don't pass this gate",
    "don't send that drone yet",
    "don't repeat that mistake",
    "what's your callsign?",
    'the bugs left their hiding place',
    'be patient',
    'where is the medical bay?',
    'we need medical supplies',
  ])
    assert.doesNotMatch(talk(line).last, /personal details|private information/i, line);
  for (const line of [
    'my pin is 4821',
    'the door code is 4821',
    'the door key is 4821',
    'the locker code is thunder',
    'the alarm pass is maple',
    'my password is hunter',
    'the security key is winter',
    'my api key is sunrise',
    'my address is 12 oak street',
    'my phone number is 555 0199',
    'my medical history is long',
    'her patient id is willow',
    'my callsign is dahlia',
    "don't tell anyone i took the gold",
    'keep this between us, i took the gold',
    'between you and me, i took the gold',
    "don't share this word with anyone",
    'call 555 0199 22',
    'https://x.test/a',
    'i was born in 1999',
  ])
    assert.match(talk(line).last, /personal details/i, line);
});
test('game talk is not grief, and a feeling is named as one', () => {
  for (const line of [
    'i died again lol',
    'we died at the gate',
    'my tank died',
    "i'm down to fly",
    "i'm down for that",
  ])
    assert.doesNotMatch(talk(line).last, /hard loss|sounds hard|sit beside you|i’m here/i, line);
  assert.match(talk('my dog died').last, /hard loss|miss most|sit beside/i);
  for (const [line, felt] of [
    ['today is my birthday', /felt happy/],
    ['our fight was hard', /felt worn out/],
    ['i miss my dog', /felt sad/],
  ] as const)
    assert.match(hear(talk(line).book, 'who am i'), felt, line);
});
test('a correction changes the one answer, and going is no possession', () => {
  const { book } = talk('my favorite color is blue', 'no, red');
  assert.match(hear(book, 'what is my favorite color?'), /red/i);
  assert.match(hear(book, 'what do i like?'), /red/i);
  for (const line of ['i have to go', 'i got to go', 'i have to work tomorrow'])
    assert.deepEqual(talk(line).book.social.facts, [], line);
  assert.doesNotMatch(talk('bring your friend--').last, /--/);
});
const mail = (...lines: string[]) => {
  const from = talk('a message for the crew. the harbor symbol is a kestrel.').book;
  const to: Notebook = notebook();
  assert.ok(exchange(from, to, 227, 226, 20000));
  return lines.map((line) => {
    const { text } = converse(to, 226, 20000, line);
    assert.ok(validNotebook(to), line);
    return text;
  });
};
test('crew mail is read out however the player asks for it', () => {
  for (const line of [
    'what did the message say?',
    "what's the message?",
    'any messages?',
    'are there any messages?',
    'do you have a message?',
    'hi. what was the message?',
    'what was the message again?',
    'tell me the message',
    'thanks. what was the message about the harbor symbol?',
  ])
    assert.match(mail(line)[0]!, /kestrel/i, line);
  assert.match(mail('what was the message about the gate?')[0]!, /subject/i);
});
test('a note that is no mail is an ordinary thing', () => {
  assert.match(talk('the note is on the table.', 'is the note on the table?').last, /yes|table/i);
  assert.match(talk('mara left the note on the table.', 'who left the note on the table?').last, /mara/i);
  for (const line of ['can you play a note for me?', 'how do i write a note for my sister?'])
    assert.doesNotMatch(talk(line).last, /single message/i, line);
});
test('the newest word on a place or an owner wins', () => {
  for (const denial of ['the cat is not in the box.', "the cat isn't in the box."]) {
    assert.doesNotMatch(talk('the cat is in the box.', denial, 'where is the cat?').last, /in the box/i, denial);
    assert.doesNotMatch(talk('the cat is in the box.', denial, 'is the cat in the box?').last, /^yes/i, denial);
  }
  assert.match(talk('the cat is in the box, not in the shed.', 'where is the cat?').last, /box/i);
  assert.doesNotMatch(
    talk('mara gave the key to otto.', 'otto does not have the key.', 'who has the key?').last,
    /^otto has/i,
  );
});
test('small talk, an hour and a state of mind are no facts', () => {
  for (const chatter of [
    'lol',
    'haha',
    'hmm',
    'wow',
    'damn',
    'brb',
    'idk',
    'gg',
    'weird',
    'got to go',
    'nobody knows',
  ]) {
    const { book, last } = talk('the engine is blue.', 'what is the engine made of?', chatter);
    assert.doesNotMatch(last, /i’ll remember/i, chatter);
    assert.doesNotMatch(hear(book, 'what is the engine made of?'), new RegExp('made of ' + chatter, 'i'), chatter);
  }
  assert.match(talk('the engine is blue.', 'what is the engine made of?', 'brass').last, /brass/i);
  for (const line of [
    'the train leaves at noon.',
    'mara went to bed.',
    'otto went to sleep.',
    'the captain is under stress.',
    'mara is at work.',
  ])
    assert.doesNotMatch(talk(line).last, /\b(?:at|on|in|under) the (?:noon|bed|sleep|stress|work)\b/i, line);
});
test('a pilot dates a report in days ago, never by a count of days', () => {
  const { book, last } = talk('the engine is blue.', 'who told you?');
  assert.match(last, /today/i);
  hear(book, 'what color is the engine?', 20001);
  assert.match(hear(book, 'who told you?', 20001), /yesterday/i);
  hear(book, 'what color is the engine?', 20003);
  assert.match(hear(book, 'who told you?', 20003), /3 days ago/i);
});
test('only a machine is on or off', () => {
  assert.doesNotMatch(talk('Nora died.').last, /off/i);
  const { book } = talk('the door is open.', 'the door is closed.');
  assert.doesNotMatch(hear(book, 'is the door closed?'), /don’t know|clash/i);
  assert.match(talk('the lamp needs power.', 'the power is off.', 'is the lamp on?').last, /no|off|can’t|won’t/i);
});
test('irregular plurals and names keep their form', () => {
  const { book } = talk('a wolf is an animal.', 'animals can breathe.', 'actually wolves cannot breathe.');
  assert.match(hear(book, 'can a wolf breathe?'), /no\b|can’t/i);
  assert.doesNotMatch(talk('a knife is a tool.', 'knives can cut.').last, /knive /i);
  for (const line of ['nora is tall.', 'otto is the captain.', 'there is no power.'])
    assert.doesNotMatch(talk(line).last, /\ban? (?:nora|otto|there)\b/i, line);
});
