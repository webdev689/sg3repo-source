import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planExpedition } from '../operations/expeditionPlan.ts';
import { directions } from '../operations/expeditionPath.ts';
import { ShiftLog } from '../operations/expeditionLog.ts';
import type { ExpeditionState, ConquestState, HoldState, SortieState, WayOut } from '../../rules/operation.ts';
import { setFrame, type Frame } from './frame.ts';
import { listed, missionHint, missionOf, missionPins, missionStrips, missionTasks, tracking } from './missionHud.ts';
import { screenOf } from './screen.ts';

const screen = screenOf({ width: 1480, height: 828, ratio: 2, safe: [4, 30, 17, 42] });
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
function draw(
  run: Parameters<typeof missionStrips>[0],
  tracked = -1,
  field?: Pick<NonNullable<Frame['field']>, 'shift'>,
) {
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
  setFrame({ ctx, screen, run, field, touchMode: true } as unknown as Frame);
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
    assert.match(missionHint({ p: aboard, ...job }, 'Use')![0], /Inspect/);
  }
  const supply = { ...sortie, exit: leaving, use: { ...use, does: 'open' as const } };
  assert.deepEqual(missionHint({ p: outside, sortie: supply }, 'Use'), ['Get inside the ring']);
  const gate = { ...hold, exit: leaving, use: { ...use, does: 'open' as const } };
  assert.match(missionHint({ p: outside, hold: gate }, 'Use')![0], /Open gate/);
  const dismount = { ...conquest, exit: leaving, use: { ...use, does: 'leave' as const } };
  assert.match(missionHint({ p: outside, conquest: dismount }, 'Use')![0], /Get out/);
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

test('the codex can lead a soldier home from either side while another tracks the recorder', () => {
  const shift = planExpedition(1, 1),
    route = directions(shift);
  const expedition: ExpeditionState = {
    t: 96,
    powered: true,
    recovered: true,
    opened: false,
    shortcut: false,
    use: null,
    warning: null,
    outcome: null,
    charge: null,
    finds: [],
    exit: { ...exit, ...shift.exit, phase: 'ready' },
  };
  const run = { p: shift.roll, expedition };
  const field = { shift, route: (from: typeof p, to: typeof p) => route(from, to, expedition) };
  setFrame({ screen, run, field, touchMode: true } as unknown as Frame);
  assert.equal(missionOf(run), expedition);
  assert.equal(listed(run, -1, true), 1);
  assert.equal(tracking(run, 1), true);
  assert.deepEqual(
    missionTasks(run, 'E', -1)[1].map((stop) => stop.title),
    ['Freight door', 'Recorder'],
  );
  assert.equal(missionPins(run, 1)[0]!.id, 2);
  assert.equal(missionTasks(run, 'E', 1)[1][0]!.title, 'Recorder');
  assert.equal(missionTasks({ ...run, p: shift.exit }, 'E', -1)[1][0]!.title, 'Entry pad');
  assert.equal(tracking({ expedition: { ...expedition, opened: true } }, 1), undefined);
  assert.equal(missionHint({ ...run, p: shift.doors[2]! }, 'E')?.[0], 'Use the switch inside to open the freight door');
});

test('each site reveals its own last words only after the optional recording', () => {
  const log = new ShiftLog();
  for (const [seed, line] of [
    [1, /belt/],
    [2, /brother/],
    [3, /timer/],
  ] as const) {
    log.clear();
    const shift = planExpedition(seed, 1);
    const expedition: ExpeditionState = {
      t: 90,
      powered: true,
      recovered: true,
      opened: false,
      shortcut: false,
      use: null,
      warning: null,
      outcome: null,
      charge: null,
      finds: [],
      exit: { ...exit, phase: 'ready' },
    };
    const now = { t: 90, dead: false, expedition };
    assert.equal(log.read(shift, now), null, 'no stale intro for someone joining after the roll');
    const after = { ...now, t: 94, expedition: { ...expedition, t: 94, opened: true } };
    assert.match(log.read(shift, after)!.text, line);
    assert.equal(log.read(shift, { ...after, t: 110 }), null);
  }
});

