// What a mind says of itself is what it lived through: every life here is lived by the same law as in the game.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ACTS, CUES, planetCue } from '../../../shared/minds/cues.ts';
import { type Came, type Mind, useMinds } from '../../../shared/minds/door.ts';
import { MIND_WASM, MINDS } from '../../../shared/minds/mindForTests.ts';
import { PLAIN } from '../../../shared/minds/natures.ts';
import { about, playerNumber } from '../../../shared/minds/people.ts';
import { one } from '../../../shared/rustForTests.ts';
import { HOUR } from '../limits.ts';
import { type Fate, fly, lessonsOf, sleep, tell } from './lives.ts';
import { DAWN, inside, after as lived, PLACE } from './mindsForTests.ts';
import type { LifeSaid, So } from './said.ts';
import { lifeOf, unionLife, warLife } from './speaks.ts';

before(() => useMinds(MIND_WASM));
after(() => useMinds(undefined));

const ada = playerNumber('Ada');
const ben = playerNumber('Ben');
const said = (text: string, you: number | null = ada) => lifeOf(text, PLAIN, you)!;
const deed = ({ you }: LifeSaid, act: number = ACTS.COMES) => you?.deeds.find((one) => one.act === act);

/** A mission on the evening of a day, home again and slept on: `seats` are who was there, `use` what each pad did. */
function mission(text: string, day: number, seats: number[], use: (mind: Mind) => void, own: Fate = 'fit') {
  const when = DAWN + day * 24 + 20;
  const party = { seats: [...seats, null, null, null].slice(0, 4), gone: [null, null] };
  return lived(text, (mind) => {
    sleep(mind, when - 24, when);
    mind.bring(lived(mind.sent(party), use), when, party);
    const others = seats.map((who) => ({ who, fate: 'fit' as const }));
    const flight = { id: 'm' + day, at: when * HOUR, real: true, won: own === 'fit', region: PLACE, own, others };
    fly(mind, { ...flight, order: 'Defense', level: 3 });
    sleep(mind, when, when + 4);
  });
}
type Seen = [act: number, came: Came, cues: number[]];
const comes = (pad: number, whether = true, ...more: number[]): Seen => [
  ACTS.COMES,
  [0, Number(whether), 0],
  [CUES.WHO + pad, ...more],
];
/** Days of missions where the same happens each time. */
function days(text: string, from: number, to: number, seats: number[], ...all: Seen[]) {
  for (let day = from; day < to; day++)
    text = mission(text, day, seats, (mind) => {
      for (const seen of all) mind.learn(1, ...seen);
    });
  return text;
}

test('whoever holds nothing says nothing, and with no minds or none to read nobody speaks', () => {
  const { mood, ...none } = said('blank');
  assert.equal(mood, 0);
  assert.deepEqual(
    { ...none, fears: [], likes: [], picks: [] },
    { ...{ fears: [], likes: [], picks: [], moments: [], changed: [], ways: [], comrades: [], missed: [] } },
  );
  const born = said('born');
  assert.ok(!born.you && !born.trick && !born.ways.length && !born.moments.length, 'nobody is born with a past');
  assert.ok([...born.fears, ...born.likes].every(({ times, unlike }) => !times && Math.abs(unlike) < 1e-9));
  assert.deepEqual(unionLife('blank')!.moments, []);
  assert.deepEqual(warLife('blank'), { strange: [], unsure: [] });
  for (const speak of [lifeOf, unionLife, warLife]) assert.equal(speak('half a mind', PLAIN, null), undefined);
  useMinds(undefined);
  assert.equal(lifeOf('born', PLAIN, ada), undefined);
  useMinds(MIND_WASM);
});

