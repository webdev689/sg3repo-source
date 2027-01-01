import assert from 'node:assert/strict';
import { test } from 'node:test';
import { play, playTurn, playAsk, validPlay, playNotes, type Play } from './play.ts';

const prompt = 'Tell me an eerie story about a silver fox named Nova in a lighthouse with a blue violin. No boats.';
function say(state: Play, line: string, id = 14, day = 1) {
  const result = playTurn(state, id, day, line);
  assert.ok(result, line);
  assert.ok(result.text.length > 0 && result.text.length < 225);
  assert.ok(validPlay(state));
  return result.text;
}
function restore(state: Play) {
  const encoded = JSON.stringify(state);
  assert.ok(Buffer.byteLength(encoded) < 2048);
  const copy: unknown = JSON.parse(encoded);
  assert.ok(validPlay(copy));
  return copy;
}

test('all 500 voices compose and resume a constrained scene identically after a cold restore', (t) => {
  const openings = new Set<string>(),
    transcripts = new Set<string>();
  for (let id = 0; id < 500; id++) {
    const state = play();
    const first = say(state, prompt, id);
    for (const detail of [/silver fox/i, /Nova/, /lighthouse/, /blue violin/]) assert.match(first, detail);
    assert.equal(state.mood, 'eerie');
    openings.add(first);
    assert.ok(playAsk(state, id, 2));
    assert.equal(playAsk(state, id, 2), undefined);
    const copy = restore(state);
    const turns = [first];
    for (const line of [
      'go on',
      'what happens next?',
      'give me a happy ending',
      'make the fox a heron instead',
      'where is she?',
    ]) {
      const answer = say(copy, line, id, 2);
      assert.equal(answer, say(state, line, id, 2));
      turns.push(answer);
    }
    assert.match(turns[4]!, /heron named Nova/);
    assert.match(turns[5]!, /lighthouse/);
    assert.equal(state.mood, 'warm');
    assert.doesNotMatch(turns.join(' '), /boats?/i);
    transcripts.add(turns.join(' '));
    assert.deepEqual(state, copy);
  }
  t.diagnostic(openings.size + ' openings, ' + transcripts.size + ' transcripts');
  assert.ok(openings.size > 20 && transcripts.size > 100);
});
test('only claims creative turns, ignores sensitive and unrelated input, enforces ownership and expiry', () => {
  const state = play();
  assert.equal(playTurn(state, 14, 1, 'What if my bike stops working?'), undefined);
  say(state, prompt);
  const copy = restore(state);
  for (const line of [
    'where is the engine?',
    'tell me a story about my password',
    'tell me a story about x@y.zz',
    'What if the relay stopped working?',
    'I met Matty yesterday.',
    'hello',
    'a story is fun',
  ])
    assert.equal(playTurn(state, 14, 1, line), undefined, line);
  assert.equal(playTurn(state, 15, 1, 'go on'), undefined);
  assert.equal(playTurn(state, 14, 0, 'go on'), undefined);
  assert.equal(playTurn(state, 14, 5, 'go on'), undefined);
  assert.deepEqual(copy, state);
  assert.match(say(state, 'back to our story', 14, 6), /Nova/);
  assert.ok(playNotes(state).length);
  say(state, 'forget the story', 14, 6);
  assert.deepEqual(playNotes(state), []);
  for (const bad of [
    null,
    {},
    { ...copy, day: -1 },
    { ...copy, ban: ['my number'] },
    { ...copy, owner: 1500 },
    { ...copy, active: 1 },
    { ...copy, extra: 1 },
    { ...copy, prop: '<script>' },
  ])
    assert.equal(validPlay(bad), false);
});
test('a route follows the player’s choice and can be revised before the ending', () => {
  const state = play();
  say(state, 'Tell me a story about a goose.');
  for (let i = 0; i < 8; i++) {
    state.thread = i;
    state.beat = 1;
    const copy = restore(state);
    assert.notEqual(say(state, 'They wait'), say(copy, 'They run'));
    assert.equal(state.route, 2);
    assert.equal(copy.route, 1);
  }
});
test('new exclusions erase props, edited short fiction, verse, jokes and trade stay in the scene', () => {
  const state = play();
  say(state, prompt);
  assert.doesNotMatch(say(state, 'remove the violin'), /violin/);
  assert.match(say(state, 'give her a yellow trumpet'), /yellow trumpet/);
  assert.match(say(state, 'what does she have?'), /yellow trumpet/);
  for (let i = 1; i <= 3; i++) {
    const text = say(state, 'Write a ' + i + ' sentence story about a deer in a meadow.');
    assert.equal(text.split('.').length - 1, i);
  }
  assert.match(say(state, 'Write a poem about a kitten in a tree.'), /kitten/i);
  assert.match(say(state, 'Tell me a joke about a squirrel.'), /squirrel/i);
  assert.match(say(state, 'Pretend you are a pirate in a tavern.'), /pirate/i);
  assert.match(say(state, 'I offer you a gold coin'), /gold coin/i);
  assert.doesNotMatch(JSON.stringify(state), /gold coin/);
  say(state, 'stop');
  assert.equal(playAsk(state, 14, 2), undefined);
});
