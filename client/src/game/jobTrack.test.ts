import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ScoreCommand } from '../platform/messages.ts';
import type { SortieState } from '../rules/operation.ts';
import { ExpeditionTrack } from './expeditionTrack.ts';
import { type JobRun, JobTrack, machines } from './jobTrack.ts';

const exit = { x: 5, z: 5, radius: 6, phase: 'locked', clock: 0, span: 60 } as const;
const machine = { task: 'machine', x: 10, z: 0, state: 'open', left: 60, span: 60, beside: 14 } as const;
const cell = {
  task: 'carry',
  x: 0,
  z: 9,
  to: { x: 0, z: 9 },
  cell: { x: 40, z: 9 },
  held: false,
  state: 'open',
} as const;
const nest = { task: 'nest', x: 50, z: 50, camp: 0, state: 'open' } as const;
const camp = (left: number) => ({ nests: [1, 1, 1].map((full, nth) => ({ x: 0, z: 0, left: nth < left ? full : 0 })) });
const base = { jobs: [machine, cell, nest], camps: [camp(3)], exit, breach: null, outcome: null };

/** What is said as the mission goes through `states`, a tick apart, and where. */
function said(...states: object[]): string[] {
  const track = new JobTrack(),
    heard: string[] = [];
  let ears = 0;
  for (const [nth, state] of states.entries())
    track.follow(
      { t: nth / 10, paused: false, p: { x: 0, z: 0, yaw: 0 }, sortie: { ...base, ...state } } as unknown as JobRun,
      (command: ScoreCommand) => {
        assert.ok(command.kind === 'fx');
        heard.push(command.voice + (command.at ? '@' + command.at.join() : ''));
      },
      () => ears++,
    );
  assert.equal(ears, heard.filter((voice) => voice.includes('@')).length, 'the ear is told of each that has a place');
  return heard;
}
const jobs = (...changed: object[]) => ({ jobs: base.jobs.map((job, nth) => ({ ...job, ...changed[nth] })) });

test('a station reports completion with the regular job cues and no machine or breach sounds', () => {
  const station = (state: 'open' | 'running' | 'done') => ({ task: 'station', state, x: 10, z: 0 });
  const start = station('open');
  const running = { ...station('running'), mark: { x: 5, z: 10 } };
  const done = station('done');
  assert.deepEqual(
    said({ jobs: [start, start] }, { jobs: [running, start] }, { jobs: [done, start] }, { jobs: [done, done] }),
    ['job.done', 'job.all'],
  );
});

test('a machine is heard as it starts, at each part of its run, and as it is done', () => {
  const runs = (left: number) => jobs({ state: 'running', left });
  assert.deepEqual(said({}, runs(60), runs(45), runs(39), runs(20.1), runs(19), jobs({ state: 'done', left: 0 })), [
    'machine.start@10,0',
    'job.start',
    'job.step',
    'job.step',
    'machine.stop@10,0',
    'job.done',
  ]);
});

test('a cell is heard taken up where it lay, put down, taken by another, and set in its place', () => {
  const held = jobs({}, { held: true }),
    lies = jobs({}, { cell: { x: 20, z: 9 } });
  assert.deepEqual(said({}, held, lies, jobs({}, { by: 2, cell: { x: 20, z: 9 } }), jobs({}, { state: 'done' })), [
    'cell.lift@40,9',
    'job.step',
    'cell.put@20,9',
    'cell.lift@20,9',
    'job.step',
    'cell.load@0,9',
    'job.done',
  ]);
});

test('each nest that falls is a step, the last of them the job, and the last job all of them', () => {
  const done = { state: 'done' };
  assert.deepEqual(said({}, { camps: [camp(2)] }, { camps: [camp(0)], ...jobs({}, {}, done) }), [
    'job.step',
    'job.done',
  ]);
  assert.deepEqual(said(jobs(done, done), jobs(done, done, done)), ['job.all']);
});

test('the way out is heard called, come, and how the mission ended; a call for help too', () => {
  const gone = (phase: string, more = {}) => ({ exit: { ...exit, phase }, ...more });
  assert.deepEqual(
    said(
      {},
      { breach: { left: 3 } },
      gone('ready'),
      gone('arriving'),
      gone('closing'),
      gone('gone', { outcome: 'out' }),
    ),
    ['wave', 'exit.siren@5,5', 'exit.call', 'exit.here', 'mission.won'],
  );
  assert.deepEqual(said({}, { outcome: 'down' }), ['mission.lost']);
});

test('a place to hold is heard set up, each time its gates are called, and held', () => {
  const track = new JobTrack(),
    heard: string[] = [],
    stands = (phase: string, ...called: (number | null)[]) => ({
      phase,
      gates: called.map((when) => ({ called: when })),
    });
  const states = [
    stands('ready', null, null),
    stands('ready', 50, null),
    stands('ready', 50, null),
    stands('held', 50, null),
    stands('held', 50, 90),
    stands('held', 130, 90),
    stands('done', 130, 90),
  ];
  for (const [nth, state] of states.entries())
    track.follow(
      {
        t: nth / 10,
        paused: false,
        p: { x: 0, z: 0, yaw: 0 },
        hold: { ...state, exit, outcome: null },
      } as unknown as JobRun,
      (command) => command.kind === 'fx' && heard.push(command.voice),
      () => assert.fail('none of these has a place'),
    );
  assert.deepEqual(heard, ['wave', 'job.start', 'wave', 'wave', 'job.all']);
});

test('one who joins a mission hears nothing of what was done before', () => {
  assert.deepEqual(said(jobs({ state: 'done' })), []);
});

