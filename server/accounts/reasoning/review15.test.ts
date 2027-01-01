import assert from 'node:assert/strict';
import { test } from 'node:test';
import { converse, notebook, validNotebook } from '../commandOpen.ts';
function session() {
  let book = notebook(),
    day = 0;
  return {
    get book() {
      return book;
    },
    say: (words: string) => {
      const reply = converse(book, 227, ++day, words);
      const loaded: unknown = JSON.parse(JSON.stringify(book));
      assert.ok(validNotebook(loaded));
      book = loaded;
      assert.ok(validNotebook(book), JSON.stringify(book.review));
      return reply;
    },
  };
}
test('checks a chain again when its premise is corrected, including after restore', () => {
  const run = session(),
    { say } = run;
  say('A mira is a luma.');
  say('A luma can sing.');
  assert.equal(say('Can a mira sing?').answer, 'yes');
  assert.match(say('How sure are you?').text, /inferred.*luma/);
  assert.match(say('Actually a luma cannot sing.').text, /luma.*mira.*can’t sing/);
  assert.match(say('Why did you change your mind?').text, /could sing.*can’t sing/);
  assert.equal(say('Can a mira sing?').answer, 'no');
  assert.match(say("That's wrong").text, /check/);
  assert.match(say('How certain are you?').text, /challenged/);
  const old = JSON.stringify(run.book.memory12?.rows);
  assert.match(say('Can a mira sing?').text, /disputed/);
  assert.equal(JSON.stringify(run.book.memory12?.rows), old);
  say('Actually a mira can sing.');
  assert.equal(say('Can a mira sing?').answer, 'yes');
  assert.match(say('Are you sure?').text, /told me/);
});
test('counts out of sample forecasts only on direct evidence, never on repetition or disagreement', () => {
  const run = session(),
    { say } = run;
  say('A wisp can glow and float.');
  say('A glint can glow and float.');
  say('A mica can float.');
  for (let i = 0; i < 3; i++) assert.equal(say('Predict whether mica can glow.').answer, 'yes');
  assert.equal(run.book.review?.bets.length, 1);
  assert.match(say('Is that a guess?').text, /guess/);
  assert.ok(!run.book.memory12?.rows.some((row) => row[0] === 'mica' && row[2] === 'glow'));
  say('I disagree.');
  say('A flit can glow.');
  assert.equal(run.book.review?.score[1], 0);
  assert.match(say('Actually mica cannot glow.').text, /guessed.*can’t glow/);
  say('Actually mica cannot glow.');
  assert.deepEqual(run.book.review?.score, [0, 1]);
  assert.match(say('What is your track record?').text, /0 of 1/);
  assert.equal(say('Predict whether mica can glow.').kind, 'uncertain');
  say('A sol can float.');
  assert.equal(say('Predict whether sol can glow.').kind, 'uncertain');
  assert.ok(!validNotebook({ ...run.book, review: { score: [2, 1], bets: [] } }));
  say('Forget everything.');
  assert.equal(run.book.review, undefined);
});
test('previous answers about features stay historical while the current proof changes', () => {
  const { say } = session();
  say('The brass kite is blue.');
  say('What color is the brass kite?');
  assert.match(say('Are you sure?').text, /told me 2 days ago.*the brass kite’s color is blue/);
  say('Now the brass kite is green.');
  assert.match(say('What changed?').text, /blue.*green/);
  assert.match(say('What color was the brass kite originally?').text, /blue/);
  assert.match(say('What color is the brass kite?').text, /green/);
});
test('corrections return to the right prediction and do not bleed into the next subject', () => {
  const run = session();
  for (const line of [
    'A wisp can glow and float.',
    'A glint can glow and float.',
    'A mica can float.',
    'A flit can float.',
    'Predict whether mica can glow.',
    'Predict whether flit can glow.',
  ])
    run.say(line);
  assert.equal(run.book.review?.bets.length, 2);
  const bet = run.book.review.bets[0]!;
  assert.equal(validNotebook({ ...run.book, review: { score: [0, 0], bets: [bet, bet] } }), false);
  assert.equal(validNotebook({ ...run.book, review: { score: [0, 0], bets: [], changed: Array(2) } }), false);
  run.say('Actually mica cannot glow.');
  assert.equal(run.book.review?.last?.[0], 'mica');
  assert.match(run.say('Why did you change your mind?').text, /mica/);
  assert.match(run.say('Are you sure?').text, /told me.*mica/);
  run.say('The wheel is red.');
  run.say('What color is the wheel?');
  assert.doesNotMatch(run.say('What changed?').text, /mica|flit/);
});
test('disagreement never becomes a new property and reconfirmation retires the challenge', () => {
  const run = session();
  const { say } = run;
  say('Rose is blue.');
  say('What color is Rose?');
  assert.equal(say("That's wrong.").kind, 'challenge');
  say('Actually Rose is blue.');
  assert.doesNotMatch(say('What color is Rose?').text, /disputed/);
  assert.match(say('Are you sure?').text, /told me.*blue/);
  const saved = JSON.stringify(run.book.memory12?.rows);
  say('I disagree.');
  assert.equal(JSON.stringify(run.book.memory12?.rows), saved);
});
test('do not bet when a class already supplies evidence', () => {
  const run = session();
  for (const line of [
    'A skiff can sing.',
    'A barrel can sing and float.',
    'A boat can sing and float.',
    'A sloop is a skiff.',
    'A sloop can float.',
  ])
    run.say(line);
  assert.notEqual(run.say('Predict whether sloop can sing.').kind, 'forecast');
  assert.equal(run.book.review?.bets.length ?? 0, 0);
});
test('a source is dated in days a player can count, and a changed mind is told in whole sentences', () => {
  const book = notebook();
  const say = (line: string, day: number) => converse(book, 227, day, line).text;
  say('A heron can swim.', 21000);
  say('Can a heron swim?', 21003);
  assert.equal(
    say('Are you sure?', 21003),
    'You told me 3 days ago that a heron can swim. I haven’t independently checked it.',
  );
  assert.equal(
    say('A heron can’t swim.', 21003),
    'I thought a heron could swim. The latest evidence says a heron can’t swim.',
  );
  say('The kite is red.', 21003);
  say('What color is the kite?', 21003);
  assert.equal(
    say('The kite is blue.', 21003),
    'I thought the kite’s color was red. The latest evidence says the kite’s color is blue.',
  );
  say('Biscuit is brown.', 21003);
  say('What color is Biscuit?', 21003);
  assert.match(say('Are you sure?', 21003), /told me today that Biscuit’s color is brown/);
});
