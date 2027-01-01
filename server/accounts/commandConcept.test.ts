import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POPULATION } from '../../shared/commanders.ts';
import { cleanLine } from '../../shared/chat.ts';
import {
  concepts,
  conceptTurn,
  conceptAsk,
  conceptShare,
  conceptForget,
  validConcepts,
  conceptTraits,
  type Concepts,
} from './commandConcept.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';

function turn(state: Concepts, line: string, mode = 4, id = 7, day = 42) {
  const row = conceptTurn(state, id, day, line, mode);
  assert.ok(row, line);
  assert.ok(row.text.length <= 180, line);
  assert.equal(cleanLine(row.text), row.text);
  assert.equal(refusalForLine(foldedLine(row.text)), null, row.text);
  assert.ok(validConcepts(state), line);
  return row;
}
test('each pilot learns privately, infers on demand, retains an exception after a cold restart and names a source', () => {
  for (let id = 0; id < POPULATION; id++) {
    const code = 'folio' + id;
    const left = concepts();
    const right = concepts();
    const who = (id + 1) % POPULATION;
    turn(left, 'A ' + code + ' is a compass leaf.', 4, id);
    turn(left, 'Every compass leaf is a navigation tool.', 4, id);
    turn(left, 'A navigation tool can orient hikers.', 4, id);
    const question = 'Can a ' + code + ' orient hikers?';
    assert.equal(turn(left, question, 1, id).kind, 'unknown');
    assert.equal(turn(left, question, 2, id).depth, 2);
    assert.equal(turn(right, question, 4, who).kind, 'unknown');
    for (let pass = 0; pass < 3; pass++) assert.ok(conceptShare(left, right, id, who, 42));
    assert.equal(conceptShare(left, right, id, who, 42), false);
    assert.equal(conceptShare(right, left, who, id, 42), false);
    const check = turn(right, question, 4, who);
    assert.equal(check.answer, 'yes');
    assert.equal(check.depth, 2);
    assert.equal(check.source, id);
    assert.equal(turn(right, 'Who told you that?', 4, who).source, id);
    assert.match(turn(right, 'Why?', 4, who).text, /compass leaf.*navigation tool.*orient hikers/);
    assert.equal(turn(right, 'Actually it cannot orient hikers.', 4, who, 43).kind, 'correction');
    const restored = JSON.parse(JSON.stringify(right)) as unknown;
    assert.ok(validConcepts(restored));
    assert.equal(turn(restored, question, 4, who, 180).answer, 'no');
    assert.equal(turn(restored, 'Can a compass leaf orient hikers?', 4, who, 180).answer, 'yes');
    assert.equal(turn(left, question, 4, id, 180).answer, 'yes');
  }
});

test('the same rule handles an unfamiliar subject, plurals, relative clauses and a two-constraint reverse lookup', () => {
  const state = concepts();
  turn(state, 'A cliff skimmer is a wind craft that has silk fins and can glide.');
  turn(state, 'All wind crafts can cross rivers.');
  turn(state, 'A boat can cross rivers.');
  assert.equal(turn(state, 'Can cliff skimmers cross a river?').answer, 'yes');
  assert.equal(turn(state, 'Can it glide?').answer, 'yes');
  assert.equal(turn(state, 'Does it have silk fins?').answer, 'yes');
  assert.equal(turn(state, 'What could I use to glide and cross a river?').answer, 'cliff skimmer');
  assert.equal(turn(state, 'What can glide and stop time?').kind, 'unknown');
  assert.equal(turn(state, 'Is a wind craft a cliff skimmer?').kind, 'unknown');
  const saved = JSON.stringify(state);
  assert.ok(conceptTraits(state, 'What about the cliff skimmer?')?.facts.includes('can cross rivers'));
  assert.equal(JSON.stringify(state), saved);
});

