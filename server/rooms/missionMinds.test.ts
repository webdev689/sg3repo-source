// The road of a mind: what the accounts hand the room, what goes down for every page to read, and what comes home. The
// minds that come back are written here by hand, so that none of it waits for what the rules make of them.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewOf, now } from '../../shared/crew/crewForTests.ts';
import { mustered } from '../../shared/crew/muster.ts';
import { ACTS, attackerCue, CUES } from '../../shared/minds/cues.ts';
import { type Mind, useMinds } from '../../shared/minds/door.ts';
import { type Life, MOST_MIND } from '../../shared/minds/life.ts';
import { MIND_WASM, MINDS } from '../../shared/minds/mindForTests.ts';
import { natureText, PLAIN } from '../../shared/minds/natures.ts';
import { about, missing, PEOPLE, playerNumber } from '../../shared/minds/people.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { rallyBytes } from './missionWords.ts';
import { lifeFor } from './missionIssue.ts';
import { FILES, HOLD, idsOf, pads, WAR } from './missionForTests.ts';
import { broughtHome, sentDown } from './missionMinds.ts';
import { reliefOf } from './missionRelief.ts';
import { equipmentOf } from './missionSeats.ts';
import { SILENT } from '../../shared/rooms/rally.ts';
import { arrivedOf, goersOf } from './missionWords.ts';

const HOUR_THEN = 490_000;
const [COMES, WHO, GONE] = [ACTS.COMES, CUES.WHO, CUES.GONE];
const good = [0, 1, 0] as const;
const grown = (text: string, use: (mind: Mind) => void) => MINDS.open(text, PLAIN, use)!.text;
/** They know Ada and Ben, each other, and somebody who is never there. They miss p900 more than p901, p902 least, and
 *  p903 not at all: that one did good more often than any, and far more harm. */
const HOME = grown('blank', (mind) => {
  for (const who of [about(playerNumber('ada')), about(playerNumber('ben')), about(42), about(43), about(777)])
    for (let time = 0; time < 4; time++) mind.learn(HOUR_THEN - 9, COMES, good, [who, CUES.HURT]);
  for (const [who, times] of [
    [900, 6],
    [901, 3],
    [902, 1],
  ] as const)
    for (let time = 0; time < times; time++) mind.see(COMES, good, [missing(who)]);
  for (let time = 0; time < 9; time++) mind.see(COMES, [2, 1, 0], [missing(903)]);
});
const LIFE: Life = { mind: HOME, nature: natureText({ ...PLAIN, wonder: 0.4 }), hour: HOUR_THEN };

function pilot(id: string, name: string, life?: unknown) {
  return {
    ...{ id, name, seed: 42, level: 17, vessel: 'Salt', union: 'North', task: 'Ready', planet: 'Raum' },
    ...{ online: true, sorties: 29, wins: 7, modules: 2, kit: 3, wing: 'Echo', listing: '' },
    ...({ pledge: 'Jovian', role: 'Scout', trait: 'Loyal' } as const),
    issued: mustered(crewOf(1, name).crew(), now)!.crew[0]!,
    supplies: { patch: 2, pouch: true, case: true },
    ...(life !== undefined && { life }),
  } as const;
}
const two = [pilot('p42', 'Ash', LIFE), pilot('p43', 'Reed', LIFE)];

interface Down {
  readonly soldiers: readonly { readonly mind?: string; readonly nature?: string }[];
}
const downIn = (manifest: string) => (JSON.parse(manifest) as Down).soldiers;
const cuesOf = (text: string) =>
  MINDS.open(text, PLAIN, (mind) => [
    ...mind.links().map(({ cue }) => cue),
    ...mind.ideas().flatMap(({ pair }) => pair),
    ...mind.scenes().flatMap(({ cues }) => cues),
  ])!.said;
const quiet = (context: { mock: { method: typeof test.mock.method } }) =>
  context.mock.method(console, 'error', () => undefined).mock;
const told = (calls: readonly { readonly arguments: readonly unknown[] }[]) =>
  calls.map((call) => call.arguments.map(String).join(' ')).join('\n');

