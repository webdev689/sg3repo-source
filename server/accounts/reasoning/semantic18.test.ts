import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse, exchange, notebook, validNotebook, type Notebook } from '../commandOpen.ts';
import { facts12 } from './memory12.ts';
import { cleanLine } from '../../../shared/chat.ts';
function radio() {
  let book = notebook();
  const say = (line: string, day = book.day || 1) => {
    const result = converse(book, 119, day, line);
    assert.equal(cleanLine(result.text), result.text);
    book = JSON.parse(JSON.stringify(book)) as Notebook;
    assert.ok(validNotebook(book));
    return result;
  };
  return {
    say,
    get book() {
      return book;
    },
  };
}
test('the local meaning is unavailable outside its setting, including in reverse and after deletion', () => {
  const { say } = radio();
  say('In the quarry, "hail" means loose rock.');
  assert.equal(say('Outside the quarry, what does hail mean?').kind, 'uncertain');
  assert.doesNotMatch(say('What is the word for loose rock outside the quarry?').text, /hail/i);
  say('Hail means greeting.');
  assert.equal(say('Outside of the quarry, what does hail mean?', 3).answer, 'greeting');
  assert.equal(say('What does hail mean in the quarry?').answer, 'loose rock');
  say('At the quay, hail means a fishing fleet.');
  assert.equal(say('What does hail mean?').kind, 'uncertain');
  assert.equal(say('At the quay, what word means a fishing fleet?').answer, 'hail');
  assert.equal(say('Forget the phrase "hail" in the quarry.').kind, 'retire');
  assert.doesNotMatch(say('In the quarry, what does hail mean?').text, /loose rock/i);
  assert.equal(say('At the quay, what does hail mean?').answer, 'a fishing fleet');
});
test('new settings can be established by arrival or departure and the cue expires', () => {
  const { say } = radio();
  say('In the orchard, "murmur" means wind.');
  say('In the library, "murmur" means silence.');
  say('We are in the library.');
  assert.equal(say('What does murmur mean here?').answer, 'silence');
  say('We walked back to the orchard.');
  assert.equal(say('Here again, what does murmur mean?').answer, 'wind');
  say('We left the orchard.');
  assert.equal(say('What does murmur mean now?').kind, 'uncertain');
  assert.equal(say('What does murmur mean here?', 9).kind, 'uncertain');
});
test('correction and rename replace stale glosses while leaving the other settings intact', () => {
  const room = radio();
  const { say } = room;
  say('A crinkle means a broken wheel.');
  say('At the barn, crinkle means a broken fence.');
  say('I meant a red wheel when I said crinkle.');
  assert.match(say('Outside the barn, what does crinkle mean?').text, /red wheel/i);
  assert.equal(say('At the barn, what does crinkle mean?').answer, 'a broken fence');
  say('We renamed crinkle to scallop.');
  assert.equal(say('What word means a red wheel?').answer, 'scallop');
  assert.doesNotMatch(JSON.stringify(room.book), /broken wheel/);
  assert.equal(say('At the barn, what does crinkle mean?').answer, 'a broken fence');
});
test('concrete examples outvote their own class, never competing siblings', () => {
  const { say } = radio();
  say('All couriers wear blue except Cora, who wears yellow.');
  say('Jiro and Tal are couriers.');
  assert.equal(say('What color does Tal wear?').answer, 'blue');
  assert.equal(say('What does Cora wear?').answer, 'yellow');
  say('Except for Jiro, who wears green.');
  assert.equal(say('What does Jiro wear?').answer, 'green');
  assert.equal(say('What does Tal wear?').answer, 'blue');
  assert.equal(say('What does Cora wear?').answer, 'yellow');
});
test('time, role and activity names disambiguate overlapping expressions', () => {
  const { say } = radio();
  say('For painters, a frame is a canvas.');
  say('For farmers, a frame is a fence.');
  assert.equal(say('In painter slang, what’s a frame?').answer, 'a canvas');
  assert.equal(say('What would the farmers mean by a frame?').answer, 'a fence');
  say('During repairs, brush means a tool.');
  say('When we are walking, brush means bushes.');
  assert.equal(say('While walking, what does brush mean?').answer, 'bushes');
  assert.equal(say('What does brush mean during repairs?').answer, 'a tool');
});
test('conditional reports are descriptions with no delivery and no transfer', () => {
  const room = radio();
  const { say } = room;
  say('When a lantern glows, report to the caretaker.');
  assert.equal(exchange(room.book, notebook(), 119, 77, 1), false);
  say('If the lantern glows amber, report to the sailor instead.');
  assert.equal(say('The lantern glows amber. Who gets the report?').answer, 'sailor');
  assert.equal(say('The lantern glows. Who gets the report?').answer, 'caretaker');
  assert.ok(facts12(room.book).every((row) => row.relation !== 'message'));
});
test('a material exception does not supply an invented alternative', () => {
  const { say } = radio();
  say('A flat disc is steel unless it has a white stripe.');
  say('My flat disc has a white stripe.');
  assert.equal(say('What is my disc made of?').kind, 'uncertain');
  say('White striped discs are brass.');
  assert.equal(say('What is my disc made of?').answer, 'brass');
});
test('unrelated location questions stay out of the dictionary, and mixed private clauses teach nothing', () => {
  const room = radio(),
    { say } = room;
  say('For the record, the spool is in the shed.');
  assert.doesNotMatch(JSON.stringify(room.book), /means at record/);
  say('In our company, turn means send a message.');
  say('For crews, a chant is an admin password.');
  say('In the kitchen, "plume" means his passport.');
  say('Every dog likes bread except Bob, who likes my surname.');
  assert.doesNotMatch(JSON.stringify(room.book), /admin|password|passport|surname|send a message/);
});
test('a one-day exception applies only that day without retiring the usual practice', () => {
  const { say } = radio();
  say('Every cart carries copper.');
  say('The swift is a cart.');
  say('Just for today, the swift carries wool.');
  assert.equal(say('What does the swift carry today?').answer, 'wool');
  assert.equal(say('What does the swift carry tomorrow?').answer, 'copper');
  assert.equal(say('What does the swift carry?', 2).answer, 'copper');
  assert.equal(say('What does the swift carry yesterday?').answer, 'wool');
});
test('a one-day route can be recalled without rewriting a previously observed location', () => {
  const { say } = radio();
  say('The express ferry goes to Foxtrot instead.');
  say('Today only, the express ferry goes to Argo.');
  assert.equal(say('Where does the express ferry go today?').answer, 'argo');
  assert.match(say('Where does the express ferry go tomorrow?').text, /foxtrot/i);
});
