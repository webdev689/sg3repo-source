// Sums, percentages, roots and questions about numbers, in words and digits.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { left, right } from './quizForTests.ts';
import { solveSum, sumIn } from './quizSums.ts';
import { plainly } from './quizWords.ts';

test('sums in digits and in words', () =>
  right(
    [
      ['whats 17 times 4', '68'],
      ['12 x 12 is?', '144'],
      ['can u tell me what 340 minus 85 is', '255'],
      ['fifteen plus twenty seven', '42'],
      ['im too tired for this, whats 8 x 6 + 2', '50'],
      ['ten minus three times two, whats that', 'Four'],
      ['7/2?', '3.5'],
      ['seven eights', '56'],
      ['half of 90 is how much', '45'],
      ['how many times does 6 go into 50', 'Eight times, with two left over'],
      ['calculator is dead. 250 plus 250 plus 90', '590'],
      ['do my math for me, 1500 minus 675', '825'],
      ['quick, 9 times 7', '63'],
      ['how much is 3 dozen', '36'],
      ['waht is 25 tiems 4', '100'],
    ],
    'quiz.sum',
  ));

test('nothing divides by nothing, and a tenth is a tenth', () => {
  right([['whats 0.1 plus 0.2', '0.3']]);
  right([['what is 5 divided by 0', "You can't"]]);
});

test('percentages', () =>
  right(
    [
      ['whats 20 percent of 150', '30'],
      ['30 out of 40 as a percentage', '75 percent'],
      ['200 plus 10 percent', '220'],
      ['if something is 80 and its 25% off what do i pay', '60'],
      ['120 is 60 percent of what number', '200'],
      ['from 50 to 65 how much percent is that', '30 percent up'],
      ['i got 17 out of 20 what percent is that', '85 percent'],
      ['in percent what is 1/8', '12.5 percent'],
      ['increase 400 by 5%', '420'],
    ],
    'quiz.percent',
  ));

test('roots and powers', () =>
  right(
    [
      ['square root of 81', 'Nine'],
      ['whats the square root of 2', 'About 1.41'],
      ['cube root of 27', 'Three'],
      ['2 to the power of 10', '1,024'],
      ['20 squared minus 1', '399'],
    ],
    'quiz.root',
  ));

test('what a number is', () =>
  right(
    [
      ['is 91 prime', 'No. Seven times 13'],
      ['is 97 a prime number', 'Yes'],
      ['is 1 prime', 'No'],
      ['which is bigger 0.9 or 0.11', '0.9'],
      ['whats bigger 3/4 or 2/3', '3/4'],
      ['average of 4, 8 and 12', 'Eight'],
      ['what number is XL', '40'],
      ['13 in binary', '1101'],
      ['is 15 a multiple of 4', 'No. Three left over'],
    ],
    'quiz.number',
  ));

test('a sum somebody did themselves', () =>
  right(
    [
      ['7 times 8 is 54 right?', 'No. 56'],
      ['6 x 7 = 42 right', 'Yes. 42'],
      ['is 8 times 7 54 or 56', '56'],
      ['half of 70 is 35, yes or no', 'Yes. 35'],
      ['does 45 plus 65 make 100', 'No'],
    ],
    'quiz.check',
  ));

test('numbers that are no sum are left alone', () =>
  left([
    'its minus 15 outside',
    'we won 3 2 last night',
    'i have 12 medpacks',
    'level 5 was hard',
    'me and 3 friends are on tonight',
    'room 12',
  ]));

test('a sum is found inside other words, with what stands on each side of it', () => {
  assert.equal(sumIn('so 4 * 5 then')?.value, 20);
  assert.equal(solveSum(plainly('whats 17 times 4'), '')?.value, 68);
});
