import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setFrame, type Frame } from './frame.ts';
import { conquest, exit, hold, p, sortie } from './missionHudForTests.ts';
import { missionTasks, missionPins, missionHint, listed } from './missionHud.ts';
import type { SortieState, FieldFront } from '../../rules/operation.ts';
import { REF_SCREEN } from './screen.ts';
import { outside, pin, stop, wayHint } from './wayHud.ts';

test('a mission marker leads around the bank, turns on the bridge and counts the whole walk', () => {
  const run = { p: { x: 0, z: 0 } },
    exit = { x: 0, z: -10 };
  const field = {
    route: ({ x }: { x: number }) =>
      x
        ? [
            [6, -10],
            [0, -10],
          ]
        : [
            [6, 0],
            [6, -10],
            [0, -10],
          ],
  };
  setFrame({ run, field, screen: REF_SCREEN } as unknown as Frame);
  const first = pin(run, exit, true, { id: 2 });
  assert.equal(first.id, 2);
  assert.equal(first.bearing, Math.PI / 2);
  assert.equal(first.distance, 22);
  assert.equal(first.distance, stop(run, exit, 'Transmat', 'Ready').distance);
  for (const signal of [{ threat: 'contact' }, { aid: true }] as const) {
    const direct = pin(run, exit, false, signal);
    assert.equal(direct.bearing, 0);
    assert.equal(direct.distance, 10);
  }
  run.p.x = 6;
  const crossing = pin(run, exit, true);
  assert.equal(crossing.bearing, 0);
  assert.equal(crossing.distance, 16);
  setFrame({ run, screen: REF_SCREEN } as unknown as Frame);
  const direct = pin(run, exit, true);
  assert.equal(direct.bearing, Math.atan2(-6, 10));
  assert.equal(direct.distance, 12);
});

test('the pad warning follows each soldier’s boarding clearance, including above the ring', () => {
  const exit = { x: 0, z: 0, radius: 8, clock: 4, span: 15, phase: 'closing' } as const;
  const ground = { p: { x: 8, z: 0, inRing: true } };
  const overhead = { p: { x: 0, z: 0, inRing: false } };
  assert.equal(outside(ground, exit), false);
  assert.equal(outside(overhead, exit), true);
  assert.deepEqual(wayHint(overhead, exit), ['Get inside the ring']);
  assert.equal(wayHint(ground, exit), undefined);
  // Recordings from before the rules sent clearance still count the edge of the ring.
  assert.equal(outside({ p: { x: 8, z: 0 } }, exit), false);
  assert.equal(outside({ p: { x: 8.01, z: 0 } }, exit), true);
});

test('an unreachable destination shows its direct range without drawing a path through a wall', () => {
  const run = { p: { x: 0, z: 0 } },
    to = { x: 6, z: 8 };
  setFrame({ run, field: { route: () => [] }, screen: REF_SCREEN } as unknown as Frame);
  const goal = stop(run, to, 'Pump room', 'Enter');
  assert.deepEqual(goal.path, []);
  assert.equal(goal.distance, 10);
  assert.equal(pin(run, to, true).distance, 10);
  setFrame({ run, screen: REF_SCREEN } as unknown as Frame);
});

test('last call takes priority over field loot in every outdoor mission without hiding the way out', () => {
  const leaving = { ...exit, phase: 'closing' as const, clock: 3, span: 15 };
  const use = { does: 'take' as const, held: 0.2, seconds: 0.8 };
  const finds = [{ ...p, kind: 'alloy', count: 1, taken: null }] as const;
  const outside = { ...p, inRing: false };
  const aboard = { ...p, inRing: true };
  for (const job of [
    { sortie: { ...sortie, exit: leaving, finds, use } },
    { hold: { ...hold, exit: leaving, finds, use } },
    { conquest: { ...conquest, exit: leaving, finds, use } },
  ]) {
    assert.deepEqual(missionHint({ p: outside, ...job }, 'Use'), ['Get inside the ring']);
    assert.deepEqual(missionHint({ p: aboard, ...job }, 'Use'), ['Use   Hold · Mine Alloy ore', { progress: 0.25 }]);
  }
  const supply = { ...sortie, exit: leaving, use: { ...use, does: 'open' as const } };
  assert.deepEqual(missionHint({ p: outside, sortie: supply }, 'Use'), ['Get inside the ring']);
  const gate = { ...hold, exit: leaving, use: { ...use, does: 'open' as const } };
  assert.match(missionHint({ p: outside, hold: gate }, 'Use')![0], /Open gate/);
  const dismount = { ...conquest, exit: leaving, use: { ...use, does: 'leave' as const } };
  assert.match(missionHint({ p: outside, conquest: dismount }, 'Use')![0], /Get out/);
});

const base: SortieState = {
  t: 0,
  level: 0,
  camps: [],
  caches: [],
  finds: [],
  jobs: [],
  hunted: false,
  call: null,
  breach: null,
  use: null,
  outcome: null,
  exit: { x: 90, z: 0, radius: 8, clock: 0, span: 0, phase: 'locked' },
};