test('minds go down by seat with nobody’s number in them, and come home to who was there', async (context) => {
  useMinds(MIND_WASM);
  context.after(() => useMinds(undefined));
  const errors = quiet(context);
  // Borrowed pads follow the players' own, and recruits come after. Where nobody can borrow one, recruits come first.
  for (const shared of [true, false]) {
    const crew = crewOf(2, 'Harrow');
    const room = pads({ ada: crew }, {}, undefined, undefined, two, shared ? () => Promise.resolve(true) : undefined);
    const ada = await room.arrives('ada', { flight: HOLD, squad: idsOf(crew), ready: true });
    assert.doesNotMatch(JSON.stringify(ada.rally), /"(life|mind|nature|party)"/, 'the briefing says nothing of them');
    room.pass(3.3);
    const { manifest } = ada.rally!.start!;
    const down = downIn(manifest);
    const flown = shared ? [1, 2] : [2, 3];
    assert.deepEqual(
      down.map(({ mind, nature }) => [typeof mind, nature]),
      [0, 1, 2, 3].map((pad) => (flown.includes(pad) ? ['string', LIFE.nature] : ['undefined', undefined])),
    );
    for (const pad of flown) {
      const cues = cuesOf(down[pad]!.mind!);
      assert.ok(
        cues.every((cue) => cue < PEOPLE || cue >= 1 << 15),
        'no cue of a person’s own goes down',
      );
      assert.ok(cues.includes(WHO) && flown.every((other) => cues.includes(WHO + other)), 'the others by their seats');
      assert.ok(!cues.includes(WHO + (shared ? 3 : 1)), 'nobody knows a recruit');
      assert.ok(cues.includes(GONE) && cues.includes(GONE + 1));
      assert.deepEqual(MINDS.open(down[pad]!.mind!, PLAIN, (mind) => mind.scenes())!.said, []);
    }
    const page = JSON.stringify(ada.rally) + new TextDecoder().decode(rallyBytes(ada.rally!));
    assert.ok(!page.includes(HOME) && !page.includes(String(HOUR_THEN)));
    assert.doesNotMatch(page, /"(life|party|kept|seats|foe)"/);
    ada.lands();
    room.pass(1);
    // What the mission made of them: the player came for somebody, and so did the recruit.
    const back = down.map(({ mind }) =>
      mind === undefined
        ? undefined
        : grown(mind, (own) => own.learn(40, COMES, good, [WHO, WHO + (shared ? 3 : 1), CUES.HURT])),
    );
    Object.assign(room.over, { how: true, done: true, minds: back });
    room.pass(0.5);
    const paid = room.paid[0]!;
    const seats = [playerNumber('ada'), null, null, null] as (number | null)[];
    for (const [index, pad] of flown.entries()) seats[pad] = 42 + index;
    assert.deepEqual(
      paid.reliefPay!.map(({ pad, life }) => [pad, life]),
      flown.map((pad) => [
        pad,
        {
          mind: back[pad],
          party: { seats, gone: [900, 901] },
          hour: HOUR_THEN,
          foe: attackerCue(WAR, HOLD.at),
        },
      ]),
    );
    const { reliefPay, ...own } = paid;
    assert.ok(!JSON.stringify([own, reliefPay!.map(({ sortie }) => sortie)]).includes('"mind"'));
    assert.ok(!JSON.stringify(ada.rally).includes(back[flown[0]!]!), 'nor is a page told what became of them');
    const home = grown(HOME, (mind) => {
      const { life } = reliefPay![0]!;
      assert.ok(mind.bring(life!.mind, HOUR_THEN + 3, life!.party));
      assert.ok(mind.expect(COMES, [about(playerNumber('ada'))]).came[1] > 0.5);
    });
    assert.ok(cuesOf(home).includes(about(777)), 'whoever was not there is as well known as before');
  }
  assert.equal(errors.callCount(), 0, told(errors.calls));
});

test('a borrowed pad teaches nothing, and nobody is judged by what was done in their place', async (context) => {
  useMinds(MIND_WASM);
  context.after(() => useMinds(undefined));
  quiet(context);
  const files = { ben: { ...FILES.ben, pledge: 'Jovian' }, cal: { ...FILES.ben, alias: 'River' } };
  const room = pads({}, files, undefined, undefined, two, () => Promise.resolve(true));
  const ada = await room.arrives('ada', { flight: HOLD, ready: true });
  const ben = await room.arrives('ben', { ready: true });
  room.pass(3.3);
  for (const page of [ada, ben]) page.lands();
  const start = ada.rally!.start!;
  assert.deepEqual(
    start.soldiers.map(({ relief }) => relief?.id),
    [undefined, undefined, 'p42', 'p43'],
  );
  room.pass(1);
  // Ben's line drops, and a third takes the place of an AI commander for most of the mission.
  room.gone(ben);
  const cal = await room.arrives('cal');
  room.pass(1.2);
  cal.reinforce(start.receipt!);
  await settled();
  room.pass(0.2);
  assert.equal(cal.rally!.seat, 2);
  cal.lands();
  room.pass(12);
  Object.assign(room.over, { how: true, done: true, minds: downIn(start.manifest).map(({ mind }) => mind) });
  room.pass(0.5);
  const paid = room.paid.find(({ account }) => account === 'ada')!;
  assert.deepEqual(
    paid.reliefPay!.map(({ pilot, life }) => [pilot, life?.party.seats]),
    [
      ['p42', undefined],
      ['p43', [playerNumber('ada'), null, null, 43]],
    ],
  );
});

