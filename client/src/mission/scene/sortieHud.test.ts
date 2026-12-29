import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SortieCamp, SortieJob, SortieState } from '../../rules/operation.ts';
import { sortieHint, sortieOrders, sortiePins } from './sortieHud.ts';
import { tasksLeft, tended } from './sortieTasks.ts';

const machine: SortieJob = { task: 'machine', state: 'open', x: 60, z: 0, left: 60, span: 60, beside: 12 };
const nest: SortieJob = { task: 'nest', state: 'open', x: -100, z: 0, camp: 0 };
const carry: SortieJob = {
  ...{ task: 'carry', state: 'open', held: false, x: 0, z: 30, to: { x: 0, z: -130 }, cell: { x: 0, z: 30 } },
};
const camp: SortieCamp = {
  ...{ size: 'light', x: -100, z: 0, radius: 12, guards: 5, awake: false, cleared: null },
  nests: [
    { x: -108, z: 0, left: 1 },
    { x: -92, z: 0, left: 1 },
  ],
};
const state = (diff: Partial<SortieState> = {}): SortieState => ({
  ...{ t: 9, level: 1, camps: [camp], caches: [], hunted: false, call: null, breach: null, use: null, outcome: null },
  jobs: [machine, nest, carry],
  finds: [],
  exit: { x: 0, z: 200, radius: 4, phase: 'locked', clock: 0, span: 0 },
  ...diff,
});
const at = (
  x: number,
  z: number,
  sortie: SortieState,
  host: { id: number; hp: number; x: number; z: number }[] = [],
) => ({
  ...{ p: { x, z }, sortie, host },
});
const ids = (run: ReturnType<typeof at>, tracked?: number) =>
  sortiePins(run, tracked).map(({ id, focus }) => [id, focus]);

test('every job left is on the compass by its number, and the nearest is the one pointed out', () => {
  assert.deepEqual(ids(at(0, 0, state())), [
    [3, true],
    [1, false],
    [2, false],
  ]);
  const done = state({ jobs: [machine, nest, { ...carry, state: 'done' }] });
  assert.deepEqual(ids(at(0, 0, done)), [
    [1, true],
    [2, false],
  ]);
  assert.deepEqual(ids(at(58, 0, done)), [[2, false]], 'a player beside the machine needs no pointer to it');
});

test('a job picked on the wrist leads until it is done, and one in hand leads by itself', () => {
  assert.deepEqual(ids(at(0, 0, state()), 1), [
    [2, true],
    [3, false],
    [1, false],
  ]);
  const cleared = state({ jobs: [machine, { ...nest, state: 'done' }, carry] });
  assert.equal(ids(at(0, 0, cleared), 1)[0]![0], 3);
  const held = state({ jobs: [machine, nest, { ...carry, held: true }] });
  assert.deepEqual(tasksLeft(at(50, 0, held))[0], { job: held.jobs[2], id: 3, at: carry.to });
});

test('a nest that is broken is not pointed at while another stands', () => {
  const [first, second] = camp.nests,
    half = state({ camps: [{ ...camp, nests: [first!, { ...second!, left: 0 }] }] });
  assert.deepEqual(tasksLeft(at(-80, 0, half), 1)[0]!.at, { ...first });
});

test('whoever calls for more comes before any job, and only while they live', () => {
  const calling = state({ call: { id: 7, left: 2, span: 2.8 } }),
    caller = { id: 7, hp: 20, x: 10, z: 0 };
  assert.equal(sortiePins(at(0, 0, calling, [caller]))[0]!.threat, 'contact');
  assert.equal(sortiePins(at(0, 0, calling, [{ ...caller, hp: 0 }]))[0]!.threat, undefined);
  const mouths = [
    { x: 0, z: 40 },
    { x: 0, z: 20 },
  ];
  const [first, next] = sortiePins(at(0, 0, state({ breach: { left: 6, span: 8, below: 21, mouths } })));
  assert.deepEqual([first!.threat, first!.distance], ['contact', 20], 'the nearest of its mouths');
  assert.equal(next!.threat, undefined, 'and only that one');
});

test('with every job done the way out is the only place to go, and over, there is none', () => {
  const ready = state({ exit: { ...state().exit, phase: 'ready' } });
  assert.deepEqual(ids(at(0, 0, ready)), [[0, true]]);
  assert.equal(sortieOrders(at(0, 0, ready), 'E')[1][0]!.hint, 'Ready to call');
  assert.deepEqual(ids(at(0, 0, state({ outcome: 'down' }))), []);
});

