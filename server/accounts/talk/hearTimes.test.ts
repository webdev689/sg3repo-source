import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';

const all = (line: string) =>
  hear(line)
    .entities.filter(({ kind }) => /^(?:day|time|date|span|number|money|distance)$/.test(kind))
    .map(({ kind, text, value, unit }) => [kind, text, value, unit].filter((one) => one !== undefined).join(' '));
const same = (lines: Readonly<Record<string, string[]>>) => {
  for (const [line, found] of Object.entries(lines)) assert.deepEqual(all(line), found, line);
};

test('a clock time is counted in minutes from midnight, with its half of the day where the line has it', () => {
  same({
    'be there at quarter to 2': ['time quarter to 2 105'],
    'starts at 9.30': ['time 9.30 570'],
    'alarm is at 6am': ['time 6am 360 am'],
    '8 in the evening works': ['time 8 in the evening 1200 pm'],
    'its twenty to twelve': ['time twenty to twelve 700'],
    'shall we say half 7': ['time half 7 450'],
    'meet at noon': ['time noon 720 pm'],
    '19:45 kickoff': ['time 19:45 1185'],
  });
});

test('days and dates', () => {
  same({
    'vet on wednesday': ['day wednesday'],
    'see you tmrw morning': ['day tomorrow morning'],
    'next friday then': ['day next friday'],
    'i work mondays': ['day mondays'],
    'booked for the 14th': ['date 14th 14'],
    'my exam is march 3rd': ['date march 3rd 3'],
    'we met in june': ['date june'],
    'may i go': [],
    'march up the hill': [],
  });
});

test('how long, how much and how far', () => {
  same({
    'its 3 hours each way': ['span 3 hours 3 hour'],
    'gig is in 2 weeks': ['span 2 weeks 2 week'],
    'back in an hour and a half': ['span an hour and a half 1.5 hour'],
    'half an hour': ['span half an hour 0.5 hour'],
    'i have 140 credits': ['money 140 credits 140 credit'],
    'that was 20 quid': ['money 20 quid 20 pound'],
    '50m from the ring': ['distance 50m 50 meter'],
    'i had 2k credits': ['money 2k credits 2000 credit'],
  });
});

test('a number says what it counts, and an age counts years', () => {
  same({
    '12 seats no menu': ['number 12 seats 12 seat'],
    'we know 6 songs': ['number 6 songs 6 song'],
    'only 3 little screws left': ['number 3 little screws 3 screw'],
    'shes 11': ['number 11 11 year'],
    'my dog Duke is 9': ['number 9 9 year'],
    'a 7 yr old with stage fright': ['number 7 year old 7 year'],
    'i scored 31': ['number 31 31'],
  });
});

test('words that only look like times are left alone', () => {
  same({
    'one of them is late': [],
    'give me a second': [],
    'level 18 rifle': ['number 18 18'],
    'i was first in line': [],
  });
});