const testSite = planExpedition(3, 1);
const relay: ExpeditionState = {
  t: 40,
  powered: false,
  recovered: false,
  shortcut: false,
  opened: false,
  charge: 4.8,
  use: null,
  exit,
  warning: null,
  finds: [],
  outcome: null,
};
const loaded: ExpeditionState = {
  ...relay,
  powered: true,
  recovered: true,
  opened: true,
  charge: null,
  exit: { ...exit, ...testSite.exit, phase: 'ready' },
  finds: [{ ...testSite.box, x: testSite.box.x + 4, kind: 'weapon', count: 1, taken: null }],
};

test('the compass points along the short turn between platforms until the aisle is clear', () => {
  const shift = testSite;
  const room = shift.rooms.find((room) => room.crossing)!;
  const { side, pads } = room.crossing!;
  const first = pads[0]!;
  const route = directions(shift);
  const field = { shift, route: (from: typeof p, to: typeof p) => route(from, to, relay) };
  for (const sign of [-1, 1]) {
    const z = first.z + side * (first.d / 2 + 0.65);
    const run = { p: { x: first.x + sign, z }, expedition: relay };
    setFrame({ screen, field, run } as unknown as Frame);
    const [x] = field.route(run.p, shift.relay)[0]!;
    assert.ok(Math.abs(x - run.p.x) < 1.8);
    assert.equal(missionPins(run)[0]!.bearing, (sign * Math.PI) / 2);
    assert.equal(missionPins({ ...run, p: { x, z } })[0]!.bearing, Math.atan2(0, z - room.z));
  }
});

test('relay clock reflects live defenders and the strict six-metre guard boundary', () => {
  const field = { shift: testSite };
  const p = { ...testSite.relay, x: testSite.relay.x + 6 };
  const run = { p, expedition: relay };
  assert.deepEqual(draw(run, -1, field), ['RELAY PAUSED', 'STEP IN', '5 S']);
  assert.match(missionTasks(run, 'E')[2], /paused/);
  const screened = { p: testSite.relay, expedition: { ...relay, relayGuard: null } };
  assert.deepEqual(draw(screened, -1, field), ['RELAY PAUSED', 'STEP IN', '5 S']);
  assert.match(missionTasks(screened, 'E')[2], /paused/);
  const buddy = (fall: object | null) => ({
    ...run,
    squad: { mates: [{ p: testSite.relay, fall }], fall: null } as unknown as NonNullable<
      Parameters<typeof missionStrips>[0]['squad']
    >,
  });
  assert.deepEqual(draw(buddy({}), -1, field), ['RELAY PAUSED', 'STEP IN', '5 S']);
  assert.deepEqual(draw(buddy(null), -1, field), ['HOLD RELAY', 'ALLY IN', '5 S']);
  assert.match(missionTasks(buddy(null), 'E')[2], /5 S/);
  const at = { ...run, p: testSite.relay, expedition: { ...relay, warning: { ...testSite.relay, clock: 1.15 } } };
  assert.deepEqual(draw(at, -1, field), ['HOLD RELAY', 'IN RING', '5 S', 'BREACH', 'HOLD HERE', '2 S']);
  assert.match(missionHint(at, 'E')![0], /Stay here/);
});

test('a wall can leave the breach unguarded despite the local distance, and only the room can award the block', () => {
  const field = { shift: testSite };
  for (const [guard, label, hint] of [
    [null, 'BLOCK BREACH', /breach in sight/],
    ['mate', 'COVER ALLY', /Cover your squadmate/],
    ['self', 'HOLD HERE', /Stay here/],
  ] as const) {
    const warning = { ...testSite.roll, clock: 1.2, guard };
    const run = { p: testSite.roll, expedition: { ...loaded, warning } };
    assert.deepEqual(draw(run, -1, field).slice(-3), ['BREACH', label, '2 S']);
    assert.match(missionHint(run, 'E')![0], hint);
  }
});

