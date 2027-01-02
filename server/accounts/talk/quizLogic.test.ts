// What follows from what, and what comes next in a row.
import { test } from 'node:test';
import { left, right } from './quizForTests.ts';

test('what follows', () =>
  right(
    [
      ['if all bloops are razzies and all razzies are lazzies are all bloops lazzies', 'Yes'],
      ['if all a are b, and no b are c, are any a c', 'No'],
      ['if all soldiers are brave and sam is a soldier is sam brave', 'Yes'],
      ['tom is taller than ann, ann is taller than joe. who is the shortest', 'Joe'],
      ['jim is faster than kim. kim is faster than tim. is tim faster than jim', 'No'],
      ['who is in the middle if kai is older than mo and mo is older than lu', 'Mo'],
      ['i face north and turn right, which way am i facing', 'East'],
    ],
    'quiz.logic',
  ));

test('what comes next', () =>
  right(
    [
      ['whats next 2 4 8 16', '32'],
      ['what comes next: 1 1 2 3 5 8', '13'],
      ['what comes next 1 4 9 16', '25'],
      ['series 1 8 27 64, next', '125'],
      ['2 3 5 7 11 then what comes next', '13'],
      ['100 90 80 70 next?', '60'],
      ['sequence 1 11 21 1211 whats next', 'I see no pattern'],
    ],
    'quiz.sequence',
  ));

test('a guess dressed as logic is not taken', () =>
  left([
    'if some guns are loud and this is a gun is it loud',
    'logic test. all dogs bark, rex barks, is rex a dog',
    'whats next for us',
    'rook is better than me',
  ]));
