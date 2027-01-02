import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { type HandsOver, takeOut } from '../doors.ts';
import { ROOM_WASM } from '../rooms/roomWasmForTests.ts';
import { minds, Minds, useMinds } from './door.ts';
import { MIND_WASM, MINDS } from './mindForTests.ts';
import { PLAIN } from './natures.ts';
import { about, commanderNumber, lying, missing, MOST_PEOPLE, PEOPLE, playerNumber, whose } from './people.ts';

const rust = (file: string) => readFileSync(new URL(`../../crates/mind/src/${file}`, import.meta.url), 'utf8');

test('a mind is kept as text, and what happens to it while it is open is in what it becomes', () => {
  const first = MINDS.open('blank', PLAIN, (mind) => mind.learn(10, 3, [0, 1, 0], [7, 8]));
  assert.ok(first && first.said.size > 1 && first.said.turn > 0.9, 'it had guessed nothing');
  let text = first.text;
  for (let day = 0; day < 20; day++)
    text = MINDS.open(text, PLAIN, (mind) => mind.learn(20 + day, 3, [0, 1, 0], [7, 8]))!.text;
  const last = MINDS.open(text, PLAIN, (mind) => ({
    guess: mind.expect(3, [7, 8]),
    choice: mind.choose(
      [
        [4, 0],
        [3, 0],
      ],
      [7, 8],
    ),
    why: mind.why(3, 4, [7, 8]),
    times: mind.times(3),
    scenes: mind.scenes(),
    links: mind.links(),
    mood: mind.mood,
  }))!;
  assert.ok(last.said.guess.came[1] > 0.9 && last.said.guess.doubt < 0.1);
  assert.deepEqual(last.said.choice, { act: 3, over: 4 });
  assert.deepEqual(new Set(last.said.why.map(([cue]) => cue)), new Set([0, 7, 8]));
  assert.equal(last.said.times, 21);
  assert.ok(
    last.said.scenes[0]?.when === 10 && last.said.scenes[0].came[1] === 1,
    'the first time is what it remembers',
  );
  assert.deepEqual(last.said.scenes[0].cues, [7, 8]);
  assert.ok(last.said.links.every(({ act, doubt }) => act === 3 && doubt > 0) && last.said.mood > 0);
  assert.equal(last.text, text, 'to look is not to change');
});

test('the door says here what it says to the rules’ own test of it', () => {
  // `crates/mind-wasm/agreed.txt`: words, and on the lines after them what came of them.
  const agreed = readFileSync(new URL('../../crates/mind-wasm/agreed.txt', import.meta.url), 'utf8');
  const exports = new WebAssembly.Instance(MIND_WASM, {}).exports as unknown as HandsOver & {
    reserve(length: number): number;
    mind_say(address: number, length: number): bigint;
  };
  const say = (words: string) => {
    const address = exports.reserve(words.length);
    new Uint8Array(exports.memory.buffer, address, words.length).set(new TextEncoder().encode(words));
    const answer = exports.mind_say(address, words.length);
    exports.release(address, words.length);
    return answer ? new TextDecoder().decode(takeOut(exports, answer)).slice(1) : 'nothing';
  };
  const words = agreed.split('\n').filter((line) => line.startsWith('> '));
  assert.ok(words.length > 80);
  assert.equal(words.map((line) => `${line}\n${say(line.slice(2))}\n`).join(''), agreed);
});