test('an opened recorder keeps its second pin on the actual case only for its owner until collection', () => {
  const field = { shift: testSite };
  const run = { p: testSite.box, expedition: loaded };
  assert.deepEqual(draw(run, 1, field), ['INSPECT WEAPON', '4 M', '1   EXTRACT', 'CODEX']);
  assert.equal(missionTasks(run, 'E', 1)[1][0]!.x, loaded.finds[0]!.x);
  assert.equal(missionPins(run, 1)[0]!.distance, 4);
  const collected = { ...run, expedition: { ...loaded, finds: loaded.finds.map((f) => ({ ...f, taken: 42 })) } };
  assert.equal(listed(collected, 1, false), undefined);
  assert.equal(missionPins(collected, 1).length, 1);
  assert.match(missionTasks(collected, 'E', 1)[2], /Return to the entry pad/);
  assert.equal(tracking(run, 1), true);
});

test('the recorder reports the local pack and drops the weapon pin after a swap or dismantling', () => {
  const slot = { id: 'field-coins', kind: 'credits' as const, count: 24, tier: 0, x: 0, y: 0 };
  const cargo = { pad: 0, revision: 2, opened: 0, pack: { width: 6, height: 6, items: [slot] } };
  const pile = loaded.finds[0]!;
  for (const find of [
    { ...pile, item: { ...slot, id: 'deployed', kind: 'medkit' as const, count: 1 } },
    { ...pile, container: 'satchel' as const },
    { ...pile, taken: 42 },
  ]) {
    const run = { p: testSite.box, expedition: { ...loaded, finds: [find], cargo } };
    draw(run, 1, { shift: testSite });
    assert.equal(listed(run, 1, false), undefined);
    assert.equal(missionHint(run, 'E'), undefined);
    const [, tasks, action, hint] = missionTasks(run, 'E', 1);
    assert.equal(tasks.length, 1);
    assert.equal(action, 'Return to the entry pad.');
    assert.equal(hint, 'Found: 24 Credits');
  }
});

test('last call overrides a breach or pickup prompt outside the departure ring', () => {
  const run = {
    p: testSite.box,
    expedition: {
      ...loaded,
      exit: { ...loaded.exit, phase: 'closing' as const, clock: 2, span: 12 },
      warning: { ...testSite.box, clock: 1.5 },
      use: { does: 'take' as const, held: 0, seconds: 1 },
    },
  };
  assert.deepEqual(draw(run, 1, { shift: testSite }).slice(0, 3), ['TRANSMAT LEAVES', 'OUTSIDE', '2 S']);
  assert.equal(missionHint(run, 'E')![0], 'Get inside the ring');
  assert.equal(missionTasks(run, 'E', 1)[1][0]!.title, 'Transmat');
  assert.equal(missionTasks({ ...run, expedition: { ...run.expedition, outcome: 'left' } }, 'E')[1].length, 0);
});

test('simultaneous recorder and shortcut actions preserve the recording and expire without stale replay', () => {
  const log = new ShiftLog();
  const read = (t: number, s: ExpeditionState, dead = false) =>
    log.read(testSite, { t, dead, expedition: { ...s, t } });
  const both = { ...loaded, shortcut: true };
  assert.equal(read(42, { ...loaded, opened: false }), null);
  const audio = read(43, both)!;
  assert.match(audio.text, /defrost timer/);
  assert.strictEqual(read(44, both), audio);
  assert.match(read(audio.end + 0.01, both)!.text, /route through freight is open/);
  assert.equal(read(67, both), null);
  assert.equal(read(1, { ...relay, t: 1 }), null);
  assert.match(read(1.5, relay)!.text, /freighter/);
  assert.equal(read(2, relay, true), null);
  assert.equal(read(90, both), null);
  assert.equal(read(0, relay), null);
  assert.equal(read(80, both), null, 'reconnecting does not replay a backlog');
});

