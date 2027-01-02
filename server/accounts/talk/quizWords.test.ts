// Lines made plain, and numbers written the way a person says them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';
import { linesOf, numbersIn, numeral, plainly, tidy } from './quizWords.ts';

test('number words become digits', () => {
  assert.deepEqual(numbersIn(plainly('three hundred and forty minus eighty five')), [340, 85]);
  assert.deepEqual(numbersIn(plainly('two thousand twenty seven')), [2027]);
  assert.deepEqual(numbersIn(plainly('1,500 credits')), [1500]);
});

test('small numbers are said in words and big ones with their commas', () => {
  assert.equal(numeral(7), 'seven');
  assert.equal(numeral(12), 'twelve');
  assert.equal(numeral(13), '13');
  assert.equal(numeral(1_048_576), '1,048,576');
});

test('a sum in tenths comes out in tenths', () => assert.equal(tidy(0.1 + 0.2), 0.3));

test('a line is cut where one thing ends and the next begins', () => {
  const parts = linesOf({ heard: hear('im so tired. whats 4 times 5?') }).flatMap((line) => line.parts);
  assert.ok(parts.includes('what is 4 times 5'), parts.join(' | '));
});
