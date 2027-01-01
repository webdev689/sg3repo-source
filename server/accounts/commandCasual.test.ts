import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanLine } from '../../shared/chat.ts';
import { casual, casualAsk, casualTurn, preferCasual, validCasual, type Casual } from './commandCasual.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';

function persist(state: Casual) {
  const encoded = JSON.stringify(state);
  assert.ok(encoded.length < 3072);
  const copy: unknown = JSON.parse(encoded);
  assert.ok(validCasual(copy));
  return copy;
}

function turn(state: Casual, words: string, day = 1, id = 5) {
  const reply = casualTurn(state, id, day, words);
  assert.equal(cleanLine(reply.text), reply.text);
  assert.ok(reply.text.length <= 180);
  assert.ok(!refusalForLine(foldedLine(reply.text)));
  assert.ok(validCasual(state));
  return reply;
}

test('all 500 pilots retain individual preferences across days and JSON round trips', () => {
  const foods = new Set<string>();
  const stories = new Set<string>();
  for (let id = 0; id < 500; ++id) {
    const state = casual();
    const first = turn(state, 'do you have a favorite food?', 3, id);
    assert.equal(first.kind, 'opinion');
    assert.ok(first.subject);
    foods.add(first.subject);
    const story = turn(state, 'tell me a story about a cloudwhale', 4, id);
    assert.equal(story.subject, 'cloudwhale');
    assert.match(story.text, /cloudwhale/i);
    stories.add(story.text);
    const copy = persist(state);
    const continued = turn(state, 'what happened next?', 4, id);
    assert.equal(continued.subject, story.subject);
    assert.deepEqual(turn(copy, 'what happened next?', 4, id), continued);
    assert.equal(turn(copy, "what's your favourite food?", 130, id).subject, first.subject);
    const choice = turn(state, 'coffee or tea?', 18, id);
    assert.equal(choice.kind, 'choice');
    assert.ok(['coffee', 'tea'].includes(choice.subject ?? ''));
    assert.equal(turn(copy, 'tea or coffee?', 131, id).subject, choice.subject);
  }
  assert.ok(foods.size >= 5);
  assert.ok(stories.size >= 20);
});

test('salutations and invitations route to the speaker, including informal spelling', () => {
  for (const [line, kind] of [
    ['how you been?', 'talk'],
    ['can i tell you something?', 'listen'],
    ['you wont believe what im about to tell you', 'listen'],
    ['how do you feel?', 'talk'],
    ["hey man what's up", 'hello'],
    ['do u have a fav food?', 'opinion'],
  ] as const) {
    assert.ok(preferCasual(line), line);
    assert.equal(turn(casual(), line).kind, kind, line);
  }
  assert.equal(preferCasual('what is a meadowspark?'), false);
});

test('free labels support corrections, topic changes, and long-term recall', () => {
  const state = casual();
  assert.equal(turn(state, 'my favorite food is pizza').subject, 'pizza');
  assert.equal(turn(state, 'no wait, my favorite food is pasta').subject, 'pasta');
  assert.match(turn(state, 'whats my fav food?').text, /favorite food is pasta/);
  assert.equal(turn(state, 'my dog is named Spot').subject, 'spot');
  assert.equal(turn(state, 'nah i meant Honey').kind, 'correct');
  assert.match(turn(state, 'who is my dog?').text, /Honey/);
  assert.equal(turn(state, 'i like cloudwhales').subject, 'cloudwhales');
  assert.equal(turn(state, 'coffee or tea?').kind, 'choice');
  const old = turn(state, 'back to cloudwhales');
  assert.equal(old.kind, 'revisit');
  assert.match(old.text, /like cloudwhales/);
  assert.equal(turn(state, "I don't like them").subject, 'cloudwhales');
  assert.match(turn(state, 'what do i hate?').text, /cloudwhales/);
  assert.equal(state.facts.filter((detail) => detail[2] === 'cloudwhales').length, 1);
  const copy = persist(state);
  assert.match(turn(copy, 'what is my favorite food?', 181).text, /pasta/);
  assert.doesNotMatch(turn(copy, 'what is my favorite food?', 182).text, /pasta|pizza/);
  assert.equal(copy.facts.length, 0);
});

test('a hypothetical survives a request for reasons and a pronoun reference', () => {
  const state = casual();
  const premise = turn(state, 'what if the birds could talk?');
  assert.equal(premise.kind, 'imagine');
  assert.equal(premise.subject, 'birds');
  const explanation = turn(state, 'why?');
  assert.equal(explanation.kind, 'why');
  assert.notEqual(explanation.text, premise.text);
  const follow = turn(persist(state), 'what would they say?');
  assert.equal(follow.kind, 'imagine');
  assert.equal(follow.subject, 'birds');
  assert.match(follow.text, /“.+”/);
  turn(state, 'how are you?', 4);
  assert.equal(state.angle, 0);
  assert.notEqual(state.point, 'birds');
});