test('with no minds anywhere a mission is what it was, to the letter', async (context) => {
  const flown = async (relief: readonly ReturnType<typeof pilot>[]) => {
    const room = pads({}, {}, undefined, undefined, relief, () => Promise.resolve(true));
    const ada = await room.arrives('ada', { flight: HOLD, ready: true });
    const briefing = JSON.stringify(ada.rally);
    room.pass(3.3);
    const { receipt, ...start } = ada.rally!.start!;
    ada.lands();
    room.pass(1);
    room.over.how = room.over.done = true;
    room.pass(0.5);
    return [briefing, JSON.stringify(start), JSON.stringify(room.paid).replaceAll(receipt!, '')];
  };
  const before = await flown([pilot('p42', 'Ash'), pilot('p43', 'Reed')]);
  assert.doesNotMatch(before.join(), /"(mind|nature|life)"/);
  assert.deepEqual(await flown(two), before, 'a room without the module');
  useMinds(MIND_WASM);
  context.after(() => useMinds(undefined));
  assert.deepEqual(await flown([pilot('p42', 'Ash'), pilot('p43', 'Reed')]), before, 'commanders without a mind');
});

test('a mind nobody can read, or too long to send, stays at home and holds nothing up', (context) => {
  useMinds(MIND_WASM);
  context.after(() => useMinds(undefined));
  const errors = quiet(context);
  const wrong: unknown[] = [
    null,
    'b.0.',
    { ...LIFE, mind: '' },
    { ...LIFE, mind: 'born' },
    { ...LIFE, mind: 'b.' + '0.'.repeat(MOST_MIND) },
    { ...LIFE, nature: '<b>' },
    { ...LIFE, nature: undefined },
    { ...LIFE, hour: -1 },
  ];
  for (const life of wrong) {
    const team = reliefOf([pilot('p42', 'Ash', life)]);
    assert.equal(team.length, 1, 'they fly all the same');
    assert.equal(lifeFor(team[0]!), undefined);
  }
  const [torn] = reliefOf([pilot('p42', 'Ash', { ...LIFE, mind: 'b.9.9.9' })]);
  assert.ok(lifeFor(torn!), 'only the mind itself can tell');
  assert.deepEqual(sentDown([{ soldier: torn! }], []), [undefined]);
  assert.match(told(errors.calls), /p42/);
  assert.ok(!told(errors.calls).includes('b.9.9.9'), 'and its words are not in the log');

  const kept = { party: { seats: [1500, 42, null, null], gone: [null, null] }, hour: HOUR_THEN };
  assert.deepEqual(broughtHome(kept, HOME, 1, 0b0011), { ...kept, mind: HOME });
  assert.deepEqual(broughtHome(kept, HOME, 1, 0b0010)?.party.seats, [null, 42, null, null]);
  for (const mind of [undefined, '', 7, 'b.' + '0.'.repeat(MOST_MIND)])
    assert.equal(broughtHome(kept, mind, 1, 0b0011), undefined);
  assert.equal(broughtHome(undefined, HOME, 1, 0b0011), undefined);
  assert.equal(broughtHome(kept, HOME, 1), undefined, 'nor from a room that does not say who had the pads');
});

test('what somebody has learned since never stops a countdown, and goes down with them', async (context) => {
  useMinds(MIND_WASM);
  context.after(() => useMinds(undefined));
  const read = (life: Life) =>
    JSON.stringify({ slot: 0, file: JSON.stringify(FILES.ada), crew: null, relief: [pilot('p42', 'Ash', life)] });
  const fresh = arrivedOf(read(LIFE), now);
  const seat = { ...fresh, account: 'ada', options: 0, say: SILENT, goers: goersOf(fresh, []) };
  const later = { ...LIFE, hour: HOUR_THEN + 1, mind: grown(HOME, (mind) => mind.rest(1)) };
  const load = () => Promise.resolve(read(later));
  assert.equal((await equipmentOf([seat], load, () => now))(), false);
  assert.deepEqual(lifeFor(seat.relief[0]!), later);
});
