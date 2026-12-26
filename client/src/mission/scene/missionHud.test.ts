import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConquestState, HoldState, SortieState, WayOut } from '../../rules/operation.ts';
import { setFrame, type Frame } from './frame.ts';
import { listed, missionHint, missionOf, missionPins, missionStrips, missionTasks, tracking } from './missionHud.ts';
import { screenOf } from './screen.ts';

const p = { x: 0, z: 0 };
const exit: WayOut = { x: 8, z: 0, radius: 8, phase: 'locked', clock: 0, span: 0 };
const sortie: SortieState = {
  t: 0,
  level: 0,
  camps: [],
  caches: [],
  finds: [],
  hunted: false,
  call: null,
  breach: null,
  use: null,
  outcome: null,
  exit,
  jobs: [
    { task: 'machine', state: 'open', x: 60, z: 0, beside: 12, span: 60, left: 60 },
    { task: 'carry', state: 'open', x: 22, z: 0, cell: { x: 22, z: 0 }, to: { x: 90, z: 0 }, held: false },
  ],
};
const hold: HoldState = {
  t: 12,
  phase: 'held',
  clock: 225,
  span: 300,
  waves: 1,
  gates: [],
  finds: [],
  use: null,
  outcome: null,
  exit,
  core: { x: 20, z: 0, hp: 237, full: 1000, struck: 10 },
};
const army = { strength: 109.4, full: 110, sweep: 0 };
const conquest: ConquestState = {
  t: 60,
  level: 1,
  ours: 'Crimson',
  theirs: 'Dorset',
  attacks: true,
  armies: [army, army],
  friends: [],
  medics: [],
  finds: [],
  won: null,
  exit,
  hunted: false,
  use: null,
  outcome: null,
  armour: { pool: null, crews: [], falls: [], shells: [] },
  posts: [{ ...p, holder: 'theirs', hold: -0.5, near: [0, 0], radius: 12, changed: null }],
};

// Read the captions drawn by the real mission dispatcher on a phone, including the same field marks it paints.
function draw(run: Parameters<typeof missionStrips>[0], tracked = -1) {
  const words: string[] = [];
  const ctx = {
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
    arc() {},
    moveTo() {},
    lineTo() {},
    beginPath() {},
    closePath() {},
    fill() {},
    stroke() {},
    clip() {},
    fillRect() {},
    fillText(line: string) {
      words.push(line);
    },
  };
  const screen = screenOf({ width: 1480, height: 828, ratio: 2, safe: [4, 30, 17, 42] });
  setFrame({ ctx, screen, run, touchMode: true } as unknown as Frame);
  missionStrips(run, tracked);
  return words;
}

test('the field and the sound use the active mission state, including during extraction', () => {
  assert.equal(missionOf({}), undefined);
  assert.equal(missionOf({ hold }), hold);
  assert.equal(missionOf({ sortie }), sortie);
  assert.equal(missionOf({ conquest }), conquest);
  const ready = { ...sortie, exit: { ...exit, phase: 'ready' as const } };
  assert.equal(missionOf({ sortie: ready }), ready);
});

test('a numbered job follows the codex and compass when tracking switches and when a job finishes', () => {
  const run = { p, sortie };
  for (const tracked of [-1, 0, 1]) {
    const next = missionTasks(run, 'E', tracked)[1][0]!;
    const id = missionPins(run, tracked)[0]!.id;
    assert.equal(next.mark, id);
    assert.ok(draw(run, tracked).includes(next.title));
    assert.ok(draw(run, tracked).includes(String(id)));
  }
  const jobs = [{ ...sortie.jobs[0]!, state: 'done' as const }, sortie.jobs[1]!];
  assert.deepEqual(draw({ p, sortie: { ...sortie, jobs } }, 0), ['JOBS DONE', '1/2', 'UNSEEN', 'Cell', '2']);
});

test('wrist inputs only target the choices currently offered', () => {
  const fight = { p, conquest };
  assert.equal(listed(fight, -1, false), 0);
  assert.equal(tracking(fight, 0), true);
  const ready = { ...exit, phase: 'ready' as const };
  const gate = {
    ...p,
    outX: 1,
    outZ: 0,
    inner: true,
    bars: 'open' as const,
    hp: 40,
    full: 40,
    struck: null,
    called: 8,
  };
  const defense = { p, hold: { ...hold, gates: [gate] } };
  assert.equal(missionTasks(defense, 'E')[1].length, 2);
  for (const run of [defense, { p, conquest: { ...conquest, won: 60, exit: ready } }]) {
    assert.equal(tracking(run, 0), undefined);
    assert.equal(listed(run, 0, false), undefined);
    assert.equal(listed(run, 0, true), undefined);
  }
});

test('the compass hands a post over to the capture strip only inside its circle', () => {
  const edge = { p: { x: conquest.posts[0]!.radius, z: 0 }, conquest };
  assert.equal(missionPins(edge, 0)[0]?.letter, 'A');
  assert.ok(!draw(edge).includes('Taking post A'));
  const inside = { ...edge, p: { ...edge.p, x: edge.p.x - 0.01 } };
  assert.deepEqual(missionPins(inside, 0), []);
  assert.ok(draw(inside).includes('Taking post A'));
});