test('a call from the entry keeps the inside latch on the runner’s watch until it opens', () => {
  const shift = testSite,
    route = directions(shift);
  for (const phase of ['arriving', 'closing'] as const) {
    const expedition: ExpeditionState = {
      ...loaded,
      exit: { ...loaded.exit, phase, clock: 9, span: 12 },
      use: { does: 'release', held: 0.4, seconds: 0.8 },
    };
    const run = { p: shift.release, expedition };
    const field = { shift, route: (a: typeof p, b: typeof p) => route(a, b, expedition) };
    setFrame({ screen, field, run } as unknown as Frame);
    const orders = missionTasks(run, 'E', 1);
    assert.equal(orders[1][0]!.title, 'Freight door');
    assert.match(orders[3], /9 S/);
    assert.equal(missionPins(run, 1)[0]!.distance, 0);
    assert.equal(missionHint(run, 'E')?.[1]?.progress, 0.5);
    assert.equal(missionTasks({ ...run, p: shift.exit }, 'E')[1][0]!.title, 'Transmat');
    const missing = { shift, route: () => [] };
    setFrame({ screen, field: missing, run } as unknown as Frame);
    assert.equal(missionTasks(run, 'E')[1][0]!.title, 'Transmat');
    const unlocked = { ...expedition, shortcut: true, use: null };
    const after = { shift, route: (a: typeof p, b: typeof p) => route(a, b, unlocked) };
    setFrame({ screen, field: after, run: { ...run, expedition: unlocked } } as unknown as Frame);
    assert.equal(missionTasks({ ...run, expedition: unlocked }, 'E')[1][0]!.title, 'Transmat');
    assert.equal(missionPins({ ...run, expedition: unlocked })[0]!.distance, 42);
  }
});

test('dispatch answers a recorder recovered before, with or after the transmat call', () => {
  for (const when of [1, 3, 5]) {
    const log = new ShiftLog();
    const words = new Set<string>();
    for (let i = 0; i < 32; i++) {
      const t = 50 + i;
      const expedition: ExpeditionState = {
        ...loaded,
        t,
        opened: i >= when,
        exit: { ...loaded.exit, phase: i >= 3 ? 'arriving' : 'ready' },
      };
      const line = log.read(testSite, { t, dead: false, expedition });
      if (line) words.add(line.born + '/' + line.text);
    }
    const lines = [...words];
    assert.equal(lines.filter((word) => word.includes('defrost timer')).length, 1);
    assert.equal(lines.filter((word) => word.includes('Leave the timer')).length, 1);
    assert.match(lines.at(-1)!, /Leave the timer/);
    assert.doesNotMatch(lines.join(' '), /still sealed/);
  }
});

test('an unvisited service room never tells its story over the squad radio', () => {
  for (const seed of [4, 5, 6]) {
    const shift = planExpedition(seed, 1);
    const room = shift.rooms.find((r) => ['Litter intake', 'Crosscut', 'Night dispatch'].includes(r.name))!;
    const log = new ShiftLog();
    const read = (t: number, p: { x: number; z: number }) =>
      log.read(shift, { p, t, dead: false, expedition: { ...relay, t, charge: null } });
    assert.equal(read(40, shift.landing), null);
    assert.equal(read(41, shift.landing), null);
    assert.equal(read(42, room)?.who, room.name);
    assert.equal(read(49, room), null);
    assert.equal(read(50, room), null);
  }
});

test('calling the transmat shows who is in range without claiming a successful extraction', () => {
  const shift = testSite;
  const point = (x: number) => ({ ...shift.exit, x: shift.exit.x + x });
  const squad = {
    mates: [
      { p: point(8), fall: null },
      { p: point(8.01), fall: null },
      { p: point(4), fall: { state: 'down' } },
    ],
    fall: null,
  } as unknown as NonNullable<Parameters<typeof missionStrips>[0]['squad']>;
  const call = { ...loaded, use: { does: 'call' as const, held: 0.5, seconds: 1 } };
  const run = { p: shift.exit, squad, expedition: call };
  draw(run, -1, { shift });
  assert.match(missionHint(run, 'E')![0], /3\/4 in ring/);
  const exit = { ...loaded.exit, phase: 'arriving' as const, span: 45, clock: 10 };
  const active = { ...run, expedition: { ...loaded, exit } };
  const words = draw(active, -1, { shift });
  for (const word of ['SQUAD INSIDE', '3/4', '1 DOWN']) assert.ok(words.includes(word));
  const warning = { ...shift.relay, clock: 2 };
  const alarm = draw({ ...active, expedition: { ...loaded, exit, warning } }, -1, { shift });
  assert.ok(alarm.includes('BREACH') && !alarm.includes('SQUAD INSIDE'));
  for (const use of ['Use', 'E', 'A']) {
    const [, , action, clock] = missionTasks({ ...active, expedition: { ...loaded, exit, warning } }, use);
    assert.match(action, /3\/4 in ring · 1 down/);
    assert.equal(clock, 'Arrives in 10 S');
  }
});