test('Last shuttle gives the wrist, selected task and compass one destination even when a teammate leads', () => {
  const mark = { x: 30, z: 0 },
    p = { x: 0, z: 0 };
  const sortie: SortieState = {
    ...base,
    order: 6,
    jobs: [
      { task: 'station', state: 'open', ...mark, mark },
      { task: 'station', state: 'open', x: 40, z: 0 },
    ],
  };
  const run = (escorted: boolean) => {
    const front: FieldFront<unknown> = {
      region: 'held',
      ours: 'Crimson',
      t: 2,
      phase: 'contact',
      friends: [],
      crews: [],
      radio: null,
      strike: null,
      use: null,
      saved: 0,
      lost: 0,
      sites: [
        {
          ...mark,
          id: 1,
          kind: 'escort',
          state: 'moving',
          actor: 2,
          hull: null,
          left: 0,
          near: 0,
          alarm: false,
          progress: 0,
          escorted,
        },
      ],
    };
    return { p, sortie, front };
  };
  setFrame({ run: run(false), screen: REF_SCREEN } as unknown as Frame);
  for (const escorted of [true, false]) {
    const r = run(escorted),
      [, stops, hint] = missionTasks(r, 'E', 0),
      pins = missionPins(r, 0);
    assert.equal(stops[0]?.x, escorted ? 90 : 30);
    assert.match(hint, escorted ? /19 m/ : /Go back/);
    assert.equal(pins.length, 2);
    assert.equal(pins[0]?.distance, stops[0]?.distance);
    assert.equal(listed(r, -1, false), escorted ? 1 : 0);
  }
});

test('a rescue or stranded convoy has one primary pin and leaves the radio free for another crew', () => {
  const p = { x: 0, z: 0 };
  const mark = { x: 25, z: 0 };
  const job = { task: 'station', state: 'open', ...mark, mark } as const;
  const vehicle = {
    ...mark,
    id: 1,
    kind: 'recover',
    actor: null,
    state: 'open',
    hull: 9,
    left: 0,
    near: 0,
    alarm: true,
    progress: 0,
  } as const;
  for (const order of [2, 6]) {
    const unit = order === 2 ? vehicle : { ...vehicle, kind: 'rescue' as const, hull: null, actor: 8 };
    const sortie = { ...base, order, jobs: [job] };
    const front: FieldFront<unknown> = {
      region: 'held',
      ours: 'Crimson',
      t: 3,
      phase: 'contact',
      friends: [],
      crews: [],
      radio: null,
      strike: null,
      use: null,
      saved: 0,
      lost: 0,
      sites: [unit],
    };
    const run = { p, sortie, front };
    setFrame({ run, screen: REF_SCREEN } as unknown as Frame);
    assert.deepEqual(
      missionPins(run).map(({ id }) => id),
      [1],
    );
    const another = { ...vehicle, id: 2, x: 51, hull: 15 };
    const pair = missionPins({ ...run, front: { ...front, sites: [unit, another] } });
    assert.equal(pair.length, 2);
    assert.equal(pair[1]?.letter, 'R');
    assert.equal(pair[1]?.distance, 51);
    const fallback = { ...sortie, jobs: [{ ...job, fallback: true, x: -40 }] };
    assert.equal(missionPins({ ...run, sortie: fallback })[1]?.letter, order === 2 ? 'R' : '+');
  }
});

test('the roof and outside bank lead to the ramp, then the descent and the pump room track the nest', () => {
  // The rules tell the page its own place back, to nine figures after the point.
  const [entry, plan] = [
    { x: 0, z: 28 },
    { x: 1e-10, z: 28 + 4e-10 },
  ];
  const bunker = { x: 0, z: 0, floor: 10, entry: plan, rises: [28, 12], camp: 0 };
  const sortie: SortieState = {
    ...base,
    order: 5,
    camps: [
      {
        size: 'light',
        x: 0,
        z: 0,
        radius: 12,
        guards: 0,
        awake: true,
        cleared: null,
        nests: [{ x: 4, z: -6, left: 1 }],
      },
    ],
    jobs: [{ task: 'nest', state: 'open', x: 0, z: 0, camp: 0, mark: entry }],
  };
  for (const [x, z, height, goal] of [
    [0, 0, 15.25, 28],
    [10, 15, 15, 28],
    [0, 27, 15, -6],
    [0, 15, 11, -6],
    [1, 2, 10, -6],
  ] as const) {
    const run = { p: { x, z, motion: { height } }, sortie };
    setFrame({ run, field: { bunker }, screen: REF_SCREEN } as unknown as Frame);
    assert.equal(missionTasks(run, 'E')[1][0]?.z, goal);
  }
  setFrame({ run: { p: entry, sortie }, screen: REF_SCREEN } as unknown as Frame);
});
