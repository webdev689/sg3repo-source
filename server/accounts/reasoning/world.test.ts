import assert from 'node:assert/strict';
import { test } from 'node:test';
import { world, worldAsk, worldTurn, worldNotes, validWorld, type World } from './world.ts';
function send(state: World, line: string, id = 227, day = 1) {
  const reply = worldTurn(state, id, day, line);
  assert.ok(reply, line);
  assert.ok(reply.text.length > 0 && reply.text.length <= 225);
  assert.ok(validWorld(state));
  return reply.text;
}
function restore(state: World) {
  const saved = JSON.stringify(state);
  assert.ok(Buffer.byteLength(saved) <= 3960);
  const copy: unknown = JSON.parse(saved);
  assert.ok(validWorld(copy));
  return copy;
}
test('all 500 update nested positions on moving a container, explain, remember and fork hypothetical state independently', () => {
  const voices = new Set<string>();
  for (let id = 0; id < 500; id++) {
    const state = world();
    const word = 'seed' + String.fromCharCode(97 + Math.floor(id / 26), 97 + (id % 26));
    send(state, 'The ' + word + ' is in the blue case. The case is on the rail.', id);
    send(state, 'Mira moves the blue case to the locker.', id);
    const fresh = restore(state);
    const answer = send(fresh, 'Where is the ' + word + ' now?', id, 2);
    assert.match(answer, /blue case.*locker/i);
    voices.add(answer.replace(word, 'thing'));
    assert.match(send(fresh, 'Why?', id, 2), /blue case.*locker/i);
    assert.match(send(fresh, 'Where was it before?', id, 2), /rail/);
    const before = JSON.stringify(fresh);
    assert.match(send(fresh, 'If Mira put the case on the desk, where would the ' + word + ' be?', id, 2), /desk/);
    assert.equal(JSON.stringify(fresh), before);
    assert.doesNotMatch(send(fresh, 'Where is the ' + word + '?', id, 3), /desk|rail/);
    assert.equal(worldTurn(fresh, (id + 1) % 500, 3, 'It is in the hall.'), undefined);
    assert.equal(worldTurn(fresh, id, 2, 'It is on the table.'), undefined);
    assert.match(worldAsk(fresh, id, 4) ?? '', /locker/);
    assert.equal(worldAsk(fresh, id, 4), undefined);
    assert.ok(validWorld(fresh));
  }
  assert.equal(voices.size, 4);
});
test('holding, title, movement, handoff, ambiguous reference and a practical goal', () => {
  const state = world();
  send(state, 'Ari owns the key.');
  send(state, 'Ari picks up the key.');
  send(state, 'He goes to the hall.');
  assert.match(send(state, 'Where is the key?'), /with Ari.*hall/);
  send(state, 'He passes it to Rae.');
  send(state, 'She walks to the deck.');
  assert.match(send(state, 'Who has the key?'), /Rae has/);
  assert.match(send(state, 'Who owns the key?'), /Ari owns/);
  assert.match(send(state, 'Who did Ari give the key to?'), /Ari.*Rae/);
  send(state, 'She drops the key.');
  send(state, 'Ari wants the key.');
  assert.match(send(state, 'Where should Ari look?'), /deck/i);
  const other = world();
  send(other, 'The green marble is on a table. The black marble is on a chair.');
  assert.match(send(other, 'Where is the marble?'), /which one/i);
  assert.match(send(other, 'Where is the green marble?'), /table/);
});
test('witness and belief differ from truth, and causal claims require evidence', () => {
  const state = world();
  send(state, 'Nia sees the apple in the bag.');
  send(state, 'Nia leaves.');
  send(state, 'Tom moves the apple to the cupboard because the floor is wet.');
  assert.match(send(state, 'Why did Tom move the apple?'), /floor is wet/);
  assert.match(send(state, 'Where does Nia think the apple is?'), /bag.*cupboard/);
  assert.match(send(state, 'Who saw the apple?'), /Nia/);
  assert.match(send(state, 'Who knows where the apple is?'), /Tom/);
  assert.match(send(state, 'Where does Otis think the apple is?'), /don’t know/);
  send(state, 'Iris thinks the gem is behind the cupboard.');
  assert.doesNotMatch(send(state, 'Where is the gem?'), /cupboard/);
});
test('a correction replaces only the faulty move. Counterfactuals, failed parses and cycles stay separate', () => {
  const state = world();
  send(state, 'The coin is in the tin.');
  send(state, 'The tin is in the cupboard.');
  send(state, 'I moved the coin to the top shelf.');
  send(state, 'Actually it is on the table.');
  assert.match(send(state, 'Where was the coin before?'), /tin/);
  assert.doesNotMatch(JSON.stringify(state), /top shelf/);
  const before = JSON.stringify(state);
  assert.match(send(state, 'The table is in the coin.'), /itself/);
  for (const line of [
    'I live at Main Street.',
    'My name is Ben.',
    'The battery is online.',
    'My password is hidden in the cellar.',
    'A motor needs a generator.',
    'The coin is in the tin. Tell me about clouds.',
    'Can you move the coin?',
    'The coin is probably in the barn.',
    'If I moved the coin to the barn, would she be sad?',
  ]) {
    assert.equal(worldTurn(state, 227, 1, line), undefined, line);
  }
  assert.equal(JSON.stringify(state), before);
});
test('bounded ledger, stale cues, malformed state and privacy checks', () => {
  const state = world();
  for (let i = 0; i < 160; i++) {
    const suffix = 'ru' + String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26));
    send(
      state,
      'Mirabella places the magnificent sapphire ' +
        suffix +
        ' in the magnificent cupboard ' +
        suffix +
        ' because the ground is covered with snow.',
      4,
      i + 1,
    );
  }
  const saved = restore(state);
  assert.ok(saved.events.length <= 28);
  assert.doesNotMatch(JSON.stringify(saved), /sapphire ruaa/);
  assert.ok(worldNotes(saved).length <= 9);
  assert.equal(worldAsk(saved, 4, 169), undefined);
  assert.equal(validWorld({ ...saved, owner: 1500 }), false);
  assert.equal(validWorld({ ...saved, extra: 'oops' }), false);
  assert.equal(validWorld({ ...saved, agent: '<script>' }), false);
  assert.equal(validWorld({ ...saved, events: [['in', 'a', 'b']] }), false);
  assert.equal(validWorld({ ...saved, events: [['in', 'star', 'star', '', '', false, '', 3]] }), false);
});