test('an enemy call and then a breach leave the transmat clock visible at the ring edge and beyond', () => {
  const closing: WayOut = { ...exit, phase: 'closing', clock: 5.2, span: 15 };
  const called = {
    p,
    sortie: { ...sortie, exit: closing, call: { id: 4, left: 1.7, span: 2.8 } },
    host: [{ id: 4, hp: 9, x: 9, z: 0 }],
  };
  assert.deepEqual(draw(called), ['TRANSMAT LEAVES', 'IN RING', '6 S', 'STOP CALLER', '2 S']);
  assert.equal(missionHint(called, 'A'), undefined);
  const breach = { left: 3.2, span: 8, below: 21, mouths: [{ x: 20, z: 10 }] };
  const outside = { p: { x: -0.01, z: 0 }, sortie: { ...sortie, exit: closing, breach } };
  assert.deepEqual(draw(outside), ['TRANSMAT LEAVES', 'OUTSIDE', '6 S', 'ENEMY BREACH', '4 S']);
  assert.equal(missionTasks(outside, 'Use')[3], 'Leaves in 6 S');
  assert.deepEqual(missionHint(outside, 'Use'), ['Get inside the ring']);
});

test('the same Defense hit and health reach the clock and codex, then give way to extraction', () => {
  assert.ok(draw({ p, hold }).includes('MACHINE HIT'));
  assert.ok(draw({ p, hold }).includes('24%'));
  assert.equal(missionTasks({ p, hold }, 'E')[1][0]!.hint, '24% left');
  assert.ok(!draw({ p, hold: { ...hold, t: 13 } }).includes('MACHINE HIT'));
  const ready = { p, hold: { ...hold, phase: 'done' as const, exit: { ...exit, phase: 'ready' as const } } };
  assert.deepEqual(draw(ready), ['DEFENSE DONE', 'CALL TRANSMAT']);
  for (const key of ['A', 'E', 'Use']) assert.ok(missionTasks(ready, key)[2].startsWith(key + '   Hold'));
});

test('a post falls to neutral before the same percentage belongs to the other side', () => {
  const post = conquest.posts[0]!;
  assert.deepEqual(draw({ p, conquest }).slice(-3), ['Taking post A', 'ENEMY', '50%']);
  const flag = (hold: number) => draw({ p, conquest: { ...conquest, posts: [{ ...post, holder: null, hold }] } });
  assert.deepEqual(flag(0).slice(-2), ['Taking post A', '0%']);
  assert.deepEqual(flag(0.5).slice(-3), ['Taking post A', 'YOURS', '50%']);
  const won = { ...conquest, won: 60, exit: { ...exit, phase: 'arriving' as const, clock: 110, span: 120 } };
  assert.deepEqual(draw({ p, conquest: won }), ['TRANSMAT ARRIVES', 'IN RING', '1:50']);
  assert.deepEqual(draw({ p, conquest: { ...won, outcome: 'out' } }), []);
});

const wounded = {
  id: 12,
  kind: 'rescue',
  state: 'open',
  actor: 98,
  near: 2,
  alarm: true,
  hull: null,
  left: 51.9,
  progress: 0,
  x: 34,
  z: -18,
} as const;
const garrison = {
  t: 7,
  phase: 'contact',
  region: 'held',
  ours: 'Crimson',
  friends: [],
  crews: [],
  saved: 0,
  lost: 0,
  radio: null,
  strike: null,
  sites: [wounded],
  use: null,
} as const;

test('a nearby casualty asks once on the compass and leaves both primary choices intact', () => {
  for (const run of [
    { p, hold },
    { p, sortie },
  ]) {
    const asked = { ...run, front: garrison };
    assert.deepEqual(missionTasks(asked, 'Use'), missionTasks(run, 'Use'));
    assert.deepEqual(missionPins(asked).slice(0, -1), missionPins(run));
    assert.equal(missionPins(asked).at(-1)!.letter, '+');
    assert.ok(draw(asked).includes('WOUNDED'));
    assert.ok(draw(asked).includes('39 M · 52 S'));
    for (const key of ['Use', 'E', 'A']) {
      const front = { ...garrison, use: { does: 'rescue' as const, seconds: 2, held: 1.2 } };
      assert.deepEqual(missionHint({ ...run, front }, key), [key + '   Hold · Stabilize soldier', { progress: 0.6 }]);
    }
    for (const front of [
      { ...garrison, phase: 'quiet' as const },
      { ...garrison, sites: [{ ...wounded, state: 'held' as const }] },
      { ...garrison, sites: [{ ...wounded, kind: 'recover' as const }] },
      { ...garrison, sites: [{ ...wounded, state: 'lost' as const }] },
    ]) {
      assert.deepEqual(draw({ ...run, front }), draw(run));
      assert.deepEqual(missionPins({ ...run, front }), missionPins(run));
    }
  }
});

