import assert from 'node:assert/strict';
import { test } from 'node:test';
import { converse, exchange, initiate, notebook, validNotebook, notes11, type Notebook } from '../commandOpen.ts';
const respond = (state: Notebook, line: string, day = 1, id = 227) => {
  const reply = converse(state, id, day, line);
  assert.ok(validNotebook(state), line);
  assert.ok(reply.text && reply.text.length <= 240, line);
  return reply.text;
};
const cold = (state: Notebook) => {
  const value: unknown = JSON.parse(JSON.stringify(state));
  assert.ok(validNotebook(value));
  return value;
};
test('the common ancestor of alternative routes creates a cut that vanishes after a retraction', () => {
  const state = notebook();
  const answer = respond(
    state,
    "The station needs a cable or a cell. The cable needs a generator. The cell needs a generator. What's the station's weak point?",
  );
  assert.match(answer, /generator is a single point/i);
  const saved = cold(state);
  assert.match(respond(saved, 'Why?'), /cable.*generator.*cell.*generator/i);
  assert.match(respond(saved, 'Give me an analogy.'), /bridge/i);
  const before = JSON.stringify(saved.mechanisms);
  assert.match(respond(saved, 'What would you change?'), /independent backup.*generator/);
  assert.equal(JSON.stringify(saved.mechanisms), before);
  respond(saved, 'The cell no longer needs the generator.');
  assert.match(respond(saved, "What's the station's weak point?"), /No single loss/i);
});
test('matching preserves repeated roles, direction, polarity and interchangeability', () => {
  const state = notebook();
  respond(state, 'The turret needs a wire. The wire needs a battery.');
  respond(state, 'The rover needs a pump. The pump needs fuel.');
  respond(state, 'Compare the turret and the rover.');
  assert.match(respond(state, 'What corresponds to the wire?'), /pump plays the same role/i);
  assert.match(respond(state, 'What about fuel?'), /battery plays the same role/i);
  const later = cold(state);
  assert.ok(initiate(later, 227, 2)?.includes('comparison'));
  assert.equal(initiate(later, 227, 2), undefined);
  assert.equal(initiate(later, 228, 3), undefined);
  const spare = notebook();
  respond(spare, 'The lift needs a cord or a rail. The train needs a wheel or a track.');
  respond(spare, 'Compare the lift and the train.');
  assert.match(respond(spare, 'What corresponds to the cord?'), /interchangeable/);
  respond(spare, 'The shelter needs a roof and a floor.');
  assert.match(respond(spare, 'Compare the lift and the shelter.'), /comparison breaks/i);
  const storm = notebook();
  respond(storm, 'Rain triggers a siren. Smoke prevents a launch.');
  assert.match(respond(storm, 'Compare the siren and the launch.'), /comparison breaks/);
  assert.doesNotMatch(respond(storm, "What is the siren's weak link?"), /is a single point/);
});
test('an induction can be challenged, never teaches a new fact and never promotes a prediction to a premise', () => {
  const page = notebook();
  for (const line of [
    'A rilo is a scout.',
    'A rilo can sing.',
    'A yent is a scout.',
    'A yent can sing.',
    'A stavo is a scout.',
  ])
    respond(page, line);
  const facts = JSON.stringify(page.facts.facts);
  assert.match(respond(page, 'Could a stavo sing?'), /guess|prediction/i);
  assert.match(respond(page, 'Why?'), /yent.*rilo|rilo.*yent/i);
  assert.match(respond(page, 'What would change your mind?'), /exception/);
  assert.equal(JSON.stringify(page.facts.facts), facts);
  const next = notebook();
  exchange(page, next, 227, 9, 1);
  assert.equal(next.extra11, undefined);
  assert.equal(
    next.facts.facts.some(([name, verb]) => name === 'stavo' && verb === 'can'),
    false,
  );
  respond(page, 'A stavo cannot sing.');
  assert.match(respond(page, 'What do you predict about scouts?'), /exception.*stavo/i);
});
test('edge completion is directional and using a familiar noun does not entail a new relation', () => {
  const page = notebook();
  respond(page, 'A key opens a lock. A brush opens a gate.');
  assert.match(respond(page, 'A key is to a lock as a brush is to what?'), /^Gate\./);
  assert.match(respond(page, 'Why?'), /can open/);
  assert.match(respond(page, 'Lock is to key as gate is to what?'), /^Brush\./);
  assert.match(respond(page, 'A key is to a lock as a fish is to what?'), /can’t complete/);
  assert.equal(page.facts.facts.length, 2);
});
test('all 500 resolve scoped roots on cold restore, preserve R10 on older data and clear only this user', () => {
  for (let id = 0; id < 500; id++) {
    const book = notebook();
    respond(book, 'The escape route needs a doorway. The vehicle needs fuel. The defense needs a generator.', 1, id);
    assert.equal(book.extra11, undefined);
    const after = cold(book);
    const answer = respond(after, 'What do they have in common?', 1, id);
    for (const term of ['fuel', 'doorway', 'generator', 'single point of failure'])
      assert.ok(answer.includes(term), answer);
    const earlier = JSON.stringify(after);
    assert.equal(converse(after, (id + 1) % 500, 2, 'Forget everything').kind, 'unknown');
    assert.equal(converse(after, id, 0, 'Forget everything').kind, 'unknown');
    assert.equal(converse(after, id, 1, 'My phone number is 555-0100.').kind, 'private');
    assert.equal(JSON.stringify(after), earlier);
    assert.match(respond(after, 'What would you change?', 1, id), /second path/);
    assert.ok(notes11(after).length);
    assert.equal(converse(after, id, 2, 'Forget everything.').kind, 'forgot');
    assert.deepEqual(after, { ...notebook(), pilot: id, day: 2 });
  }
});
test('a fiction, a belief and a player-supplied phrase stay in the appropriate context', () => {
  const page = notebook();
  respond(page, 'Tell me a story about a fox.');
  respond(page, 'End the story.');
  assert.match(respond(page, 'Man, I’m running on fumes.'), /worn thin/i);
  assert.match(respond(page, 'What about you?'), /hatch/i);
  assert.match(respond(page, 'When I say fried I mean very tired.'), /very tired/);
  assert.equal(converse(page, 227, 1, 'im fried').kind, 'feel');
  respond(page, 'The marble is in the jar. The jar is on the table.');
  assert.match(respond(page, 'If Ada put the jar in the locker, where would the marble be?'), /locker/);
  assert.match(respond(page, 'Where is the marble?'), /table/);
  assert.ok(!page.facts.facts.length);
  const copy = cold(page);
  copy.extra11!.world.owner = 321;
  assert.ok(!validNotebook(copy));
  const future = cold(page);
  future.extra11!.lens.at = 100;
  assert.ok(!validNotebook(future));
  assert.equal(converse(page, 227, 2, 'clear our memory').kind, 'forgot');
  assert.equal(page.extra11, undefined);
});
