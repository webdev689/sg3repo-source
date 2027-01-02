// Whole talks: answers carried on, doubted, explained and swapped, and everything else left alone.
import { test } from 'node:test';
import { left, right } from './quizForTests.ts';

test('a sum is carried on from its answer', () =>
  right([
    ['whats 17 times 4 // now double it', '136'],
    ['whats 17 times 4 // now double it // and minus 6', '130'],
    ['whats 17 times 4 // now double it // and minus 6 // 10% of that', '13'],
  ]));

test('it stands by what is right, and says how it got there', () =>
  right([
    ['whats 17 times 4 // are you sure', 'Sure. 68'],
    ['whats 17 times 4 // i thought it was 64', 'Still 68'],
    ['whats 17 times 4 // how did you get that', 'Four times 10 is 40'],
    ['capital of peru // i thought it was cusco', 'Still Lima'],
    ['whats 2+2 // no its 5', 'Still four'],
    ['i have 200 and need 560. i get 60 a mission. how many missions // how many was it again', 'Six missions'],
  ]));

test('the same question of something else', () =>
  right([
    ['capital of peru // what about chile', 'Santiago'],
    ['what do you call a group of crows // and lions', 'A pride'],
    ['whats 20% of 150 // and 200', '40'],
    ['how many days in february // and march', '31'],
  ]));

test('a question inside a longer line is found', () =>
  right([
    ['hey commander im doing homework with my kid, whats 56 divided by 7', 'Eight'],
    ['Good evening. Could you please tell me the capital of Ghana?', 'Accra'],
  ]));

test('talk of the game, of them and of the commander is left to the others', () =>
  left([
    'hi',
    'how are you',
    'are you sure',
    'why',
    'how many regions do we hold on ember',
    'who is winning the war',
    'how many times have you died',
    'are you an ai',
    'i lost two soldiers today',
    'how old are you',
    'what should i buy next',
    'double or nothing',
    'whats up',
    'we did it in 20 minutes',
    'what time do you sleep',
    'what does the medic do',
    'tell me about yourself',
    'is it worth it',
    'my dad turned 60 last week',
    'thats half the fun',
  ]));