test('what they make of a player is what that player did, and to be sure of them is not to read them', () => {
  const one = said(days('born', 0, 1, [ada], comes(0)));
  const many = said(days('born', 0, 20, [ada], comes(0), [ACTS.PUSHES, [0, 0.25, 0], [CUES.WHO]]));
  assert.ok(deed(one)!.sure < 0.6 && deed(one)!.off === undefined, 'once is little to go by');
  assert.deepEqual([deed(one)!.times, deed(one)!.least], [1, 1]);
  const sure = deed(many)!;
  assert.ok(sure.chance > 0.9 && sure.sure > 0.9 && sure.off! < 0.3, JSON.stringify(sure));
  assert.ok(sure.times === 20 && sure.least <= 20 && deed(many, ACTS.PUSHES)!.chance > 0.7);

  let text = 'born';
  for (let day = 0; day < 20; day++) text = days(text, day, day + 1, [ada], comes(0, day % 2 === 0));
  const evens = deed(said(text))!;
  assert.ok(evens.sure > 0.9 && Math.abs(evens.chance - 0.5) < 0.2 && evens.off! > 0.42, JSON.stringify(evens));
  assert.equal(said(text, ben).you, undefined, 'of somebody they never met they say nothing');
});

test('a friend who let them down is a moment, a change of mind, and one they count on less', () => {
  const friends = days('born', 0, 15, [ada, 9], comes(0, true, CUES.MINE), comes(1));
  const then = said(friends);
  assert.ok(deed(then)!.mine!.chance > 0.9 && !then.you!.changed.length, 'a friend is no change of mind');
  const left = (text: string, day: number) =>
    mission(text, day, [ada, 9], (mind) => mind.learn(1, ...comes(0, false, CUES.MINE)), 'left');
  const once = left(friends, 15);
  const shaken = said(once);
  const hurt = shaken.you!.moments.find(({ act }) => act === ACTS.COMES)!;
  const when = DAWN + 15 * 24 + 20;
  assert.deepEqual([hurt.when, hurt.cues, hurt.you, hurt.cites], [when, [CUES.MINE], true, []]);
  assert.ok(hurt.turn < -0.9 && deed(shaken)!.mine!.chance < deed(then)!.mine!.chance - 0.05, 'once, and they know it');
  assert.deepEqual(new Set(shaken.you!.last.map(({ act }) => act)), new Set([ACTS.FLY, ACTS.COMES]));
  assert.ok(shaken.you!.last.every((one) => one.when === when) && shaken.mood < 0);
  const flight = shaken.you!.last.find(({ act }) => act === ACTS.FLY)!;
  assert.deepEqual([flight.cites, flight.came], [['p9'], [1.5, 0, 0]]);
  assert.ok(flight.cues.includes(planetCue(PLACE)) && flight.cues.includes(CUES.DEFENSE));
  const text = [16, 17, 18, 19].reduce(left, once);
  const now = said(text);
  const turned = now.you!.changed.find(({ act }) => act === ACTS.COMES)!;
  assert.ok(turned.when >= when && turned.before - turned.now > 0.15, JSON.stringify(turned));
  assert.ok(deed(now)!.mine!.chance < deed(then)!.mine!.chance - 0.3, 'time after time, and it is over');
  const nine = now.comrades.find(({ who }) => who === 'p9')!;
  assert.ok(nine.deeds[0]!.chance > deed(now)!.chance, 'and who never did is still counted on for more');
  assert.ok(
    [...now.moments, ...now.changed].every(({ you }) => !you),
    'what is theirs together is in one place',
  );
});

test('nothing of any other player comes out, whoever they are and whoever asks', () => {
  /** The same life, with another player beside them in `other`'s place. */
  const life = (other: number) => {
    let text = days('born', 0, 6, [other, 9], comes(0, false, CUES.MINE), [ACTS.PRESS, [0, 2, 0], [CUES.WHO]]);
    text = days(text, 6, 12, [ada, other], comes(0), comes(1, false));
    return mission(text, 12, [ada, other, 9], () => undefined, 'left');
  };
  const text = life(ben);
  const all = said(text);
  assert.ok(
    inside(text, (mind) => mind.links()).some(({ cue }) => cue === about(ben)) && all.you && all.comrades.length,
  );
  const worst = all.you.moments.find(({ act, came }) => act === ACTS.FLY && came[0] === 1.5)!;
  assert.deepEqual([worst.you, worst.cites], [true, ['p9']], 'she was there as well, and so it is hers to hear of');
  assert.ok(!all.you.changed.some(({ act, when }) => act === ACTS.FLY && when === worst.when));
  for (const you of [ada, null, playerNumber('Di')]) {
    const text = JSON.stringify(said(life(ben), you));
    assert.equal(text, JSON.stringify(said(life(playerNumber('Cy')), you)), 'it could have been anybody');
    for (const number of [ben, about(ben), about(ben) + 1, about(ben) + 2]) assert.ok(!text.includes(String(number)));
  }
  const aloud = said(text, null);
  assert.equal(aloud.you, undefined);
  const settings: So[] = [...aloud.moments, ...aloud.fears, ...aloud.likes, ...aloud.picks, ...aloud.changed];
  assert.ok(settings.every(({ you }) => !you));
});