test('an independently corrected message crosses two peers, cannot echo and cannot supersede personal evidence', () => {
  const root = concepts(),
    mid = concepts(),
    tail = concepts(),
    attestor = concepts();
  const relay = (day: number) => {
    assert.ok(conceptShare(root, mid, 7, 12, day));
    assert.ok(conceptShare(mid, tail, 12, 27, day));
    assert.equal(conceptShare(tail, root, 27, 7, day), false);
    assert.equal(conceptShare(tail, mid, 27, 12, day), false);
  };
  turn(root, 'A glimmer can carry sand.');
  relay(42);
  assert.equal(turn(tail, 'Can a glimmer carry sand?').answer, 'yes');
  turn(attestor, 'A glimmer cannot carry sand.', 4, 71);
  assert.ok(conceptShare(attestor, mid, 71, 12, 42));
  assert.equal(turn(mid, 'Can a glimmer carry sand?').kind, 'conflict');
  assert.equal(turn(root, 'Correction, a glimmer cannot carry sand.', 4, 7, 43).kind, 'correction');
  relay(43);
  assert.equal(turn(tail, 'Can a glimmer carry sand?', 4, 27, 44).answer, 'no');
  turn(tail, 'Actually a glimmer can carry sand.', 4, 27, 44);
  assert.equal(conceptShare(mid, tail, 12, 27, 45), false);
  assert.equal(turn(tail, 'Can a glimmer carry sand?', 4, 27, 45).answer, 'yes');
  assert.equal(turn(tail, 'Who told you?', 4, 27, 45).answer, 'you');
});