test('the wrist lists two jobs at a time with what is left of each, and says how many are done', () => {
  const [title, stops, line] = sortieOrders(
    at(0, 0, state({ jobs: [machine, nest, { ...carry, state: 'done' }] })),
    'E',
  );
  assert.equal(title, 'Objectives 1 / 3');
  assert.deepEqual(
    stops.map(({ title: name, hint, mark, distance }) => [name, hint, mark, distance]),
    [
      ['Machine', 'Start it', 1, 60],
      ['Nests', '2 of 2 left', 2, 92],
    ],
  );
  assert.equal(line, 'Stay by the machine while it runs.');
});

test('the prompt names what use does here, and how far it has been held', () => {
  const offered = state({ use: { does: 'lift', held: 0.3, seconds: 1.2 } });
  assert.deepEqual(sortieHint(at(0, 30, offered), 'A'), ['A   Hold · Lift cell', { progress: 0.25 }]);
  assert.equal(sortieHint({ p: { x: 0, z: 0 } }, 'E'), undefined);
});

test('a cell somebody else carries is waited for at its cradle, and a machine runs for whoever is by it', () => {
  const taken = state({ jobs: [machine, nest, { ...carry, by: 2 }] });
  assert.deepEqual(tasksLeft(at(0, 0, taken)).find(({ id }) => id === 3)!.at, carry.to);
  assert.equal(sortieOrders(at(0, -120, taken), 'E')[1][0]!.hint, 'Your squad has the cell');
  const mate = { p: { x: 55, z: 0 }, fall: null, out: false },
    run = (more: object, fall: unknown = null) => ({
      p: { x: -20, z: 0 },
      squad: { fall, mates: [{ ...mate, ...more }] },
    });
  assert.equal(tended(run({}), machine), true);
  assert.equal(tended(run({ fall: { state: 'down' } }), machine), false);
  assert.equal(tended(run({ out: true }), machine), false);
  assert.equal(tended({ p: { x: 60, z: 3 }, squad: { fall: { state: 'down' }, mates: [] } }, machine), false);
  assert.equal(tended({ p: { x: 60, z: 3 } }, machine), true);
});

test('track the active task, release the final stage and follow a moving mark', () => {
  const station = { task: 'station', x: -25, z: 0, state: 'open' } as const;
  const plan = state({
    order: 7,
    jobs: [station, { ...station, x: 38 }, { ...station, x: 4, locked: true }],
    offered: 0,
    use: { does: 'station', held: 1, seconds: 2 },
  });
  const first = at(0, 0, plan);
  assert.deepEqual(ids(first, 2), [
    [1, true],
    [2, false],
  ]);
  assert.equal(sortieOrders(first, 'E')[0], 'Blood trail 0 / 3');
  assert.deepEqual(sortieHint(first, 'E'), ['E   Hold · Tune probe A', { progress: 0.5 }]);
  const done = { ...station, state: 'done' } as const;
  const mark = { x: 71, z: 12 };
  const live = at(0, 0, state({ order: 7, jobs: [done, done, { ...station, state: 'running', mark }] }));
  assert.strictEqual(tasksLeft(live)[0]!.at, mark);
  assert.equal(sortieOrders(live, 'E')[1][0]!.hint, 'Kill the marked creature');
});

test('a lost crew changes the hold prompt and the wrist. The buried nest leads through its ramp', () => {
  const lost = at(
    0,
    0,
    state({
      order: 6,
      jobs: [{ task: 'station', x: 0, z: 1, state: 'open', fallback: true }],
      use: { does: 'station', held: 0, seconds: 2 },
      offered: 0,
    }),
  );
  assert.equal(sortieOrders(lost, 'F')[1][0]!.title, 'Crew roll');
  assert.equal(sortieHint(lost, 'F')![0], 'F   Hold · Recover the names');
  const ramp = { x: -100, z: 30 };
  const root = state({
    order: 5,
    jobs: [
      { ...nest, state: 'done' },
      { ...nest, mark: ramp },
      { ...machine, locked: true },
    ],
  });
  assert.strictEqual(tasksLeft(at(0, 0, root))[0]!.at, ramp);
  assert.strictEqual(tasksLeft(at(-99, 30, root))[0]!.at, camp.nests[1]);
});
