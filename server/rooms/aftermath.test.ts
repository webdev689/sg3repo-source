import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Clock } from '../../shared/rooms/clock.ts';
import { sortieFor, toldUntilDone, type Went } from './aftermath.ts';
import { HOLD, pads, soldier, together } from './missionForTests.ts';

const alone = { flight: HOLD, ready: true };

test('a mission that ends is told once to the crew of everyone on it, each their own by the names of its file', async () => {
  const { pass, end, told, ada, ben } = await together();
  pass(2);
  assert.equal(told.length, 0);
  end.how = false;
  pass(3);
  assert.deepEqual(
    told.map(({ account, slot, sortie }) => [account, slot, sortie.team.map(({ id }) => id)]),
    [
      ['ada', 0, ['ada-0', 'ben-0 of 1']],
      ['ben', 1, ['ada-0 of 0', 'ben-0']],
    ],
  );
  const [{ sortie }] = told as [(typeof told)[0]];
  assert.equal(sortie.id, told[1]!.sortie.id);
  const { at, place, objective, primary, credits, team } = sortie;
  assert.deepEqual([at, place, objective, primary, credits], [1e12, 'Sower Fen', 'Walled place', false, 0]);
  assert.deepEqual(
    team.map(({ name, status, maxHp, downs }) => [name, status, maxHp, downs]),
    [
      ["ada's own", 'left', 100, 0],
      ["ben's own", 'left', 100, 0],
    ],
    'nobody was on the way out',
  );
  for (const page of [ada, ben]) page.says({ down: null });
  pass(5);
  assert.equal(told.length, 2, 'and going back to the pads tells nothing more');
});

test('one who leaves a mission alone leaves their soldiers there, and one who only loses the room does not', async () => {
  for (const leaves of [true, false]) {
    const { arrives, pass, gone, told } = pads();
    const ada = await arrives('ada', { ...alone, crew: [soldier('One'), soldier('Two')] });
    pass(3.2);
    ada.lands();
    pass(1);
    if (leaves) ada.says({ down: null });
    gone(ada);
    // Nothing ticks once the last page is gone, so it is told at once or never.
    assert.deepEqual(
      told.map(({ sortie }) => sortie.team.map(({ id, status }) => [id, status])),
      leaves
        ? [
            [
              ['ada-0', 'left'],
              ['ada-1', 'left'],
            ],
          ]
        : [],
    );
  }
});

test('one who leaves a Company’s mission is told how it ended for their soldiers, not how it stood as they left', async () => {
  const { ada, ben, pass, end, told } = await together();
  pass(1);
  ben.says({ down: null });
  pass(5);
  assert.equal(told.length, 0, 'their soldiers fight on');
  ada.says({});
  end.how = false;
  pass(0.1);
  assert.deepEqual(
    told.map(({ account }) => account),
    ['ada', 'ben'],
  );
});

test('a mission nobody comes back to counts only for whoever left it, and one that never began for nobody', async () => {
  const { ada, ben, pass, gone, told } = await together();
  pass(1);
  gone(ada);
  ben.says({ down: null });
  pass(61);
  assert.deepEqual(
    told.map(({ account }) => account),
    ['ben'],
  );
  const early = pads(),
    page = await early.arrives('ada', alone);
  early.pass(3.2);
  page.says({ down: { mission: 1, ground: '', from: 0 }, ready: false });
  early.pass(1);
  page.says({ down: null });
  early.pass(1);
  assert.deepEqual([page.rally!.start, early.told], [null, []]);
});

test('only those the accounts say can go stand on the pads, whoever a page names', async () => {
  const { arrives, pass, crews, asked } = pads();
  const ada = await arrives('ada', { ...alone, crew: [soldier('One'), soldier('Two')], squad: ['ada-1', 'nobody'] });
  pass(0.1);
  assert.deepEqual(
    ada.rally!.commanders[0]!.squad.map((one) => [one.name, 'id' in one]),
    [['Two', false]],
  );
  const before = asked();
  crews.set('ada', [...crews.get('ada')!, { ...soldier('Newcomer'), id: 'nobody' }]);
  for (let second = 0; second < 6; second++) {
    pass(1);
    await new Promise(setImmediate);
  }
  assert.ok(asked() - before <= 2, 'the accounts are not asked each second');
  const went = ada.rally!.start?.soldiers ?? ada.rally!.commanders[0]!.squad;
  assert.ok(went.length, 'they go without somebody the accounts do not know');
  const none = pads(),
    unfit = await none.arrives('ada', { ...alone, crew: [] });
  none.pass(5);
  assert.deepEqual([unfit.rally!.count, unfit.rally!.start], [null, null], 'nobody can go');
  const uncrewed = pads(),
    first = await uncrewed.arrives('ada', { ...alone, crew: null });
  uncrewed.pass(3.2);
  assert.deepEqual(
    first.rally!.start!.soldiers.map(({ name, gun }) => [name, gun]),
    [['Harrow', null]],
  );
});

test('a mission waits for one who is on it alone while they are paused, and never for one of a Company', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada', alone);
  pass(3.2);
  ada.lands();
  pass(1);
  ada.says({ paused: true });
  // This page plays a little ahead of the room, which one that is paused does not.
  pass(3);
  const { t } = ada.state();
  pass(40);
  assert.equal(ada.state().t, t);
  ada.says({ paused: false });
  pass(4);
  assert.ok(ada.state().t > t + 2);
  const { ben, pass: goes, ...both } = await together();
  goes(1);
  const from = both.ada.state().t;
  ben.says({ paused: true });
  goes(2);
  assert.ok(both.ada.state().t > from + 1.5);
});

test('nobody of another’s crew is taken for one of a commander’s own by their name in the file', () => {
  const who = (id: string, seat: number): Went => ({ ...soldier(id), id, seat }),
    went = [who('s1-1', 0), who('s1-1', 1), who('s2-2', 1)];
  const did = {
    status: 'standing',
    maxHp: 100,
    damage: 9,
    downs: 0,
    kills: 1,
    lastStand: false,
    cause: 'Fire',
  } as const;
  const team = went.map((_one, pad) => ({ ...did, rescued: pad ? [] : [1, 2] }));
  const planned = { ...HOLD, day: 1, won: 0 };
  const told = sortieFor(0, { id: 'm', planned, went, at: 5 }, { primary: true, team }).team;
  assert.deepEqual(
    told.map(({ id }) => id),
    ['s1-1', 's1-1 of 1', 's2-2 of 1'],
  );
  assert.deepEqual(told[0]!.rescued, ['s1-1 of 1', 's2-2 of 1']);
  assert.match(told[0]!.site, /^(head|chest|(left|right) (arm|leg))$/);
});

test('the accounts are told again until they have it, and not for good', async () => {
  const waits: (() => void)[] = [];
  const clock: Pick<Clock, 'after'> = { after: (_ms, act) => (waits.push(act), () => undefined) };
  const { error } = console;
  console.error = () => undefined;
  try {
    const answers = [Promise.reject(Error('away')), Promise.resolve(false), Promise.resolve(true)];
    let told = 0;
    toldUntilDone(clock, () => answers[told++]!, [1, 1, 1]);
    for (let turn = 0; turn < 5; turn++) {
      await new Promise(setImmediate);
      waits.shift()?.();
    }
    assert.equal(told, 3);
    toldUntilDone(clock, () => Promise.resolve(false).finally(() => (told += 1)), [1]);
    for (let turn = 0; turn < 5; turn++) {
      await new Promise(setImmediate);
      waits.shift()?.();
    }
    assert.equal(told, 5);
  } finally {
    console.error = error;
  }
});