test('a machine runs where it stands, idles with nobody by it, and is not heard far off', () => {
  const heard = (x: number) =>
    machines({
      ...{ t: 0, paused: false, p: { x, z: 0, yaw: 0 } },
      sortie: { jobs: [{ ...machine, state: 'running', left: 30 }] } as unknown as SortieState,
    } as unknown as JobRun);
  const [near, off] = [heard(8)[0]!, heard(-20)[0]!];
  assert.ok(near.gain > 0.9 && near.pan > 0 && near.rate > 0.9);
  assert.ok(off.gain < 0.25 && off.rate < 0.8);
  assert.deepEqual(heard(-90), []);
});

test('a mission caught up with says of what was missed only how it ended, and one begun again cuts the last short', () => {
  const track = new JobTrack(),
    heard: string[] = [];
  const tick = (t: number, state: object) =>
    track.follow(
      { t, paused: false, p: { x: 0, z: 0, yaw: 0 }, sortie: { ...base, ...state } } as unknown as JobRun,
      (command) => command.kind === 'fx' && heard.push(command.voice),
      () => undefined,
    );
  tick(10, {});
  // Four seconds of the mission a tick, as the page catches up, and in the last what is left.
  tick(14, { breach: { left: 3 } });
  tick(18, jobs({ state: 'done' }));
  tick(20, jobs({ state: 'done' }, { state: 'done' }));
  assert.deepEqual(heard, []);
  tick(24, { ...jobs({ state: 'done' }, { state: 'done' }, { state: 'done' }), outcome: 'down' });
  tick(0, {});
  assert.deepEqual(heard, ['mission.lost', 'planet.cut']);
});

test('a fight for posts is heard as each changes hands, as a tank comes for them and as the field is won', () => {
  const track = new JobTrack(),
    heard: string[] = [];
  const [ours, theirs] = [{ holder: 'ours' }, { holder: 'theirs' }],
    none = { holder: null };
  const field = { exit, outcome: null, won: null, armour: { falls: [] }, posts: [none, none] };
  const heavy = (side: string, frame = 'meerkat') => ({ armour: { falls: [{ side, frame }] } });
  const told = [
    ...[{}, { posts: [ours, none] }, { posts: [none, none] }, { posts: [ours, theirs] }],
    ...[heavy('ours'), heavy('theirs'), heavy('theirs', 'mastiff'), heavy('theirs', 'mastiff')],
    { won: 40 },
    { won: 40, outcome: 'out' },
  ].map((state, nth) => {
    heard.length = 0;
    track.follow(
      { t: nth / 10, paused: false, p: { x: 0, z: 0, yaw: 0 }, conquest: { ...field, ...state } } as unknown as JobRun,
      (command) => command.kind === 'fx' && heard.push(command.voice),
      () => undefined,
    );
    return heard.join();
  });
  assert.deepEqual(told, ['', 'job.done', '', 'job.done,wave', '', 'wave', 'wave', '', 'job.all', 'mission.won']);
});

test('a second breach at the same spot gets one directional cue even without an empty tick', () => {
  const track = new ExpeditionTrack();
  const cues: string[] = [];
  const clocks = [0, 3, 2, 1, 3, 2];
  for (const [index, clock] of clocks.entries()) {
    const t = 10 + index;
    const expedition = {
      t,
      powered: false,
      recovered: false,
      shortcut: false,
      opened: false,
      charge: null,
      finds: [],
      warning: clock ? { x: 7, z: 3, clock } : null,
      use: null,
      exit,
      outcome: null,
    };
    track.follow(
      { t, paused: false, p: { x: 0, z: 0, yaw: 0 }, expedition } as unknown as JobRun,
      (msg) => {
        if (msg.kind === 'fx' && msg.voice === 'wave') cues.push(msg.at!.join());
      },
      () => undefined,
    );
  }
  assert.deepEqual(cues, ['7,3', '7,3']);
});

test('the team hears a single extraction and a fresh run clears the ending', () => {
  const track = new ExpeditionTrack();
  const heard: string[] = [];
  const phases = ['ready', 'arriving', 'arriving', 'closing', 'gone', 'gone', 'locked'];
  for (const [index, phase] of phases.entries()) {
    const t = phase === 'locked' ? 0 : 40 + index;
    const expedition = {
      t,
      exit: { ...exit, phase },
      outcome: phase === 'gone' ? 'out' : null,
      powered: true,
      recovered: true,
      charge: null,
      warning: null,
    };
    track.follow(
      { t, paused: false, expedition } as unknown as JobRun,
      (msg) => msg.kind === 'fx' && heard.push(msg.voice),
      () => undefined,
    );
  }
  assert.deepEqual(heard, ['exit.siren', 'exit.call', 'exit.here', 'mission.won', 'planet.cut']);
});

test('the last room clears its reflections on a sudden departure and a finished run', () => {
  const track = new ExpeditionTrack();
  const rooms: (string | null)[] = [];
  const follow = (t: number, acoustics?: string, outcome: string | null = null) => {
    const expedition = acoustics && { t, exit, acoustics, charge: null, outcome };
    track.follow(
      { t, paused: false, expedition } as unknown as JobRun,
      (msg) => {
        if (msg.kind === 'reflections') rooms.push(msg.mode);
      },
      () => undefined,
    );
  };
  follow(12, 'chamber');
  follow(13, 'chamber');
  follow(14, 'tunnel');
  follow(0);
  follow(1, 'hold');
  follow(2, 'hold', 'out');
  follow(3);
  assert.deepEqual(rooms, ['chamber', 'tunnel', null, 'hold', null]);
});
