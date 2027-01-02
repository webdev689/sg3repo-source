// One measure turned into another.
import { test } from 'node:test';
import { left, right } from './quizForTests.ts';

test('units', () =>
  right(
    [
      ['how many feet in a mile', '5,280'],
      ['5 miles in km', 'About eight kilometers'],
      ['whats 70 f in c', 'About 21 Celsius'],
      ['100 celsius in fahrenheit', '212'],
      ['minus 10 celsius in f', '14 Fahrenheit'],
      ['6 foot 2 in cm', 'About 188'],
      ['how tall is 180cm in feet', 'About five foot eleven'],
      ['how many seconds in a day', '86,400'],
      ['150 pounds in kilos', 'About 68 kilos'],
      ['how many weeks in a year', '52 weeks'],
      ['how many liters in a gallon', 'About 3.8 in an American gallon'],
    ],
    'quiz.unit',
  ));

test('a measure that is only told is left alone', () =>
  left(['i ran 5 miles today', 'its 30 degrees here', 'how many miles did you fly', 'i lost 10 pounds']));