test('an escort points to the transmitter or back to the soldier who fell behind', () => {
  const escort = { ...wounded, kind: 'escort' as const, state: 'moving' as const };
  const apart = { p, sortie, front: { ...garrison, sites: [escort] } };
  assert.equal(missionPins(apart).at(-1)!.distance, 39);
  assert.ok(draw(apart).includes('REGROUP'));
  const together = { p, sortie, front: { ...garrison, sites: [{ ...escort, x: 0, z: 1 }] } };
  assert.equal(missionPins(together).at(-1)!.distance, 8);
  assert.ok(draw(together).includes('Escort to pad'));
});

test('a nearby artillery footprint takes priority over a field report, then yields to the exit clock', () => {
  const radio = { text: 'Patrol under fire. Need cover', left: 2.2 };
  const front = { ...garrison, radio, strike: { x: 8, z: 10, left: 1.7, radius: 5.5 } };
  assert.ok(draw({ p, hold, front }).includes('ALLIED STRIKE'));
  assert.ok(!draw({ p, hold, front }).includes(radio.text));
  assert.ok(draw({ p, hold, front: { ...front, strike: null } }).includes(radio.text));
  const calling = {
    ...hold,
    phase: 'done' as const,
    exit: { ...exit, phase: 'arriving' as const, clock: 5, span: 10 },
  };
  assert.deepEqual(draw({ p, hold: calling, front }), draw({ p, hold: calling }));
  assert.deepEqual(missionPins({ p, hold: calling, front }), missionPins({ p, hold: calling }));
});

test('an escort in a teammate’s care never pulls a distant commander off task or doubles the extraction pin', () => {
  const escort = { ...wounded, kind: 'escort' as const, state: 'moving' as const, escorted: true, x: 18.6, z: 0 };
  const front = { ...garrison, sites: [escort] };
  const run = { p, sortie, front };
  assert.ok(draw(run).includes('Escort to pad'));
  const ready = { p, sortie: { ...sortie, exit: { ...exit, phase: 'ready' as const } } };
  assert.deepEqual(missionPins({ ...ready, front }), missionPins(ready));
  const away = { ...escort, x: 55 };
  assert.deepEqual(draw({ ...run, front: { ...front, sites: [away] } }), draw({ p, sortie }));
  assert.ok(draw({ ...run, front: { ...front, sites: [{ ...away, escorted: false }] } }).includes('REGROUP'));
});

test('live repairs explain blockers, progress and the on-foot requirement over remote radio traffic', () => {
  const repair = {
    ...wounded,
    kind: 'recover' as const,
    actor: null,
    x: 5,
    z: 0,
    hull: 42,
    progress: 0.5,
    covered: true,
    contested: false,
    left: 0,
  };
  const front = { ...garrison, sites: [wounded, repair], radio: { text: 'Distant patrol', left: 2 } };
  const run = { p, hold, front };
  assert.ok(draw(run).includes('Cover repairs'));
  assert.ok(draw(run).includes('5 M · 50%'));
  const post = { ...repair, kind: 'post' as const, hull: null, x: 1 };
  for (const sites of [
    [post, repair],
    [repair, post],
  ]) {
    assert.ok(draw({ ...run, front: { ...front, sites } }).includes('Cover repairs'));
  }
  assert.ok(
    draw({ ...run, front: { ...front, sites: [{ ...repair, contested: true }] } }).includes('Clear the vehicle'),
  );
  const blocked = { ...run, front: { ...front, sites: [wounded, { ...repair, covered: false, progress: 0 }] } };
  assert.ok(draw(blocked).includes('Get in sight'));
  const riding = { ...blocked, ride: { id: 51 } };
  assert.ok(draw(riding).includes('Dismount to help'));
});

test('a secured post stays off the radio unless under attack, and a lost casualty cannot request help', () => {
  const post = { ...wounded, kind: 'post' as const, state: 'held' as const, actor: null };
  const run = { p, sortie, front: { ...garrison, sites: [post] } };
  assert.ok(draw(run).includes('Reinforce post'));
  const quiet = {
    ...run,
    front: {
      ...garrison,
      sites: [
        { ...post, alarm: false },
        { ...wounded, actor: null },
      ],
    },
  };
  assert.deepEqual(draw(quiet), draw({ p, sortie }));
  assert.deepEqual(missionPins(quiet), missionPins({ p, sortie }));
});

test('boss warnings take the local strip only beside live attack lanes', () => {
  const lane = (x: number) => ({
    id: 14,
    kind: 'bulwark',
    hp: 50,
    x,
    z: 13,
    wind: true,
    volley: {
      tracks: [
        [
          { x, z: -8 },
          { x, z: 8 },
        ],
      ],
      start: 0,
      finish: 2,
      radius: 3,
      phase: 1,
    },
  });
  const run = { p, sortie, t: 1, front: garrison, host: [lane(40)] };
  assert.ok(draw(run).includes('WOUNDED'));
  assert.ok(draw({ ...run, host: [lane(40), lane(0)] }).includes('MOVE'));
  assert.ok(draw({ ...run, host: [lane(4)] }).includes('CLEAR'));
});