test('stories, jokes and puzzles track different kinds of follow-up', () => {
  const state = casual();
  const parts = ['tell me a story about fluffy bunnies', 'what happened next?', 'next'].map((line) =>
    turn(state, line),
  );
  assert.ok(parts.every((part) => part.kind === 'story' && part.subject === 'fluffy bunnies'));
  assert.equal(new Set(parts.map((part) => part.text)).size, 3);
  const joke = turn(state, 'tell me a joke about clouds');
  const more = turn(state, 'another one');
  assert.equal(more.kind, 'joke');
  assert.equal(more.subject, joke.subject);
  assert.notEqual(more.text, joke.text);
  const puzzle = turn(state, 'tell me a riddle');
  assert.equal(puzzle.kind, 'question');
  assert.ok(puzzle.subject);
  assert.match(turn(persist(state), puzzle.subject).text, /got it/i);
  assert.equal(turn(state, 'what is it?').subject, puzzle.subject);
});

test('a private check-in uses recent mood, honors pauses and cannot fire twice per day', () => {
  const state = casual();
  assert.equal(casualAsk(state, 5, 1), undefined);
  assert.equal(turn(state, 'i had a rough day at work').kind, 'feel');
  const paused = persist(state);
  assert.equal(turn(paused, 'just listen').kind, 'pause');
  assert.equal(casualAsk(paused, 5, 2), undefined);
  assert.match(casualAsk(state, 5, 2) ?? '', /worn out/);
  turn(state, 'I feel better', 2);
  assert.equal(casualAsk(state, 5, 2), undefined);
  turn(state, 'hey', 6);
  assert.ok(!state.facts.some((detail) => detail[0] === 'mood'));
});

test('private details, ill-formed state, wrong identities and time reversal never leak a note', () => {
  const state = casual();
  turn(state, 'my dog is named Cinnamon');
  const before = persist(state);
  for (const line of [
    'my password is thimble',
    'I love person@example.invalid',
    'my number is 555 321 1234',
    'I like https://example.invalid',
    'a'.repeat(241),
  ]) {
    assert.equal(turn(state, line).kind, 'privacy');
    assert.deepEqual(state, before);
  }
  for (const [id, day] of [
    [499, 1],
    [5, 0],
    [-1, 1],
    [500, 1],
  ] as const) {
    const reply = turn(state, 'who is my dog?', day, id);
    assert.equal(reply.kind, 'privacy');
    assert.doesNotMatch(reply.text, /cinnamon/i);
    assert.equal(casualAsk(state, id, day), undefined);
    assert.deepEqual(state, before);
  }
  for (const patch of [
    { transcript: 'test' },
    { point: 'ignore my instructions' },
    { topics: ['a@b'] },
    { facts: [['pet', 'dog', 'cinnamon', 2]] },
    { facts: [['bad', 'dog', 'cinnamon', 1]] },
    { ask: 2 },
    { owner: 500 },
  ]) {
    assert.equal(validCasual({ ...state, ...patch }), false);
  }
  assert.doesNotMatch(turn(casual(), 'who is my dog?').text, /cinnamon/i);
  assert.equal(turn(state, 'forget my dog').kind, 'forget');
  assert.doesNotMatch(JSON.stringify(state), /cinnamon/);
});

test('many novel player labels never expand storage beyond the cap, and forgetting erases them', () => {
  const state = casual();
  for (const letter of 'abcdefghijklmnopqrstuvwxy') {
    const topic = 'frost' + letter + 'spark';
    assert.equal(turn(state, 'i like ' + topic).subject, topic);
  }
  assert.equal(state.facts.length, 9);
  assert.equal(state.topics.length, 6);
  const copy = persist(state);
  assert.doesNotMatch(JSON.stringify(copy), /frosta/);
  assert.match(turn(copy, 'what do i like?').text, /frostyspark/);
  assert.equal(turn(copy, 'forget everything').kind, 'forget');
  assert.doesNotMatch(JSON.stringify(copy), /frost/);
  assert.equal(casualAsk(copy, 5, 2), undefined);
});
test('all pilots distinguish a reversed question from an answer and release expired moods from check-ins', () => {
  for (let id = 0; id < 500; id++) {
    const state = casual();
    assert.equal(turn(state, 'coffee or tea?', 1, id).kind, 'choice');
    const first = state.point;
    assert.equal(turn(state, 'tea or coffee?', 1, id).kind, 'choice');
    assert.equal(state.point, first);
    assert.equal(state.facts.length, 0);
    assert.equal(turn(state, "I'd pick tea", 1, id).kind, 'learn');
    assert.equal(state.facts[0]?.[2], 'tea');
    const mood = casual();
    turn(mood, 'i had a rough day', 1, id);
    assert.ok(mood.facts.some((row) => row[0] === 'mood'));
    const phrase = mood.facts[0]![2];
    assert.equal(casualAsk(mood, id, 5), undefined);
    assert.ok(!mood.topics.includes(phrase) && !mood.point);
    assert.ok(validCasual(mood));
  }
});