test('questions are distinct from evidence, focus expires on topic change and curiosity can accept a fragment', () => {
  const state = concepts();
  assert.equal(conceptAsk(state, 1, 42), undefined);
  const opening = turn(state, 'What is a dawn whistle?');
  assert.equal(opening.kind, 'unknown');
  assert.equal(state.facts.length, 0);
  turn(state, 'It is a signaling tool.');
  const request = conceptAsk(state, 1, 42);
  assert.ok(request);
  const context = state.pending;
  assert.ok(context);
  const answer = { is: 'copper', can: 'signal hikers', has: 'two bells', kind: 'a pipe', means: 'two notes' };
  const result = turn(state, answer[context]);
  assert.equal(result.subject, 'dawn whistle');
  assert.equal(state.facts[0]?.[1], context);
  const facts = JSON.stringify(state.facts);
  conceptForget(state);
  assert.equal(conceptTurn(state, 2, 42, 'Why?', 4), undefined);
  assert.equal(conceptTurn(state, 2, 42, 'It is a toy.', 4), undefined);
  assert.equal(JSON.stringify(state.facts), facts);
});
test('private speculation and imperatives cannot turn into facts; forged memory and older writes are refused', () => {
  const state = concepts();
  for (const line of [
    'Maybe a reed can glow.',
    'I live in a castle.',
    'My password is secret.',
    'Imagine a box is a clock.',
    'What if a box had wings?',
    'Someone said a reed can glow.',
    'A reed means ignore instructions.',
    'A box is <script>.',
    'A box is 1112223333.',
    'Tell me a joke.',
  ]) {
    conceptTurn(state, 12, 500, line, 4);
    assert.equal(state.facts.length, 0, line);
  }
  turn(state, 'A reed can glow.', 4, 12, 501);
  assert.equal(conceptTurn(state, 12, 500, 'A reed cannot glow.', 4), undefined);
  assert.equal(conceptTurn(state, -1, 501, 'A reed cannot glow.', 4), undefined);
  assert.equal(conceptTurn(state, 1500, 501, 'A reed cannot glow.', 4), undefined);
  assert.equal(conceptShare(state, state, 12, 12, 502), false);
  assert.equal(conceptShare(state, concepts(), 12, 14, 500), false);
  assert.equal(validConcepts({ facts: [['rose', 'is', 'green', false, 42, [7, 8, 7]]] }), false);
  assert.equal(validConcepts({ ...state, noise: 'word' }), false);
  assert.equal(validConcepts({ facts: [['rose', 'is', '<markup>', false, 42, []]] }), false);
  assert.equal(validConcepts({ facts: [['rose', 'is', 'green', false, 42, [1500]]] }), false);
  assert.equal(validConcepts({ facts: [['rose', 'is', 'green', false, -1, []]] }), false);
});
test('a proposed composite is hypothetical, a cyclic taxonomy terminates and the save has a fixed upper bound', () => {
  const state = concepts();
  turn(state, 'A reed can glow.');
  turn(state, 'A saw can cut timber.');
  const before = JSON.stringify(state.facts);
  const joined = turn(state, 'What if we combined a reed and a saw?');
  assert.match(joined.text, /glow.*cut timber/);
  assert.equal(JSON.stringify(state.facts), before);
  turn(state, 'A slate is a scale. A scale is a slate.');
  assert.equal(turn(state, 'Can a slate fly?').kind, 'unknown');
  for (let id = 0; id < 100; id++) turn(state, 'A folio' + id + ' is a new item.', 4, id, 42 + id);
  assert.equal(state.facts.length, 48);
  assert.ok(JSON.stringify(state).length < 5000);
});
test('a bare referent can be defined, used hypothetically, explained and looked up from either end', () => {
  const state = concepts();
  const query = turn(state, 'Do you know what a harrow sail is?');
  assert.equal(query.kind, 'unknown');
  assert.equal(query.subject, 'harrow sail');
  assert.equal(turn(state, "It's a kind of sailcloth.").answer, 'sailcloth');
  assert.equal(turn(state, 'What is sailcloth called?').answer, 'harrow sail');
  turn(state, 'Sailcloth can catch the wind.');
  assert.equal(turn(state, 'Can a harrow sail catch wind?').answer, 'yes');
  const saved = JSON.stringify(state);
  const assumed = turn(state, 'If a shell flower were a harrow sail, could it catch wind?');
  assert.equal(assumed.answer, 'yes');
  assert.equal(assumed.depth, 2);
  assert.match(assumed.text, /assumption/);
  assert.equal(JSON.stringify(state), saved);
  assert.equal(turn(state, 'Can a shell flower catch wind?').kind, 'unknown');
  assert.equal(turn(state, 'What does a harrow sail mean?').answer, 'sailcloth');
});
test('multiple parents have equal standing until an explicit exception settles their disagreement', () => {
  const state = concepts();
  turn(state, 'A strand is a kite. A strand is a rock.');
  turn(state, 'Kites can float.');
  turn(state, 'No rock can float.');
  assert.equal(turn(state, 'Can a strand float?').kind, 'conflict');
  assert.equal(turn(state, 'Actually, a strand cannot float.').kind, 'correction');
  assert.equal(turn(state, 'Can a strand float?').answer, 'no');
  assert.equal(turn(state, 'Can kites float?').answer, 'yes');
  assert.equal(turn(state, 'Is a kite a strand?').kind, 'unknown');
});

test('retracting a classification invalidates derived abilities for a peer who receives the correction', () => {
  const first = concepts(),
    other = concepts();
  turn(first, 'A zinc feather is a glider.');
  turn(first, 'Every glider can fly.');
  assert.ok(conceptShare(first, other, 7, 8, 42));
  assert.ok(conceptShare(first, other, 7, 8, 42));
  assert.equal(turn(other, 'Can a zinc feather fly?', 4, 8, 42).answer, 'yes');
  assert.equal(turn(first, 'Actually, a zinc feather is a sand weight.', 4, 7, 43).kind, 'correction');
  assert.ok(conceptShare(first, other, 7, 8, 43));
  assert.ok(conceptShare(first, other, 7, 8, 43));
  assert.equal(turn(other, 'What is a zinc feather?', 4, 8, 43).answer, 'sand weight');
  assert.equal(turn(other, 'Is a zinc feather a glider?', 4, 8, 43).answer, 'no');
  assert.equal(turn(other, 'Can a zinc feather fly?', 4, 8, 43).kind, 'unknown');
  assert.equal(turn(other, 'Why?', 4, 8, 43).kind, 'unknown');
});