test('they can say why they fell back, what frightens them, what they do best and what changed their mind', () => {
  let text = 'born';
  for (let day = 0; day < 20; day++)
    text = mission(text, day, [], (mind) => {
      for (let time = 0; time < 8; time++) {
        const many = time % 2 ? CUES.MANY : CUES.FEW;
        mind.learn(time, ACTS.PRESS, time % 2 ? [2, 0, 0] : [0, 2, 0], [many]);
        mind.learn(time, ACTS.BACK, [0, 2 * (time % 2), 0], [many]);
        const both = [[CUES.NEAR], [CUES.UNSEEN], [CUES.NEAR, CUES.UNSEEN], []][time % 4]!;
        mind.learn(time, ACTS.FLANK, [0, both.length === 2 ? 3 : 0, 0], both);
      }
    });
  const now = said(text);
  const back = now.ways.find(({ act }) => act === ACTS.BACK)!;
  assert.equal(back.times, 160);
  assert.ok(back.among === 'fight' && back.when.some(({ cues }) => cues.join() === String(CUES.MANY)));
  assert.ok(
    back.not.some(({ cues }) => cues.join() === String(CUES.FEW)),
    'and with few about they would not',
  );
  const fear = now.fears[0]!;
  assert.deepEqual([fear.act, fear.cues], [ACTS.PRESS, [CUES.MANY]]);
  assert.ok(fear.came[0] > 1.5 && fear.worth < -1 && fear.sure > 0.9);
  const trick = now.trick!;
  assert.deepEqual([trick.act, [...trick.cues].sort()], [ACTS.FLANK, [CUES.NEAR, CUES.UNSEEN]]);
  assert.ok(trick.worth > 2 && now.likes.some(({ act, cues }) => act === ACTS.FLANK && cues.length === 2));
  const would = now.picks.find(({ cues }) => cues.join() === String(CUES.FEW))!;
  assert.ok(would.act === ACTS.PRESS && would.lead > 1 && would.says > 1);

  // What always cost them stops doing so.
  text = days(text, 20, 21, [], [ACTS.PRESS, [0, 2, 0], [CUES.MANY]], [ACTS.PRESS, [0, 2, 0], [CUES.MANY]]);
  const turned = said(text).changed.find(({ act, cues }) => act === ACTS.PRESS && cues.join() === String(CUES.MANY))!;
  assert.ok(turned.before < -1 && turned.now > turned.before + 0.3 && turned.turn > 2, JSON.stringify(turned));
  const first = said(days('born', 0, 1, [], [ACTS.KEEPS, [0, 1, 0], []]));
  assert.ok(
    first.changed.every(({ act }) => act !== ACTS.KEEPS),
    'to learn something is not to change a mind',
  );
});

