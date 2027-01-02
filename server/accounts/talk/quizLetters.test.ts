// Letters counted, words spelled and turned around.
import { test } from 'node:test';
import { left, right } from './quizForTests.ts';

test('letters', () =>
  right(
    [
      ["how many r's in strawberry", 'Three'],
      ['how many letters in mississippi', 'Eleven'],
      ['how many vowels in education', 'Five'],
      ['count the e in sleeve', 'Three'],
      ['what letter comes after q', 'R'],
      ['last letter of the alphabet', 'Z'],
      ['how many z in banana', 'Zero'],
    ],
    'quiz.letters',
  ));

test('spelling', () =>
  right(
    [
      ['how do you spell necessary', 'N, E, C, E, S, S, A, R, Y.'],
      ['how do you spell definately', 'D, E, F, I, N, I, T, E, L, Y.'],
      ['spell banana backwards', 'Ananab'],
      ['is racecar a palindrome', 'Yes'],
      ['is banana a palindrome', 'No'],
    ],
    'quiz.spell',
  ));

test('spelling that is only talked about is left alone', () =>
  left(['you spelled that wrong', 'i cant spell', 'send me a letter', 'whats the spell on that door']));
