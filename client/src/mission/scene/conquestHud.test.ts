import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConquestPost, ConquestState } from '../../rules/operation.ts';
import { conquestHint, conquestOrders, conquestPins, postLine } from './conquestHud.ts';
import { trendOf } from './conquestTasks.ts';

const post = (x: number, holder: ConquestPost['holder'], diff: Partial<ConquestPost> = {}): ConquestPost => ({
  ...{ name: 'Mine', x, z: 0, radius: 12, holder, near: [0, 0], changed: null },
  hold: holder === 'ours' ? 1 : holder === 'theirs' ? -1 : 0,
  ...diff,
});
const army = { strength: 100, full: 110, sweep: 0 };
const exit = { x: 0, z: 90, radius: 4, phase: 'locked', clock: 0, span: 0 } as const;
const state = (diff: Partial<ConquestState<unknown>> = {}): ConquestState<unknown> => ({
  ...{ t: 60, level: 1, ours: 'Crimson', theirs: 'Dorset', attacks: true, armies: [army, army], friends: [] },
  ...{ medics: [], finds: [], won: null, exit, hunted: false, use: null, outcome: null },
  armour: { pool: null, crews: [], falls: [], shells: [] },
  posts: [post(-200, 'ours'), post(-100, null), post(0, null), post(100, 'theirs'), post(200, 'theirs')],
  ...diff,
});
const at = (x: number, conquest: ConquestState<unknown>, mates: unknown[] = []) =>
  ({ p: { x, z: 0 }, conquest, squad: { mates } }) as unknown as Parameters<typeof postLine>[0];
const says = (x: number, diff: Partial<ConquestState<unknown>> = {}) => postLine(at(x, state(diff)))?.label;
/** The posts, with one of them changed. */
const but = (n: number, diff: Partial<ConquestPost>) =>
  state().posts.map((was, i) => (i === n ? { ...was, ...diff } : was));

test('a post goes the way of whoever has more there, and one of the squad counts for two', () => {
  const [run, two] = [at(0, state()), at(0, state(), [{ slot: 1, p: { x: 2, z: 0 }, fall: null, out: false }])];
  const trend = (where: typeof run, near: ConquestPost['near']) => trendOf(where, post(0, null, { near }));
  assert.equal(trend(run, [0, 0]), 'ours');
  assert.equal(trend(run, [0, 2]), 'even');
  assert.equal(trend(run, [0, 3]), 'theirs');
  assert.equal(trend(two, [0, 3]), 'ours');
  const lying = { ...two, squad: { ...two.squad, fall: {} } } as typeof two;
  assert.equal(trend(lying, [0, 2]), 'even', 'whoever is down counts for nothing');
  assert.equal(trendOf(at(50, state()), post(0, null)), null, 'nobody is there');
  assert.equal(trendOf(at(0, state({ won: 50 })), post(0, null)), null, 'the field is won');
});

test('the line says how the post the player stands at goes, and never that a post they do not have is being lost', () => {
  assert.equal(says(0), 'Taking post C');
  assert.equal(says(0, { posts: but(2, { near: [0, 2] }) }), 'Fight for post C');
  assert.equal(says(0, { posts: but(2, { near: [0, 3] }) }), 'Losing post C');
  assert.equal(says(-200), 'Post A is yours');
  assert.equal(says(-200, { posts: but(0, { near: [0, 3] }) }), 'Losing post A');
  assert.equal(says(100, { posts: but(3, { near: [0, 5] }) }), 'Clear post D');
  assert.equal(says(100, { posts: but(3, { near: [0, 1] }) }), 'Taking post D');
  assert.equal(says(50), undefined);
});

test('a post that has just changed hands is told of from anywhere, and a field about to be lost before all else', () => {
  assert.equal(says(50, { posts: but(1, { holder: 'ours', hold: 1, changed: 58 }) }), 'Post B taken');
  assert.equal(says(50, { posts: but(1, { holder: 'theirs', hold: -1, changed: 58 }) }), 'Enemy took post B');
  assert.equal(says(50, { posts: but(1, { holder: 'ours', hold: 1, changed: 50 }) }), undefined);
  assert.equal(says(-200, { armies: [army, { ...army, sweep: 0.4 }] }), 'They hold every post');
  const armour = {
    ...state().armour,
    falls: [{ frame: 'meerkat', side: 'theirs', x: 0, z: 0, yaw: 0, at: 58 } as const],
  };
  assert.equal(says(-200, { armour }), 'Enemy Meerkat lands');
  const walker = { ...armour, falls: [{ ...armour.falls[0]!, frame: 'mastiff' as const }] };
  assert.equal(says(-200, { armour: walker }), 'Enemy Mastiff lands');
  assert.equal(says(50, { armies: [{ ...army, sweep: 0.4 }, army] }), 'Hold every post');
});

