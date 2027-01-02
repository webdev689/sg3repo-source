// Dates, weekdays and months, with the day taken from the talk and never from a clock.
import { test } from 'node:test';
import { left, right } from './quizForTests.ts';

test('today is the day of the talk: Tuesday, January 5th, 2027, at 22:00', () =>
  right(
    [
      ['what day is it today', 'Tuesday'],
      ['what is the date today', 'Tuesday, January 5th'],
      ['what day is tomorrow', 'Wednesday'],
      ['what year is it', '2027'],
      ['whats the time', '22:00 UTC'],
    ],
    'quiz.today',
  ));

test('how far off a date is', () =>
  right(
    [
      ['how many days between march 3 and march 20', '17 days'],
      ['how many days til christmas', '354 days'],
      ['how many days until the 20th', '15 days'],
      ['i was born in 2001 how old am i', '26, or 25'],
      ['how old will i be in 2040 if i was born in 2000', '40, or 39'],
      ['born in 85, how old is that', '42, or 41'],
      ['what day of the week is christmas', 'A Saturday'],
      ['what day was january 1', 'A Friday'],
      ['what day is it in 10 days', 'Friday, January 15th'],
      ['how many years from 1987 to now', '40'],
    ],
    'quiz.date_span',
  ));

test('days, months and leap years', () =>
  right(
    [
      ['what day comes after thursday', 'Friday'],
      ['how many days in february', '28, or 29'],
      ['was 1900 a leap year', 'No'],
      ['is 2028 a leap year', 'Yes'],
      ['if its tuesday what day will it be in 10 days', 'Friday'],
      ['what is the third month', 'March'],
      ['what month is number 11', 'November'],
      ['does june have 31 days', 'No. 30'],
      ['what day is a week after tuesday', 'Tuesday'],
    ],
    'quiz.calendar',
  ));

test('a day that is only mentioned asks nothing', () =>
  left(['see you on friday', 'my birthday is in march', 'monday was awful', 'what a day']));
