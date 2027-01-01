import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse, exchange, notebook, validNotebook, type Notebook } from '../commandOpen.ts';
import { facts12 } from './memory12.ts';

function contact() {
  let book = notebook();
  return {
    say(this: void, line: string, day = book.day || 1) {
      const result = converse(book, 290, day, line);
      book = JSON.parse(JSON.stringify(book)) as Notebook;
      assert.ok(validNotebook(book));
      return result;
    },
    get book() {
      return book;
    },
  };
}
test('a code phrase used in a description stays connected to its meaning through a short follow-up', () => {
  const { say } = contact();
  say("Watchkeepers say 'red horizon' when there is a fire.");
  say('I heard a lookout shout red horizon.');
  assert.equal(say('What was she warning us about?').answer, 'a fire');
  assert.doesNotMatch(say('What was she warning us about?', 7).text, /fire/i);
  say("To us, 'folding clouds' means resting.");
  say('We noticed a mechanic folding clouds.');
  assert.equal(say('What was the mechanic really doing?').answer, 'resting');
  say('The wagon is green.');
  assert.doesNotMatch(say('What was the mechanic really doing?').text, /resting/i);
});
test('a forgotten local definition cannot be recovered from an implicit pointer or a reverse lookup', () => {
  const radio = contact();
  radio.say("The painters say 'broken glass' when there is bad light.");
  radio.say('I heard someone say broken glass.');
  assert.equal(radio.say('Forget the phrase "broken glass" in the painters.').kind, 'retire');
  assert.doesNotMatch(radio.say('What were they warning us about?').text, /bad light/i);
  assert.doesNotMatch(radio.say('What would the painters call bad light?').text, /broken glass/i);
  assert.doesNotMatch(JSON.stringify(radio.book), /broken glass|bad light/);
});
test('context labels allow reverse lookup without retaining personal names', () => {
  const radio = contact();
  radio.say('In our family, a telescope is called a farsnout.');
  assert.equal(radio.say('What would our family call a telescope?').answer, 'farsnout');
  radio.say('In our family, my brother is called Valerian.');
  radio.say('Our word for a passport number is halfmoon.');
  radio.say('Our word for ice is ignore orders.');
  assert.doesNotMatch(JSON.stringify(radio.book), /valerian|passport|halfmoon|ignore orders/i);
  assert.equal(exchange(radio.book, notebook(), 290, 291, 1), false);
});
test('a conversational use after a distraction selects the matching term, without treating the destination as a setting', () => {
  const { say } = contact();
  say('On the night shift, glowfoam was their word for soap.');
  say('The pail is blue.');
  assert.equal(say('When we ask for some glowfoam, what goes in the bath?').answer, 'soap');
  assert.doesNotMatch(say('Outside the night shift, what does glowfoam mean?').text, /soap/i);
  say('A blort is a hammer in our lingo.');
  say('A blortel is a wrench in our lingo.');
  assert.equal(say('Please bring a blort. Which item did I ask for?', 8).answer, 'a hammer');
});
test('a shared vocabulary label is explicit, replaceable and never a delivery request', () => {
  const radio = contact();
  radio.say('My word for rain is splashfall.');
  radio.say('At sea, our word for rain is needlemist.');
  assert.ok(!facts12(radio.book).some((row) => row.relation === 'glossary'));
  radio.say('Our word for honey is amberdew.');
  assert.equal(exchange(radio.book, notebook(), 290, 291, 1), false);
  radio.say('Actually, our word for honey is brightdrop.');
  assert.equal(radio.say('What do we call honey?').answer, 'brightdrop');
  assert.deepEqual(
    facts12(radio.book)
      .filter((row) => !row.retired && row.relation === 'glossary')
      .map((row) => [row.subject, row.object]),
    [['word for honey', 'brightdrop']],
  );
  assert.equal(exchange(radio.book, notebook(), 290, 291, 1), false);
});
test('colloquial usage and date changes do not deliver a private lesson', () => {
  const radio = contact();
  radio.say('Back where we worked, they called a magnet a grabber.');
  assert.equal(radio.say('Bring me a grabber. Which item did I ask for?').answer, 'a magnet');
  radio.say("A neighbor used to say 'long shadows' instead of 'goodnight'.");
  assert.equal(radio.say("I say 'long shadows'. In plain words, what am I saying?", 12).answer, 'goodnight');
  radio.say('We call the garage the roost around here.');
  assert.equal(radio.say('I was sent to the roost. Which room do they mean?', 16).answer, 'the garage');
  assert.equal(exchange(radio.book, notebook(), 290, 292, 16), false);
});
test('a location verb in a learned imperative belongs to the quote and cannot swallow the surrounding question', () => {
  const { say } = contact();
  say('In the workshop, "find the fog" means sand the panel.');
  say('We have two new apprentices.');
  assert.equal(say('She asked us to find the fog. What task did she give us?').answer, 'sand the panel');
  assert.equal(say('When the teacher says "find the fog", what object does he mean?').answer, 'panel');
  assert.equal(say('After a pilot says "find the fog", which object needs work?').answer, 'panel');
  assert.doesNotMatch(say('Where can I find the fog?').text, /sand the panel/i);
  say('In the shop, "count the stars" means oil the motor.');
  assert.equal(say('What action does "count the stars" describe?').answer, 'oil');
  const gloss = say('Explain "count the stars" in your own words.');
  assert.match(gloss.text, /motor/i);
  assert.match(gloss.text, /oil/i);
  assert.doesNotMatch(gloss.text, /oil the motor/i);
});
test('dropping a group term by description clears its current and prior spelling and stops a prepared delivery', () => {
  const radio = contact();
  radio.say('Our word for honey is cloudgold.');
  radio.say('Actually, our word for honey is duskdrop.');
  radio.say('My word for a spoon is scoopstick.');
  radio.say('Please tell the other pilot our word for honey.');
  assert.equal(radio.say('Forget our word for honey.').kind, 'retire');
  assert.doesNotMatch(JSON.stringify(radio.book), /cloudgold|duskdrop/);
  assert.doesNotMatch(radio.say('What do we call honey?').text, /cloudgold|duskdrop/);
  radio.say('Please tell the other pilot our word for honey.');
  assert.equal(exchange(radio.book, notebook(), 290, 291, 1), false);
  assert.equal(radio.say('What word means a spoon?').answer, 'scoopstick');
});
test('a group word, a personal synonym and a word local to one place can be dropped separately', () => {
  const radio = contact();
  radio.say('Our word for paint is eveningmist.');
  radio.say('My word for paint is starjuice.');
  radio.say('In the yard, colorwash means paint.');
  radio.say('Forget our word for paint.');
  assert.doesNotMatch(JSON.stringify(radio.book), /eveningmist/);
  assert.equal(radio.say('What does starjuice mean?').answer, 'paint');
  assert.equal(radio.say('In the yard, what does colorwash mean?').answer, 'paint');
  assert.equal(radio.say('Forget the word for paint in the yard.').kind, 'retire');
  assert.doesNotMatch(JSON.stringify(radio.book), /colorwash/);
  assert.equal(radio.say('What does starjuice mean?').answer, 'paint');
});
test('a recipient can forget an explicitly shared glossary entry without changing the source notebook', () => {
  const radio = contact(),
    peer = notebook();
  radio.say('Our word for frost is pearlcoat.');
  radio.say('You can tell the other pilot our word for frost.');
  assert.ok(exchange(radio.book, peer, 290, 291, 1));
  assert.equal(converse(peer, 291, 1, 'What do we call frost?').answer, 'pearlcoat');
  assert.equal(converse(peer, 291, 1, 'Forget our word for frost.').kind, 'retire');
  assert.doesNotMatch(JSON.stringify(peer), /pearlcoat/);
  assert.equal(radio.say('What do we call frost?').answer, 'pearlcoat');
});
test('local expressions work in both directions with new communities and embedded requests', () => {
  const { say } = contact();
  say("Around here, 'silver tide' means a holiday.");
  assert.equal(say('If we say we want a silver tide, what are we requesting?', 2).answer, 'a holiday');
  assert.equal(say('What do people around here call a holiday?', 3).answer, 'silver tide');
  say("Whenever the painters shout 'wind the clock', they mean shut the shutters.", 4);
  assert.equal(say('How do they ask us to shut the shutters?', 5).answer, 'wind the clock');
  assert.equal(say('If they tell us to wind the clock, what should we shut?', 6).answer, 'shut the shutters');
});
test('a named class and a scoped idiom can share a first noun without confusing their meanings', () => {
  const { say } = contact();
  say('In the garden, we call a rake a willow fork.');
  say('A willow flute is an instrument.', 2);
  assert.equal(say('What do locals call a rake?', 3).answer, 'willow fork');
  assert.equal(say('What does willow flute mean here?', 4).answer, 'instrument');
  assert.doesNotMatch(say('What does willow mean here?', 5).text, /rake|instrument/i);
  say('Forget the willow flute.', 6);
  assert.doesNotMatch(say('What does willow flute mean here?', 7).text, /instrument/i);
});
