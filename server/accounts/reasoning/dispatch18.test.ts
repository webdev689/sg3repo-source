import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse, notebook, validNotebook, exchange, type Notebook } from '../commandOpen.ts';
import { privateChoice } from '../commandOpenRadio.ts';

function say(book: Notebook, line: string, id = 30, day = 12) {
  const result = converse(book, id, day, line);
  assert.ok(validNotebook(JSON.parse(JSON.stringify(book))), line);
  return result;
}
test('possessives, keep clauses and old forms cannot leave a pet name behind', () => {
  for (const request of [
    "Forget my rabbit’s name. Keep the shuttle's name.",
    "Please erase my rabbit's name from your memory.",
    'Forget the name of the rabbit, but keep the shuttle.',
  ]) {
    const b = notebook();
    say(b, 'I named my rabbit Callisto.');
    say(b, 'I named my shuttle Rockwell.');
    assert.match(say(b, 'What is my rabbit called?').text, /callisto/i);
    assert.equal(say(b, request).kind, 'retire');
    assert.doesNotMatch(JSON.stringify(b), /callisto/i);
    assert.doesNotMatch(say(b, 'What is my rabbit called?').text, /callisto/i);
    assert.match(say(b, "What's my shuttle called?").text, /rockwell/i);
  }
});
test('explicit permission exports one named fact, with its author, once, without a transcript', () => {
  const a = notebook(),
    b = notebook(),
    third = notebook();
  say(a, 'I named my dog Jones.');
  say(a, 'Our pickup point is Samara.');
  assert.ok(!exchange(a, b, 30, 42, 12));
  const request = 'Please pass our pickup point on to the other pilot.';
  assert.ok(privateChoice(request.toLowerCase(), undefined, 'lesson'));
  assert.equal(say(a, request).kind, 'dispatch');
  assert.equal(say(a, "Where's the pickup point?").answer, 'samara');
  assert.ok(exchange(a, b, 30, 42, 12));
  assert.doesNotMatch(JSON.stringify(b), /jones/i);
  assert.equal(say(b, 'Where is our pickup point?', 42).source, 30);
  assert.equal(say(b, 'Who told you?', 42).source, 30);
  assert.notEqual(say(b, request, 42).kind, 'dispatch');
  assert.ok(!exchange(b, third, 42, 43, 12));
  say(a, "Where's the pickup point?");
  assert.ok(!exchange(a, third, 30, 43, 12));
  assert.deepEqual(third, notebook());
});
test('a readback never revives a cancelled or expired handoff', () => {
  for (const end of ["Don't share it.", 'Never tell anyone.', 'Keep it private.', 'What a morning!']) {
    const source = notebook();
    say(source, 'Our meeting place is Redstone.');
    assert.equal(say(source, 'You can tell the other pilot our meeting place.').kind, 'dispatch');
    say(source, end);
    say(source, 'What is our meeting place?');
    assert.ok(!exchange(source, notebook(), 30, 32, 12));
  }
  const old = notebook();
  assert.equal(say(old, 'The assembly point is Harrow. You can tell the next commander that.').kind, 'dispatch');
  assert.ok(!exchange(old, notebook(), 30, 31, 15));
});
test('a household expression is private. A crew glossary requires explicit, single-use permission', () => {
  const a = notebook(),
    b = notebook();
  const command = 'Please teach the next pilot our word for rain.';
  say(a, 'When I say clouds I mean rain.');
  assert.notEqual(say(a, command).kind, 'dispatch');
  say(a, 'Our word for rain is silverfall.');
  assert.equal(say(a, command).kind, 'dispatch');
  assert.ok(exchange(a, b, 30, 18, 12));
  assert.equal(say(b, 'What do we call rain?', 18).answer, 'silverfall');
  say(a, 'Forget the meaning of silverfall.');
  assert.doesNotMatch(JSON.stringify(a), /silverfall/i);
  assert.notEqual(say(a, command).kind, 'dispatch');
  assert.equal(say(b, 'What do we call rain?', 18).answer, 'silverfall');
});
test('kinship names and personal callsigns never enter topics, forms or practice notes', () => {
  for (const line of [
    'My uncle’s name is Castor.',
    'My sister is called Opal.',
    'My former callsign is Dahlia.',
    'Between us, my hiding place is Cedar.',
  ]) {
    const book = notebook();
    assert.equal(say(book, line).kind, 'private');
    assert.deepEqual(book, notebook());
  }
});

test('polite property removal drops only that attribute from memory, history and projections', () => {
  for (const [description, request, value] of [
    ['The lantern is yellow.', 'Please forget just what color the lantern is, please.', 'yellow'],
    ['The lantern is made of copper.', 'Forget the material of the lantern.', 'copper'],
    ['I keep my lantern on the mantel.', 'Forget where I keep my lantern.', 'mantel'],
    ['The title of my poem is Equinox.', 'Please remove the title of my poem from your notes.', 'equinox'],
  ] as const) {
    const b = notebook();
    say(b, 'My favorite fruit is pineapple.');
    say(b, description);
    assert.ok(JSON.stringify(b).toLowerCase().includes(value), description);
    assert.equal(say(b, request).kind, 'retire', request);
    assert.ok(!JSON.stringify(b).toLowerCase().includes(value), request);
    assert.match(say(b, 'What is my favorite fruit?').text, /pineapple/i);
  }
  const b = notebook();
  say(b, 'My vase is blue.');
  say(b, 'My vase is made of glass.');
  say(b, "Forget the vase's color. Don't share it.");
  assert.doesNotMatch(JSON.stringify(b), /blue/i);
  assert.match(say(b, 'What is my vase made of?').text, /glass/i);
});