test('whom they miss is whoever is gone and did them good, and a comrade may lie in a moment', () => {
  let text = days('born', 0, 8, [ada, 9, 12], comes(1), comes(2, false));
  // One more came every time and brought them nothing but harm.
  text = days(text, 0, 8, [7], [ACTS.COMES, [3, 1, 0], [CUES.WHO]]);
  text = days(text, 8, 9, [ada, 9, 12], [ACTS.HELP, [2, 0, 0], [CUES.LIES + 1, CUES.DOWN]]);
  const helped = said(text).moments.find(({ act }) => act === ACTS.HELP)!;
  assert.deepEqual([helped.cites, helped.lying, helped.cues], [['p9'], ['p9'], [CUES.DOWN]]);
  const now = said(
    lived(text, (mind) => {
      mind.lose(9);
      mind.lose(12);
      mind.lose(7);
    }),
  );
  const [first] = now.missed;
  assert.deepEqual([first!.who, first!.act], ['p9', ACTS.COMES]);
  assert.ok(now.missed.every(({ who }) => who !== 'p12' && who !== 'p7') && first!.much > 0.1 && first!.sure > 0.5);
  assert.deepEqual(now.comrades, []);
});

test('what they were only told they are never sure of, and never say they did', () => {
  const hard = Array.from({ length: 12 }, (_time, day) => day).reduce(
    (text, day) => days(text, day, day + 1, [], [ACTS.PRESS, [3, 0, 0], [CUES.HUNTED]]),
    'blank',
  );
  const told = said(lived('blank', (mind) => tell(MINDS, lessonsOf(MINDS, hard), mind, 0.9)));
  const fear = told.fears.find(({ act, cues }) => act === ACTS.PRESS && cues.includes(CUES.HUNTED))!;
  assert.ok(fear.sure <= 0.5 && !fear.times && fear.came[0] > 1, JSON.stringify(fear));
  assert.ok(!told.moments.length && !told.ways.length && !told.trick);
});

test('a Union says how its flights, rallies and allies go, and names nobody', () => {
  const text = lived('born', (mind) => {
    for (let hour = 0; hour < 200; hour++) {
      mind.learn(DAWN + hour, ACTS.FLY, [0, 1, 0], [planetCue(PLACE), about(9), about(ben)]);
      mind.learn(DAWN + hour, ACTS.AIDS, [0, 1, 0], [about(playerNumber('uSOL.1'))]);
      mind.learn(DAWN + hour, ACTS.RALLY, [0, Number(hour < 190), 0], [CUES.DEFENSE]);
    }
  });
  const now = unionLife(text)!;
  assert.ok(now.flights!.worth > 0.3 && now.allies!.worth > 0.3 && now.rallies!.times === 200);
  assert.ok(now.changed.some(({ act, before, now }) => act === ACTS.RALLY && now < before));
  const settings: So[] = [...now.moments, ...now.fears, ...now.likes, ...now.changed, now.flights!, now.allies!];
  assert.ok(settings.length > 3 && settings.every(({ you, cites, lying }) => !you && !cites.length && !lying.length));
  const quiet = unionLife(lived('blank', (mind) => mind.learn(1, ACTS.FLY, [0, 1, 0], [])))!;
  assert.ok(quiet.flights && !('rallies' in quiet) && !('allies' in quiet), 'what it never did it does not speak of');
});

test('the galaxy tells of what nobody saw coming, and of the planet nobody can foretell', () => {
  const [steady, wild] = [planetCue('tern/cold-harbor'), planetCue('ember/' + 'any')];
  const text = lived('blank', (mind) => {
    for (let hour = 0; hour < 120; hour++) {
      mind.learn(DAWN + hour, ACTS.TIDE, [0, hour === 110 ? 0 : 0.5, 0], [steady]);
      mind.learn(DAWN + hour, ACTS.TIDE, hour % 3 ? [1, 0, 0] : [0, 1, 0], [wild]);
    }
  });
  const { strange, unsure } = warLife(text)!;
  assert.ok(strange.length && strange.every(({ act, when }) => act === ACTS.TIDE && when > DAWN), 'not the first hour');
  assert.deepEqual(
    unsure.map(({ planet }) => planet),
    ['ember'],
  );
  assert.ok(unsure[0]!.off > 0.4);
});

test('the numbers it reads a mind by are the rules’ own', () => {
  assert.equal(one('squad/wits/others.rs', 'LITTLE'), 0.25);
  assert.equal(one('../../mind/src/memory.rs', 'FADES'), 0.85);
});
