// How long it is from one time to another, and what the clock says after so long.
import { test } from 'node:test';
import { left, right } from './quizForTests.ts';

test('how long', () =>
  right(
    [
      ['i went to bed at 11 and woke up at 7 how long did i sleep', 'Eight hours'],
      ['how long is it from 9:15 to 11:45', 'Two and a half hours'],
      ['my shift is 2pm to 10pm how many hours', 'Eight hours'],
      ['its 10:40 and i need to be up at 6 how much sleep do i get', 'Seven hours and 20 minutes'],
      ['its quarter to 2 and my alarms at 6, how long is that', 'Four and a quarter hours'],
      ['from 22:00 to 07:00 how long', 'Nine hours'],
      ['i came online at 7 and now its 10:20 how long have i been on', 'Three hours and 20'],
      ['its half 1 and i have to get up at 5, how much sleep is that', 'Three and a half hours'],
      ['what is 2 hours 15 minus 40 minutes', 'An hour and 35 minutes'],
    ],
    'quiz.clock_span',
  ));

test('when', () =>
  right(
    [
      ['if i start at 10pm and play 3 hours when do i stop', '1 am'],
      ['what time is it 90 minutes after 3', '4:30'],
      ['45 minutes before 8', '7:15'],
      ['whats 14:30 in normal time', '2:30 pm'],
      ['what is quarter past 8 pm in 24 hour', '20:15'],
      ['i wake at 7 and want 8 hours sleep, when should i go to bed', "11 o'clock, and no later"],
      ['what time do i get up if i sleep at 1 for 7 hours', "8 o'clock."],
      ['flight at 6am, be there 2 hours before, what time is that', '4 am'],
      ['i need to leave at 7:15 and need 40 minutes to get ready, when do i get up', '6:35'],
      ['if its 8:15 what time was it 30 minutes ago', '7:45.'],
      ['we start at 8 and each round is 25 minutes, when is round 3 over', '9:15'],
      ['set off at 5, 3 hours of driving, one hour of break, when are we there', "9 o'clock"],
      ['a run is 25 minutes and its twenty to twelve, when would i be done', '12:05'],
      ['how many 20 minute runs fit between 9 and 10:30', 'Four, with ten minutes spare'],
      ['its ten to eleven and im up at 6 // a mission is about 20 minutes. so when would i be done', '11:10'],
    ],
    'quiz.clock_end',
  ));

test('a time by itself asks nothing', () =>
  left(['its 3am and i cant sleep', 'be back at 9', 'i slept 4 hours', 'how long have you been up']));