test('a mind nobody can read is none, and one that is shut again leaves room for the next', () => {
  for (const text of ['', 'half a mind', 'a.1.2.'])
    assert.equal(
      MINDS.open(text, PLAIN, () => assert.fail('nobody reads it')),
      null,
    );
  for (let turn = 0; turn < 200; turn++) assert.ok(MINDS.open('born', PLAIN, (mind) => mind.number));
  assert.throws(() => MINDS.open('born', PLAIN, () => assert.fail('a fault of whoever asked')));
  assert.ok(
    MINDS.open('born', PLAIN, (mind) => mind.number),
    'and is shut all the same',
  );
  assert.throws(() => new Minds(ROOM_WASM), /not the mind's door/);
  assert.throws(
    () => MINDS.open('born', { ...PLAIN, sight: 2 }, () => assert.fail('nobody is like that')),
    /opens for nobody/,
  );
});

test('a Worker has minds once it is given them, and an error holds nothing of what they know', () => {
  assert.equal(minds(), null);
  useMinds(MIND_WASM);
  const first = minds();
  assert.ok(first && minds() === first);
  const wrong = () => minds()!.open('blank', PLAIN, (mind) => mind.learn(1, 3, [0, 1, 0], [777_777]));
  assert.throws(wrong, (fault: Error) => /to learn$/.test(fault.message) && !fault.message.includes('777'));
  useMinds(undefined);
  assert.equal(minds(), null);
});

test('a lesson passes from one to another, and the memory does not', () => {
  const teacher = MINDS.open('blank', PLAIN, (mind) => {
    for (let day = 0; day < 20; day++) mind.learn(day, 3, [1, 0, 0], [7]);
  })!.text;
  const pupil = MINDS.open('blank', PLAIN, (own) =>
    MINDS.open(teacher, PLAIN, (other) => {
      other.teach(own, 0.8);
      return [own.expect(3, [7]).came[0], own.scenes().length] as const;
    }),
  )!.said!.said;
  assert.ok(pupil[0] > 0.4 && pupil[0] < 0.9 && pupil[1] === 0, pupil.join());
});

test('on a mission there are only seats, and at home everybody has their own name again', () => {
  const [ada, jon] = [commanderNumber('p12'), playerNumber('an account of somebody')];
  const mind = MINDS.open('blank', PLAIN, (mind) => {
    for (let day = 0; day < 9; day++) for (const one of [ada, jon]) mind.learn(day, 40, [0, 1, 0], [about(one)]);
  })!.text;
  const party = { seats: [jon, null, null, null], gone: [] };
  const sent = MINDS.open(mind, PLAIN, (mind) => mind.sent(party))!.said;
  const people = MINDS.open(sent, PLAIN, (mind) => mind.links().map(({ cue }) => cue))!.said;
  assert.ok(people.includes(48) && people.every((cue) => cue < PEOPLE), 'a seat and nobody else: ' + people.join());
  const home = MINDS.open(mind, PLAIN, (mind) => {
    assert.equal(mind.bring('nonsense', 90, party), false);
    assert.equal(mind.bring(sent, 90, party), true);
    mind.lose(ada);
    return [mind.expect(40, [missing(ada)]).came[1], mind.expect(40, [about(ada)]).came[1]];
  })!;
  assert.ok(home.said[0]! > 0.8 && home.said[1]! < 0.8, 'somebody who is gone is still looked for');
  const clean = MINDS.open(home.text, PLAIN, (mind) => (mind.forget(jon), mind.links()))!.said;
  assert.ok(clean.every(({ cue }) => whose(cue) !== jon) && clean.some(({ cue }) => whose(cue) === ada));
});

test('the numbers people go by are the rules’ own', () => {
  const given = (name: string) => Number(new RegExp(`const ${name}: u16 = (\\d+);`).exec(rust('party.rs'))?.[1]);
  assert.equal(PEOPLE, given('PEOPLE'));
  assert.match(rust('party.rs'), /MOST_PEOPLE: u16 = \(IDEAS - PEOPLE\) \/ 3;/);
  assert.match(rust('lib.rs'), /IDEAS: u16 = 1 << 15;/);
  assert.deepEqual([about(0), missing(0), lying(0), about(1)], [PEOPLE, PEOPLE + 1, PEOPLE + 2, PEOPLE + 3]);
  assert.deepEqual([whose(PEOPLE - 1), whose(lying(4)), whose(32768)], [null, 4, null]);
  for (const account of ['', 'a', 'b', 'an account of somebody']) {
    const number = playerNumber(account);
    assert.ok(number >= 1500 && number < MOST_PEOPLE && number === playerNumber(account), account);
  }
});