test('the compass marks every post but the one stood at, the most wanted first, and then only the way out', () => {
  const pins = (x: number, diff: Partial<ConquestState<unknown>> = {}, tracked = -1) =>
    conquestPins(at(x, state(diff)), tracked).map(({ letter, side, focus }) => [letter, side, focus]);
  assert.deepEqual(pins(-90), [
    ['C', null, false],
    ['D', 'theirs', false],
    ['E', 'theirs', false],
    ['A', 'ours', false],
  ]);
  assert.deepEqual(pins(-50, {}, 4)[0], ['E', 'theirs', true]);
  assert.deepEqual(
    conquestPins(at(0, state({ won: 60, exit: { ...exit, phase: 'ready' } }))).map(({ distance }) => distance),
    [90],
  );
  assert.deepEqual(pins(0, { outcome: 'out' }), []);
});

test('the wrist gives the two posts most wanted and why, and the way out once there is one', () => {
  const orders = (diff: Partial<ConquestState<unknown>> = {}) => conquestOrders(at(-120, state(diff)), 'E');
  const told = (diff?: Partial<ConquestState<unknown>>) => orders(diff)[1].map(({ title, hint }) => [title, hint]);
  assert.equal(orders()[0], 'Posts 1 / 5');
  assert.deepEqual(told(), [
    ['Post B', 'Open post'],
    ['Post C', 'Open post'],
  ]);
  assert.deepEqual(told({ posts: but(0, { near: [0, 3], hold: 0.4 }) })[1], ['Post A', 'Defend it']);
  assert.equal(told({ won: 60, exit: { ...exit, phase: 'ready' } })[0]![1], 'Ready to call');
});

test('the prompt teaches how a post is taken until one is, and then offers the transmat', () => {
  const hint = (diff: Partial<ConquestState<unknown>>) => conquestHint(at(-50, state(diff)), 'E')?.[0];
  assert.equal(hint({ t: 5 }), 'Stand in a ring to take its post');
  assert.equal(hint({ t: 5, posts: but(1, { changed: 4 }) }), undefined);
  assert.equal(hint({ t: 30 }), undefined);
  assert.equal(hint({ use: { does: 'call', held: 0.6, seconds: 1.2 } }), 'E   Hold · Call transmat');
  assert.equal(hint({ use: { does: 'man', held: 0, seconds: 0.4 } }), 'E   Hold · Drive and fire');
});

test('what lies on the field is named as it is taken, and counted on the wrist once it is', () => {
  const lies = { kind: 'alloy', count: 2, x: -48, z: 0, taken: null } as const,
    far = { kind: 'shards', count: 10, x: 90, z: 0, taken: 12 } as const;
  const cargo = (kind: 'shards' | 'credits', count: number) => ({
    pad: 0,
    revision: 2,
    opened: 1,
    pack: { width: 5, height: 5, items: [{ kind, id: 'field-a', count, tier: 0, x: 1, y: 1 }] },
  });
  const here = at(
    -50,
    state({ finds: [far, lies], cargo: cargo('shards', 10), use: { does: 'take', held: 0, seconds: 0.6 } }),
  );
  assert.equal(conquestHint(here, 'E')?.[0], 'E   Hold · Inspect 2 Alloy');
  assert.equal(conquestOrders(here, 'E')[3], 'Found: 10 Shards');
  const paid = at(-50, state({ finds: [lies], cargo: cargo('credits', 15) }));
  assert.equal(conquestOrders(paid, 'E')[3], 'Found: 15 Credits');
  assert.equal(
    conquestOrders(at(-50, state({ finds: [lies] })), 'E')[3],
    'Each soldier lost costs that side 1 reinforcement.',
  );
});

test('the motor pool and the closest incoming fire appear on the live tally', () => {
  const armour = { ...state().armour, pool: { post: 2, wait: 8 } };
  const run = at(50, state({ armour }));
  assert.equal(postLine(run)?.label, 'Post C   Take the motor pool');
  assert.match(conquestOrders(run, 'E')[2], /Post C has the motor pool/);
  const shell = { slot: 5, army: 'theirs', observer: 2, age: 1.4, x: 44, y: 12, z: 0, yaw: 0, seed: 1 } as const;
  assert.match(postLine({ ...run, works: [shell] })!.label, /Enemy artillery.*2.0 s.*6 m/);
  const ally = { ...shell, army: 'ours', x: 48 } as const;
  assert.match(postLine({ ...run, works: [shell, ally] })!.label, /Enemy/);
  assert.match(postLine({ ...run, works: [ally, { ...shell, x: 36 }] })!.label, /Allied/);
  assert.match(postLine({ ...run, works: [shell, { ...shell, x: 41, age: 2.4 }] })!.label, /1.0 s.*9 m/);
  assert.equal(postLine({ ...run, works: [{ ...shell, age: 3.41 }] })!.label, postLine(run)?.label);
});

