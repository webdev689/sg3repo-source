import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notebook, converse, validNotebook, exchange, type Notebook } from '../commandOpen.ts';
function dialog(id = 22) {
  let book = notebook();
  function say(line: string, day = 200) {
    const reply = converse(book, id, day, line);
    const restored: unknown = JSON.parse(JSON.stringify(book));
    assert.ok(validNotebook(restored), line);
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
test('return to a named subject after a social detour, including another explicitly taught word', () => {
  const { say } = dialog();
  say('Dusk means bakery.');
  say('Poppy means clockmaker.');
  say('What are you up to?');
  assert.match(say('Anyway, back to dusk. What does that mean?').text, /bakery/i);
  assert.match(say('How about the other word?').text, /clockmaker/i);
  say('Brick means yard.');
  assert.match(say('And the other word?').text, /which|do you mean/i);
});
test('an explicit return can select by description, or ask which of several matching subjects was intended', () => {
  const { say } = dialog();
  say('A drake is a garden cart.');
  say('A fawn is a luggage cart.');
  say('What is a fawn?');
  assert.match(say('Back to garden.').text, /drake/i);
  assert.match(say('Which word did I use for that type of cart?').text, /drake/i);
  assert.match(say('Back to cart.').text, /drake.*fawn|fawn.*drake/i);
});
test('name focus can move independently of the newest named object and times out', () => {
  const { say } = dialog();
  say('The trawler is called Gardenia.');
  say('The yacht is named Lilac.');
  say('Tell me a joke.');
  say('Can we talk about the trawler again?');
  assert.match(say('What did I call it?').text, /Gardenia/);
  assert.doesNotMatch(say('What did I call it?', 212).text, /gardenia|lilac/i);
});
test('reported locations are not moves and ordinary directional questions follow the corrected evidence', () => {
  const chat = dialog();
  chat.say('The telescope is in the garage.');
  chat.say('The telescope is now in the attic.');
  assert.match(chat.say('They say the telescope is in the yard. Where should I look for it?').text, /attic/i);
  assert.doesNotMatch(JSON.stringify(chat.book), /yard/);
  assert.match(chat.say('I am looking for the telescope. Which room should I search?').text, /attic/i);
  assert.match(chat.say('Where was the telescope before?').text, /garage/i);
});
test('advice requires a matching situation and a request and does not teach a fact', () => {
  for (const [line, want] of [
    ['My laptop bag is too heavy. How can I carry it upstairs?', /hands|partner/i],
    ['I broke my word to a friend, any advice?', /sorry|apolog/i],
    ['Someone helped me out. How do I show appreciation?', /thanks|appreciate/i],
    ['I am exhausted. Should I stay awake all night?', /rest|sleep|break/i],
    ['We have two conflicting reports. Who should I trust?', /check|source/i],
    ['It is too dark to read. Any suggestions?', /lamp|flashlight/i],
    ['I am soaked and freezing in this storm. Any tips?', /dry|shelter/i],
  ] as const) {
    const chat = dialog();
    const reply = chat.say(line);
    assert.equal(reply.kind, 'advice', line);
    assert.match(reply.text, want);
    assert.equal(chat.book.facts.facts.length, 0);
    assert.equal(chat.book.memory12, undefined);
  }
  assert.notEqual(dialog().say('Tell me a joke about dark matter.').kind, 'advice');
  assert.notEqual(dialog().say('I need to move on. What should I do?').kind, 'advice');
});
test('an expired handoff, corrupted notebook or wrong owner cannot send an unrelated earlier fact', () => {
  const chat = dialog();
  chat.say('A whorl can hum.');
  chat.say('A message for the crew. The trail sign is amber.');
  const receiver = notebook();
  for (const source of [chat.book, { ...chat.book, turns: -1 }, { ...chat.book, pilot: 3 }])
    assert.equal(exchange(source, receiver, 22, 7, 209), false);
  assert.deepEqual(receiver, notebook());
  assert.equal(exchange(chat.book, receiver, 22, 7, 201), true);
  const next = notebook();
  assert.equal(exchange(chat.book, next, 22, 6, 201), false);
  assert.deepEqual(next, notebook());
});
test('bad saved values never throw in the notebook validator', () => {
  const cyclic: Notebook = notebook();
  cyclic.idea = ['loop', 'cycle'];
  Object.assign(cyclic.idea, [cyclic]);
  for (const altered of [
    cyclic,
    null,
    [],
    { ...notebook(), social: { facts: [null] } },
    { ...notebook(), words: [null] },
    { ...notebook(), facts: { facts: [null] } },
    { ...notebook(), extra11: { world: null } },
  ])
    assert.equal(validNotebook(altered), false);
});
test('a color or a material is asked for after a remark about the thing', () => {
  const { say } = dialog();
  say('The kite is red.');
  for (const ask of ['color', 'colour', 'shade'])
    assert.match(say('I found my kite again. What ' + ask + ' is it?').text, /red/i, ask);
});
