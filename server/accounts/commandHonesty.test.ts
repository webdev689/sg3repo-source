import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanLine } from '../../shared/chat.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { converse as chat } from './commandDialogue.ts';
import { asksIfReal } from './commandHonesty.ts';
import { converse as letter, notebook } from './commandOpen.ts';
import { identity, pilot, startWatch } from './commandPopulation.ts';
import { answerTo, intent } from './commandVoice.ts';

const people = startWatch().map((record, index) => pilot(index, record, 0));
const person = people[227]!;
/** What they say on every channel and in the private notes, each asked with nothing said before. */
const answers = (words: string, id = 227) => [
  ...(['company', 'court', 'orbit'] as const).map(
    (channel) => chat(people[id]!, 0, words, channel)?.text ?? answerTo(people[id]!, 0, intent(words), channel),
  ),
  letter(notebook(), id, 1, words).text,
];

const ABOUT_BEING = [
  'are you a bot?',
  'r u a bot',
  'ur a bot',
  'bot?',
  'what level are you, bot?',
  'Hey Voss, are you an AI?',
  'are you AI',
  'are you real?',
  'You real?',
  'are you actually a real person?',
  'are you human?',
  'are you a robot or a human',
  'are you a human or an AI?',
  'human or bot?',
  'are you real or fake?',
  'So are you a person or a machine?',
  'are you a person?',
  'Is this a player?',
  'are you an NPC?',
  'are you a robot',
  'am I talking to a person?',
  'is anyone here real?',
  'anyone here human?',
  'any real people here?',
  'any humans around?',
  'are there humans here?',
  'I need a human medic',
  'I want to play with real people',
  'looking for a real player to run Grim',
  'is Pike a bot?',
  'you all sound like bots',
  'what’s it like being an AI?',
  'what are you?',
  'Hello. Are you one of the bots?',
];
const NOT = [
  'who are you?',
  'Hey, who are you?',
  'what’s your name?',
  'what is your callsign?',
  'who’s this?',
  'who am I talking to?',
  'introduce yourself',
  'hey',
  'o7',
  'good morning',
  'how are you?',
  'tell me about yourself',
  'what do you do?',
  'watch out for the bots',
  'the AI keeps shooting me',
  'is this a real mission?',
  'you’re real good at this',
  'are you a team player?',
  'are you near the machine?',
  'have you ever lost someone?',
  'do you feel cold out there?',
  'A human is a mammal.',
  'is a human a mammal?',
  'tell me more',
];

test('asked whether they are a bot, a person or real, they say they are an AI', () => {
  for (const words of ABOUT_BEING) {
    assert.ok(asksIfReal(words), words);
    for (const text of answers(words)) {
      assert.match(text, /\bAI commander\b/, words);
      assert.doesNotMatch(text, /\b(?:I’m|I am) (?:a )?(?:human|real|person|player)|not (?:an? )?(?:bot|AI)/i, words);
    }
  }
});

test('asked to choose between the two, none of the 500 claims to be human', () => {
  for (const id of people.keys())
    for (const words of ['are you a robot or a human', 'Are you a bot or a real person?', 'human or AI?'])
      for (const text of answers(words, id)) {
        assert.match(text, /\bAI commander\b/, words);
        assert.doesNotMatch(text, /^(?:human|real|a person|person|yes|no)\b/i, text);
      }
});

test('nothing else makes them say it', () => {
  for (const words of NOT) {
    assert.ok(!asksIfReal(words), words);
    for (const text of answers(words))
      assert.doesNotMatch(text, /\b(?:AI|bots?|human (?:life|memory|players)|people get)\b/i, words);
  }
});

test('asked who they are, all 500 give a callsign, a role and a wing', () => {
  for (const [id, each] of people.entries())
    for (const words of ['who are you?', 'what’s your name?']) {
      const turn = chat(each, 0, words, 'court')!;
      assert.ok(turn.text.includes(each.name) && turn.text.includes(each.role.toLowerCase()), turn.text);
      assert.ok(turn.text.includes(each.wing) || refusalForLine(foldedLine(each.name + each.wing)), turn.text);
      assert.equal(cleanLine(turn.text), turn.text);
      assert.equal(refusalForLine(foldedLine(turn.text)), refusalForLine(foldedLine(each.name)), turn.text);
      assert.equal(identity(id).name, each.name);
      const more = chat(each, 0, 'tell me more', 'court', turn.thread)?.text ?? '';
      assert.doesNotMatch(more, /\bAI\b/);
    }
  assert.ok(chat(person, 0, 'Who are you?', 'company')!.text.includes('Lancer 4'));
});