test('nearby sections report a contact between posts without obscuring capture or warning text', () => {
  const order = { section: 2, task: 'support', x: 74, z: 0, toX: 110, toZ: 42, post: 3, count: 3 } as const;
  const maneuvers = [order];
  assert.match(says(50, { maneuvers }) ?? '', /Section 3 in contact +24 m/);
  assert.equal(says(-150, { maneuvers }), undefined);
  assert.equal(says(50, { maneuvers: [{ ...order, task: 'screen' }] }), undefined);
  assert.equal(says(0, { maneuvers }), 'Taking post C');
  assert.equal(says(50, { maneuvers, armies: [army, { ...army, sweep: 0.4 }] }), 'They hold every post');
});

test('the tally names the friendly section and its final post only for an active order', () => {
  const directive = { section: 1, post: 2 };
  assert.equal(says(50, { directive }), 'Section 2 joins the push on C');
  assert.equal(says(50, { directive, ours: 'Jovian' }), 'Section 2 flanks toward C');
  assert.equal(says(50, { directive: { ...directive, post: 0 }, ours: 'Saturnian' }), 'Section 2 relieves A');
  assert.equal(says(50, { directive, ours: 'Dorset', theirs: 'Jovian' }), 'Section 2 scouts toward C');
  assert.equal(says(50, { directive: { ...directive, post: 9 } }), undefined);
  assert.equal(says(50), undefined);
});

test('the section order yields to contact, captures, incoming fire and imminent vehicle arrivals', () => {
  const directive = { section: 1, post: 2 };
  assert.equal(says(0, { directive }), 'Taking post C');
  assert.equal(says(50, { directive, posts: but(1, { holder: 'theirs', changed: 59 }) }), 'Enemy took post B');
  const order = { section: 3, task: 'support', x: 72, z: 0, toX: 110, toZ: 42, post: 3, count: 3 } as const;
  assert.match(says(50, { directive, maneuvers: [order] }) ?? '', /Section 4 in contact/);
  const armour = { ...state().armour, pool: { post: 3, wait: 8 } };
  assert.equal(says(50, { armour, directive }), 'Post D   Enemy Panther in 8 s');
  const shell = { slot: 5, army: 'theirs', observer: 2, age: 1.4, x: 44, y: 12, z: 0, yaw: 0, seed: 1 } as const;
  assert.match(postLine({ ...at(50, state({ armour, directive })), works: [shell] })!.label, /Enemy artillery/);
});

test('a fleet relay follows post C through capture, extraction and a full watch without suppressing emergencies', () => {
  const task = {
    job: 'raid',
    faction: 'Crimson',
    region: 'nacre/east-pier',
    front: 2,
    hour: 6,
    ends: 12,
    ours: 1,
    theirs: 0,
  } as const;
  const crew = (diff: Partial<ConquestState<unknown>> = {}) => at(-165, state({ t: 3, ...diff }));
  const claimed = { posts: but(2, { holder: 'ours', hold: 1 }) };
  assert.equal(postLine(crew(), task)?.label, 'Fleet raid · Take C');
  assert.equal(postLine(crew(claimed), task)?.label, 'Fleet raid · Hold C');
  assert.equal(
    postLine(crew({ posts: but(2, { holder: 'theirs', hold: -1 }) }), { ...task, job: 'guard' })?.label,
    'Fleet guard · Retake C',
  );
  assert.equal(postLine(crew({ armies: [army, { ...army, sweep: 0.4 }] }), task)?.label, 'They hold every post');
  assert.equal(postLine(crew(), { ...task, ours: 2 }), undefined);
  assert.equal(postLine(crew(), { ...task, faction: 'Jovian' }), undefined);
  const orders = conquestOrders(crew(), 'E', 1, task);
  assert.match(orders[2], /Fleet raid/);
  assert.deepEqual(
    orders[1],
    conquestOrders(crew(), 'E', 1)[1],
    'the marked post and its wrist row keep their positions',
  );
  const ready = { exit: { ...exit, phase: 'ready' as const }, won: 3 };
  assert.match(conquestOrders(crew({ ...ready, ...claimed }), 'E', -1, task)[3], /Relay held/);
  assert.match(conquestOrders(crew(ready), 'E', -1, task)[3], /Relay lost/);
});
