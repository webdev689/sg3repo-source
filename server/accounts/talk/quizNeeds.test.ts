// Story sums: how many more runs, what is left, what it all comes to, and who gets how much.
import { test } from 'node:test';
import { left, right } from './quizForTests.ts';

test('how far off a goal is', () =>
  right(
    [
      ['the thing i want is 500 and i make 90 a run, how many more', 'Six runs'],
      ['i have 200 and need 560. i get 60 a mission. how many missions', 'Six missions. You are 360 short'],
      ['im at 75 and the price is 130 how much more do i need', '55 more'],
      ['how many more runs til i can afford it, i have 40 of 300 and make 65 a go', 'Four goes. You are 260'],
      ['collected 18 out of 50, how many to go', '32 more'],
      ['how many runs for 450 at 90 each', 'Five runs'],
      ['credits 130, want 500, 90 each time. do the math for me how many times', 'Five. You are 370'],
      ['i have 140 credits // the gun i want is 500 and i make 90 a run // how many more runs', 'Four runs'],
    ],
    'quiz.need',
  ));

test('what is left', () =>
  right(
    [
      ['i have 12 meds and use 5, how many left', 'Seven'],
      ['say theres 6. 2 for my gate 2 for yours, what does that leave the core', 'Two'],
      ['we lost 3 of 20 guys how many left', '17'],
      ['if i buy the 45 vest with 140 credits how much is left', '95'],
      ['10 medpacks, used 3 then 2 more, how many left', 'Five'],
      ['i had 30 rounds and fired 12 how many left', '18'],
    ],
    'quiz.left',
  ));

test('what it comes to, and what money buys', () =>
  right(
    [
      ['if one costs 40 how much for 7', '280'],
      ['2 dudes carrying 4 rockets each plus 1 on the ground, how many rockets', 'Nine'],
      ['i play 2 hours a night 5 nights a week how many hours is that', 'Ten'],
      ['with 400 credits how many 75 credit vests can i buy', 'Five, with 25 left over'],
      ['each crate has 5 kits and we have 7 crates, how many kits', '35'],
      ['three squads of four, how many of us', 'Twelve'],
      ['40 and 65 and 20 altogether how much', '125'],
    ],
    'quiz.total',
  ));

test('who gets how much', () =>
  right(
    [
      ['split 120 between 4 of us', '30 each'],
      ['me and 3 friends split 200 how much each', '50 each'],
      ['bill is 84 and we are 7, how much each', 'Twelve each'],
      ['4 squads and 20 kits how many kits each', 'Five each'],
      ['there are 24 eggs and 6 people how many each', 'Four each'],
      ['how many guns each if there are 4 of us and 12 guns', 'Three each'],
      ['12 cookies for 5 kids how many each', 'Two each, and two left'],
      ['4 of us share 50 credits how much each', '12.50 each'],
      ['split 1000 credits 3 ways', 'About 333.33 each'],
    ],
    'quiz.share',
  ));

test('points that add up, or do not', () =>
  right([
    ['5 damage 3 reload 2 range, adds up right?', 'It comes to ten'],
    ['i put 4 4 and 2, does it add up to 10', 'It does'],
    ['does 30 and 30 and 20 make 90', 'No, it comes to 80'],
  ]));

test('prices named before stand for their numbers after', () =>
  right([
    ['the vest is 45 and the smg is 60 // whats 130 minus the cheaper one', '85'],
    ['the vest is 45 and the smg is 60 // which one is cheaper', 'The vest, by 15'],
  ]));

test('a story without all its numbers gets no number', () =>
  left([
    'i get 35 for a kill and had 9 kills how much is that',
    'if 3 of us carry 4 kits each and 2 get lost how many left',
    'how many more runs',
    'how much is the vest',
    'i need more credits',
    'how many soldiers have i lost',
    '24 hours minus 7 hours of sleep and 8 of work, what is left',
    'i have 140 credits',
  ]));