test('the same control starts the relay, copies the crew roll and plays the recording', () => {
  const field = { shift: testSite };
  for (const [does, at, state, label] of [
    ['relay', testSite.relay, { ...relay, charge: null }, 'Start relay'],
    ['roll', testSite.roll, { ...relay, powered: true, charge: null }, 'Copy crew roll'],
    ['box', testSite.box, { ...loaded, opened: false }, 'Play recording'],
    ['release', testSite.release, loaded, 'Open freight door'],
    ['call', testSite.exit, loaded, 'Call transmat'],
  ] as const) {
    const run = { p: at, expedition: { ...state, use: { does, held: 0.4, seconds: 1 } } };
    draw(run, -1, field);
    for (const use of ['E', 'Use', 'A']) {
      const [prompt, bar] = missionHint(run, use)!;
      assert.equal(prompt, use + '   Hold · ' + label);
      assert.equal(bar?.progress, 0.4);
    }
  }
});

test('a closed door identifies the action that opens it, then drops the prompt', () => {
  const field = { shift: testSite };
  for (const door of testSite.doors) {
    const run = { p: door, expedition: { ...relay, charge: null } };
    draw(run, -1, field);
    const label = missionHint(run, 'E')![0];
    assert.match(
      label,
      door.kind === 'relay' ? /Restore power/ : door.kind === 'roll' ? /Copy the crew roll/ : /switch inside/,
    );
    assert.equal(missionHint({ ...run, expedition: { ...loaded, shortcut: true, finds: [] } }, 'E'), undefined);
  }
});

test('split feed keeps each soldier’s pin as the nearer job changes, then retires it', () => {
  const shift = planExpedition(19, 1);
  const incident = { job: 2 as const, panel: shift.rooms[1]!, intake: false, isolated: false, spent: false };
  const expedition = { ...relay, charge: null, incident };
  const run = { p: shift.landing, expedition };
  const path = directions(shift);
  const field = { shift, route: (a: typeof p, b: typeof p) => path(a, b, expedition) };
  assert.equal(draw(run, -1, field)[0], 'CLOSE BREAKER');
  const breaker = listed(run, -1, false)!;
  const power = listed(run, -1, true)!;
  assert.notEqual(power, breaker);
  assert.match(missionTasks(run, 'E')[3], /either order/);
  assert.equal(missionTasks(run, 'E', power)[1][0]!.title, 'Relay');
  const near = { ...run, p: shift.relay };
  assert.equal(listed(near, -1, false), power);
  assert.equal(listed(near, breaker, true), power);
  assert.equal(missionPins(near, breaker)[0]!.id, 1);
  assert.equal(missionTasks(near, 'E', breaker)[1][0]!.title, 'Circuit box');
  const charging = { ...near, expedition: { ...relay, incident } };
  assert.deepEqual(draw(charging, breaker, field), ['HOLD RELAY', 'IN RING', '5 S', '1   CLOSE BREAKER', 'CODEX']);
  const live = { ...run, expedition: { ...expedition, powered: true } };
  assert.equal(tracking(live, power), undefined);
  assert.equal(missionTasks(live, 'E', power)[1][0]!.title, 'Circuit box');
  const exit = { ...run, expedition: loaded };
  assert.equal(tracking(exit, breaker), false);
  assert.equal(missionPins(exit, breaker)[0]!.id, 1);
});

test('a split relay paused without a guard asks for a soldier in the ring on the watch and strip', () => {
  const shift = planExpedition(24, 4);
  const incident = { job: 2 as const, panel: shift.rooms[1]!, intake: false, isolated: false, spent: false };
  const run = { p: shift.landing, expedition: { ...relay, incident } };
  draw(run, -1, { shift });
  const power = listed(run, -1, true)!;
  assert.deepEqual(draw(run, power, { shift }).slice(0, 3), ['RELAY PAUSED', 'STEP IN', '5 S']);
  const [, tasks, action] = missionTasks(run, 'E', power);
  assert.equal(tasks[0]!.hint, 'Step in');
  assert.match(action, /paused/);
});

