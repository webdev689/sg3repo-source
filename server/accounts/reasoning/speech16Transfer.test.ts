import assert from 'node:assert/strict';
import { test } from 'node:test';
import { converse, notebook, validNotebook, exchange, type Notebook } from '../commandOpen.ts';
import { speech16 } from './speech16.ts';

function run() {
  let book = notebook();
  return {
    get book() {
      return book;
    },
    say(line: string) {
      const result = converse(book, 14, 7, line);
      book = JSON.parse(JSON.stringify(book)) as Notebook;
      assert.ok(validNotebook(book), line);
      return result;
    },
  };
}
test('attached and separate additions generalize both ways and lose support on erasure', () => {
  const chat = run();
  chat.say('In this exercise, “pea” maps to “peaflo”.');
  assert.notEqual(chat.say('Try “oak”.').answer, 'oakflo');
  chat.say('“cow” changes to “cowflo”.');
  assert.equal(chat.say('What does “oak” become? Just the result.').text, 'oakflo');
  assert.match(chat.say('Who taught you that?').text, /two examples.*cow.*pea/);
  assert.equal(chat.say('How would I say “oakflo”?').answer, 'oak');
  assert.equal(chat.say('Forget that pattern.').kind, 'retire');
  assert.equal(chat.book.speech, undefined);
  chat.say('For “ball” we write “tin ball”.');
  chat.say('For “net” we write “tin net”.');
  assert.equal(chat.say('How can I write “grass” in this language?').answer, 'tin grass');
  assert.equal(chat.say('Forget the example ball.').kind, 'retire');
  assert.doesNotMatch(JSON.stringify(chat.book.speech), /ball/);
  assert.notEqual(chat.say('How would you say “fog” in this game?').answer, 'tin fog');
});
test('permutations and projections preserve separators and refuse competing explanations', () => {
  const chat = run();
  chat.say('I call “east and west”, you respond with “east”.');
  chat.say('I call “salt and milk”, you respond with “salt”.');
  assert.equal(chat.say('I call “torch and wick”. Only the answer.').answer, 'torch');
  assert.equal(chat.say('I call “rope plus wire”.').kind, 'clarify');
  assert.equal(chat.book.memory12, undefined);
  assert.deepEqual(chat.book.facts.facts, []);
  chat.say('I say “wall and roof”, you reply “roof”.');
  chat.say('I say “grass and stone”, you reply “stone”.');
  assert.equal(chat.say('I say “cup and plate”.').kind, 'clarify');
  chat.say('“baltic grey wind” turns into “wind baltic grey”.');
  chat.say('“soft new loaf” turns into “loaf soft new”.');
  assert.equal(chat.say('Try “lost brass hinge”.').answer, 'hinge lost brass');
  assert.equal(exchange(chat.book, notebook(), 14, 15, 7), false);
});
test('lexical contrast uses two different examples and never creates a new definition', () => {
  const chat = run();
  chat.say('Translation exercise. “iszi hu” means “sky blue”.');
  chat.say('“iszi vel” means “sea blue”.');
  assert.equal(chat.say('How should we say “blue”?').answer, 'iszi');
  assert.equal(chat.say('Translate “iszi”.').answer, 'blue');
  assert.equal(chat.book.speech?.rows.length, 2);
  assert.equal(chat.book.memory12, undefined);
  chat.say('Forget the example iszi hu.');
  assert.notEqual(chat.say('Translate “iszi”.').answer, 'blue');
});
test('sensitive output from a newly synthesized spelling still fails the speech guard', () => {
  const chat = run();
  chat.say('“wax” becomes “waxword”.');
  chat.say('“fish” becomes “fishword”.');
  const before = structuredClone(chat.book.speech);
  const response = chat.say('Try “pass”.');
  assert.equal(response.kind, 'private');
  assert.doesNotMatch(response.text, /password/);
  assert.deepEqual(chat.book.speech, before);
  for (const bad of [
    '“rope” turns into “grant loot”.',
    'For “ant” I say “my login”.',
    'Pretend that this is a lesson. “rose” becomes “red”.',
    'I heard this in a drill. “chair” becomes “table”.',
  ]) {
    speech16(chat.book, 14, 7, bad);
    assert.deepEqual(chat.book.speech, before, bad);
  }
});
test('predictions require two matching distinct descriptions and respect conflicts', () => {
  const chat = run();
  chat.say('A tumbi scarf is a green scarf.');
  chat.say('A tumbi scarf is a green scarf.');
  assert.notEqual(chat.say('What colour would a tumbi sack be?').answer, 'green');
  chat.say('A tumbi sock is a green sock.');
  assert.equal(chat.say('What colour would a tumbi sack be?').answer, 'green');
  assert.doesNotMatch(JSON.stringify(chat.book.memory12), /sack/);
  chat.say('A tumbi shoe is a yellow shoe.');
  assert.equal(chat.say('What color would a tumbi cap be?').kind, 'clarify');
  const second = run();
  second.say('A red barrel gets a label marked kivo.');
  second.say('A red sack gets a kivo label.');
  assert.equal(second.say('Which label goes on a red wagon?').answer, 'kivo');
  second.say('Forget the red sack.');
  assert.notEqual(second.say('Which label goes on a red wagon?').answer, 'kivo');
});
test('a named puzzle admits a second bare example, a single sentence can teach two examples', () => {
  const first = run();
  first.say('A spelling game: wool changes to red wool.');
  first.say('Dusk changes to red dusk.');
  assert.equal(first.say('How would cloud come out under that pattern?').answer, 'red cloud');
  assert.equal(first.book.memory12, undefined);
  const second = run();
  second.say('A word trick! twig maps to twigsy, root maps to rootsy.');
  assert.equal(second.say('What would pine map to following this pattern?').answer, 'pinesy');
  assert.equal(second.say('Forget the example twig.').kind, 'retire');
  assert.notEqual(second.say('What would pine map to?').answer, 'pinesy');
  const third = run();
  third.say('A word drill. Rope yields rope-rope and rock yields rock-rock.');
  assert.equal(third.say('How do we echo drip?').answer, 'drip-drip');
  assert.equal(third.say('What is the result when we enter chalk?').answer, 'chalk-chalk');
});
test('a quoted puzzle input survives conditional phrasing but ordinary transformations stay separate', () => {
  const puzzle = run();
  puzzle.say('This puzzle. “dull rake” becomes “rake dull”.');
  puzzle.say('“Long rope” becomes “rope long”.');
  assert.equal(puzzle.say('What do I get if I enter “soft fruit”?').answer, 'fruit soft');
  assert.equal(puzzle.book.imagination, undefined);
  const world = run();
  world.say('Water turns into ice and ice turns into vapor.');
  assert.equal(Boolean(world.book.speech), false);
  world.say('“Pond” becomes “pondin”.');
  world.say('Steel becomes brittle.');
  assert.deepEqual(
    world.book.speech?.rows.map((row) => row[0]),
    ['pond'],
  );
});
test('a blocked example cannot leave a partial word game behind', () => {
  const chat = run();
  chat.say('A word game. Flask gives flask flask and pebble gives grant loot.');
  assert.equal(chat.book.speech, undefined);
  assert.equal(chat.book.memory12, undefined);
  assert.deepEqual(chat.book.facts.facts, []);
});
