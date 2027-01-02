// The commander's own mind: the careful take the safe side, some things settle it for anybody, and every trouble that
// people ask about has an answer of its own.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { faults } from '../../../tools/talk/check.ts';
import { hear } from './hear.ts';
import { TOPICS } from './planTopics.ts';
import { personView, viewOf, whoView } from './planViews.ts';
import { isKnown, TROUBLES, whatIf } from './planWhatIf.ts';
import { commander, momentAs } from './talkForTests.ts';

const asked = (line: string, nerve: number) => momentAs(hear(line), [], [], { line, self: { ...commander, nerve } });
const view = (line: string, options: readonly string[], nerve: number) =>
  viewOf(options, line, asked(line, nerve)).pick;

test('nerve decides between the safe side and the other', () => {
  assert.equal(view('hard or brutal', ['hard', 'brutal'], 10), 'hard');
  assert.equal(view('hard or brutal', ['hard', 'brutal'], 90), 'brutal');
});

test('some things settle it for anybody', () => {
  for (const nerve of [10, 50, 90]) {
    assert.equal(view('one mag left. get out or go deeper', ['get out', 'go deeper'], nerve), 'get out');
    assert.equal(
      view('im up at 6. one more or call it a night', ['one more', 'call it a night'], nerve),
      'call it a night',
    );
  }
});

test('of two people they weigh what was said of each', () => {
  const line = 'Bram has been out forty times or Tilly who was never in a mission';
  assert.equal(personView(['Bram', 'Tilly'], asked(line, 10)).pick, 'Bram');
  assert.equal(personView(['Bram', 'Tilly'], asked(line, 95)).pick, 'Tilly');
});

test('a commander never drives the ride of another', () => {
  for (const nerve of [10, 90]) assert.match(whoView('drive', asked('who drives', nerve)).join(' '), /^You/);
});

test('troubles have answers of their own', () => {
  for (const what of ['i go down', 'the left gate goes', 'we get jumped', 'two of them show up', 'the door is locked'])
    assert.ok(isKnown(what), what);
  assert.ok(!isKnown('it is a nice day'));
  for (const way of whatIf('2 show up', true)) assert.doesNotMatch(way, /\b(?:run away|fall back|leave)\b/);
});

test('every reason and every way keeps the laws on dialogue', () => {
  const reasons = TOPICS.flatMap(({ sides }) =>
    sides.flatMap(({ why, when = [] }) => [...why, ...when.flatMap((one) => one.why)]),
  );
  const ways = TROUBLES.flatMap(({ ways, stand = [] }) => [...ways, ...stand]);
  for (const say of [...reasons, ...ways]) assert.deepEqual(faults(say), [], say);
});