test('four soldiers can hold the relay and work the breaker until the last guard goes down', () => {
  const shift = planExpedition(21, 3);
  const incident = { job: 2 as const, panel: shift.rooms[1]!, intake: false, isolated: false, spent: false };
  const mates = [shift.landing, shift.relay, shift.relay];
  const crew = (down: number) => ({
    p: incident.panel,
    expedition: { ...relay, incident },
    squad: {
      fall: null,
      mates: mates.map((p, i) => ({ p, fall: i >= 3 - down ? {} : null })),
    } as unknown as NonNullable<Parameters<typeof missionStrips>[0]['squad']>,
  });
  const run = crew(1);
  assert.deepEqual(draw(run, -1, { shift }), ['HOLD RELAY', 'ALLY IN', '5 S', '1   CLOSE BREAKER', 'CODEX']);
  const power = listed(run, -1, true)!;
  assert.match(missionTasks(run, 'E')[2], /Close the breaker/);
  assert.match(missionTasks(run, 'E')[3], /both ends/);
  assert.match(missionTasks(run, 'E', power)[2], /Cover your squadmate/);
  const last = crew(2);
  assert.equal(draw(last, power, { shift })[0], 'RELAY PAUSED');
  assert.match(missionTasks(last, 'E', power)[2], /paused/);
});

test('optional isolation yields to the two transmitters and live shutter warning after the copy', () => {
  const shift = planExpedition(28, 1);
  const field = { shift };
  const incident = { job: 3 as const, panel: shift.rooms[1]!, intake: true, isolated: false, spent: false };
  const before = { p: shift.roll, expedition: { ...relay, powered: true, charge: null, incident } };
  draw(before, -1, field);
  const panel = listed(before, -1, true)!;
  assert.equal(draw(before, panel, field)[0], 'ISOLATE LINE');
  const expedition = { ...before.expedition, recovered: true, incident: { ...incident, age: 6.2 } };
  const send = { p: shift.release, expedition };
  assert.equal(draw(send, panel, field)[0], 'FREIGHT TRANSMITTER');
  assert.equal(tracking(send, panel), false);
  assert.match(missionTasks(send, 'E')[3], /6 S/);
  const power = listed(send, -1, true)!;
  assert.equal(draw(send, power, field)[0], 'RELAY TRANSMITTER');
  assert.match(missionTasks(send, 'E', power)[2], /from the relay/);
  const near = { ...send, p: shift.relay };
  assert.equal(listed(near, -1, false), power);
  const closed = { ...expedition.incident, spent: true, age: 12.2, intake: false };
  const sealed = { ...near, expedition: { ...expedition, shortcut: true, incident: closed } };
  assert.match(missionTasks(sealed, 'E', power)[3], /Freight is open/);
  assert.equal(missionTasks(sealed, 'E', power)[1][0]!.title, 'Relay');
  const ready = { ...send, expedition: { ...loaded, opened: false, incident: expedition.incident } };
  assert.equal(tracking(ready, power), false);
  assert.match(missionTasks(ready, 'E')[3], /6 S/);
});

test('the compass keeps a short turn around the desk until the wall lane opens', () => {
  const shift = planExpedition(1, 0);
  const pad = { ...loaded.exit, ...shift.exit, phase: 'arriving' as const };
  const state = { ...loaded, shortcut: true, exit: pad };
  const route = directions(shift);
  const field = { shift, route: (from: typeof p, to: typeof p) => route(from, to, state) };
  const run = { p: { x: -49.53, z: -103.03 }, expedition: state };
  setFrame({ screen, field, run } as unknown as Frame);
  const [x, z] = field.route(run.p, shift.exit)[0]!;
  assert.ok(Math.hypot(x - run.p.x, z - run.p.z) < 1.8);
  assert.equal(missionPins(run)[0]!.bearing, -Math.PI / 2);
  assert.equal(Math.abs(missionPins({ ...run, p: { x, z } })[0]!.bearing), Math.PI);
});
