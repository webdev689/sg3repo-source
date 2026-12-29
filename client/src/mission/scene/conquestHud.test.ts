import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConquestPost, ConquestState } from '../../rules/operation.ts';
import { conquestHint, conquestOrders, conquestPins, postLine } from './conquestHud.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import { duty, fleetImpact, locked, objective, priority } from './battleOrders.ts';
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

test('field mounts distinguish a capture and show the Panther passenger seats', () => {
  const hint = (does: 'man' | 'leave', capture: boolean, aboard: number) =>
    conquestHint(
      at(
        -50,
        state({
          combined: { assets: [], board: { id: 7, model: 'panther', capture, seats: 2, aboard } },
          use: { does, held: 0.2, seconds: 0.4 },
        }),
      ),
      'E',
    )?.[0];
  assert.equal(hint('man', true, 0), 'E   Hold · Capture Panther · 2/2 seats free');
  assert.equal(hint('man', false, 0), 'E   Hold · Drive and fire Panther · 2/2 seats free');
  assert.equal(hint('leave', false, 1), 'E   Hold · Get out of Panther · 1/2 seats free');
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
  assert.equal(conquestHint(here, 'E')?.[0], 'E   Hold · Mine Alloy ore');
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
  const gated = crew({ theater, t: 17 });
  assert.equal(postLine(gated, task)?.label, 'Fleet raid · C locked');
  const ordersAtGate = conquestOrders(gated, 'E', -1, task);
  assert.equal(ordersAtGate[2], 'Secure B · Hold 8s');
  assert.equal(ordersAtGate[3], 'Fleet raid · C locked');
  assert.doesNotMatch(
    says(-165, { theater, t: 22, armour: { ...state().armour, pool: { post: 2, wait: 8 } } })!,
    /Take the motor pool/,
  );
  const ready = { exit: { ...exit, phase: 'ready' as const }, won: 3 };
  assert.match(conquestOrders(crew({ ...ready, ...claimed }), 'E', -1, task)[3], /Relay held/);
  assert.match(conquestOrders(crew(ready), 'E', -1, task)[3], /Relay lost/);
});

const theater: NonNullable<ConquestState['theater']> = {
  variant: 1,
  phase: 1,
  sector: 1,
  event: 0,
  serial: 0,
  held: 0,
  x: 0,
  z: 0,
  target: 2,
  started: 52,
  ends: 77,
  roles: [3, 1, 2, 0, 7],
  scars: 0,
  blocked: 0,
  damaged: 0,
  beachhead: false,
  groups: [],
};

test('the wrist and the compass lead a breakthrough section to the open sector', () => {
  const run = at(15, state({ theater }));
  const tasks = conquestOrders(run, 'E');
  assert.equal(tasks[0], 'Engagement · 1/5');
  assert.equal(tasks[2], 'Secure B · Hold 8s');
  assert.match(JSON.stringify(tasks[1][0]), /B · Battery/);
  assert.match(JSON.stringify(conquestPins(run)[0]), /B/);
  assert.match(says(0, { theater: { ...theater, blocked: 4 } })!, /C blocked/);
});

test('a Fleetfall evacuation warning uses simulation time even during an enemy sweep', () => {
  const danger = { theater: { ...theater, event: 2 }, armies: [army, { ...army, sweep: 0.5 }] } as const;
  assert.match(says(15, danger)!, /Fleetfall C · Clear 30 m · 2s/);
  assert.equal(says(180, danger), 'They hold every post');
  assert.equal(says(15, { ...danger, t: 63 }), 'They hold every post');
});

test('a blackout cannot obscure an extraction prompt', () => {
  const run = at(0, state({ won: 51, theater: { ...theater, event: 5 }, exit: { ...exit, phase: 'ready' } }));
  assert.doesNotMatch(JSON.stringify(conquestOrders(run, 'E')), /Blackout|Power down|Secure B/);
});

test('a radio target cannot unlock a siege gate and an evacuation cannot relock it', () => {
  const siege = { ...theater, variant: 2, target: 4, event: 4 };
  const fight = state({ theater: siege });
  assert.equal(objective(fight), 'Take B and D to unlock E');
  assert.equal(priority(fight, 4), -3);
  assert.equal(conquestOrders(at(165, fight), 'E', 4)[1][0]!.hint, 'Locked');
  const posts = fight.posts.map((p, i) => (i === 1 || i === 3 ? post(p.x, 'ours') : p));
  const open = state({ theater: { ...siege, event: 2 }, posts });
  assert.equal(priority(open, 4), -3);
  assert.equal(objective(open), 'Secure E · Hold 10s');
  assert.equal(locked(state({ theater: siege, posts: but(4, { holder: 'ours', hold: 1 }) }), 4), false);
});

test('only the occupying army benefits from its own fortifications and defenders start with a siege fort', () => {
  const shield = (scars: number, variant = 1, damaged = 0) =>
    duty(state({ theater: { ...theater, scars, variant, damaged } }), 4);
  assert.equal(shield(16), 'Shield');
  assert.equal(shield(512), 'Shield fortified');
  assert.equal(shield(0, 2), 'Shield fortified');
  assert.equal(shield(512, 2, 16), 'Shield offline');
});

test('blocked sectors distinguish a Lattice incursion from the next locked post', () => {
  const field = { ...theater, blocked: 6 };
  assert.match(says(-100, { theater: field })!, /Clear the Lattice/);
  assert.match(says(0, { theater: field })!, /Secure B/);
  assert.equal(conquestOrders(at(0, state({ theater: field })), 'E', 1)[1][0]!.hint, 'Clear the Lattice');
});

test('an imminent hit outranks a sweep or a later evacuation, while distant artillery yields', () => {
  const shell = { slot: 5, army: 'theirs', observer: 2, age: 3, x: 0, y: 0, z: 0, yaw: 0, seed: 1 } as const;
  const armies = [army, { ...army, sweep: 0.4 }] as const;
  const run = at(0, state({ theater: { ...theater, event: 2 }, armies }));
  assert.match(postLine({ ...run, works: [shell] })!.label, /Enemy artillery/);
  assert.match(postLine({ ...run, works: [{ ...shell, age: 0.1 }] })!.label, /Fleetfall/);
  const sweep = at(0, state({ armies }));
  assert.match(postLine({ ...sweep, works: [shell] })!.label, /Enemy artillery/);
  assert.equal(postLine({ ...sweep, works: [{ ...shell, x: 40 }] })!.label, 'They hold every post');
});

test('Fleetfall warns the end of a hull even when the driver is clear and expires on the impact tick', () => {
  const fight = state({ theater: { ...theater, event: 2 } });
  const pilot = { x: 31, z: 0 };
  const hull = { ...pilot, frame: 'panther', yaw: Math.PI / 2 } as VehicleState;
  assert.equal(fleetImpact(fight, pilot)?.danger, false);
  assert.equal(fleetImpact(fight, { ...pilot, hull })?.danger, true);
  assert.equal(fleetImpact({ ...fight, t: 62 }, pilot), undefined);
  assert.equal(fleetImpact({ ...fight, won: 60 }, pilot), undefined);
  assert.equal(fleetImpact({ ...fight, t: 51 }, pilot), undefined);
});

test('field reports identify fitted weapons and never offer the gun on an army supply rack', () => {
  const fall = { frame: 'mastiff', arms: 'salvo', side: 'theirs', x: 0, z: -45, yaw: 1.2, at: 58 } as const;
  const here = at(
    -50,
    state({
      armour: { ...state().armour, falls: [fall] },
      combined: { assets: [], board: { id: 4, model: 'panther', seats: 3, aboard: 1, capture: false } },
      use: { does: 'man', held: 0.1, seconds: 0.4 },
    }),
  );
  assert.equal(postLine(here)?.label, 'Enemy Mastiff Grenadier lands');
  const vehicles = [{ id: 4, frame: 'panther', arms: 'rack' }] as VehicleState[];
  assert.equal(conquestHint({ ...here, vehicles }, 'E')?.[0], 'E   Hold · Drive Panther Supply · 2/3 seats free');
});

const advance = { ...theater, required: 2, rally: 2, duration: 8, counter: false, secured: false, present: false };

test('the wrist and compass rally at an allied flag when the army controls the whole objective', () => {
  const posts = state().posts.map((p, i) => (i < 3 ? post(p.x, 'ours') : p));
  const route = { ...advance, variant: 4, required: 7, rally: 4, duration: 15, secured: true };
  const run = at(-100, state({ theater: route, posts }));
  const [, stops, action, hint] = conquestOrders(run, 'E');
  assert.equal(action, 'Move squad to C · 15s');
  assert.equal(postLine(run)?.label, action);
  assert.equal(hint, 'Keep one squad member at C.');
  assert.equal(stops[0]!.hint, 'Rally here');
  assert.equal(conquestPins(run)[0]!.letter, 'C');
  assert.equal(conquestPins(run, 4)[0]!.letter, 'E', 'explicit tracking wins');
  assert.equal(says(0, { theater: { ...route, present: true, held: 8.4 }, posts }), 'Hold A, B, C · 7s');
  assert.equal(says(0, { theater: { ...route, present: true, held: 8.4, duration: 19 }, posts }), 'Hold A, B, C · 11s');
});

test('a counterattack changes both the line to defend and where the squad must stand', () => {
  const field = { ...advance, variant: 4, counter: true, required: 15, rally: 10, duration: 20 };
  const posts = state().posts.map((p, i) => (i < 4 ? post(p.x, 'ours') : p));
  const threatened = posts.map((p, i) => (i === 3 ? post(p.x, 'ours', { near: [2, 0.5] }) : p));
  const run = at(-75, state({ theater: field, posts: threatened }));
  assert.equal(conquestPins(run)[0]!.letter, 'D');
  const [, stops, action, hint] = conquestOrders(run, 'E');
  assert.equal(stops[0]!.hint, 'Clear enemies');
  assert.equal(action, 'Counterattack · Secure A, B, C, D');
  assert.equal(hint, 'Keep one squad member at B or D.');
  assert.equal(says(100, run.conquest), 'Clear post D');
  const safe = { ...field, secured: true };
  assert.equal(says(0, { theater: safe, posts }), 'Move squad to B or D · 20s');
  const hold = { ...safe, present: true, held: 12.25 };
  assert.equal(says(-100, { theater: hold, posts }), 'Counterattack · Defend A, B, C, D · 8s');
  assert.equal(says(-100, { theater: hold, posts, armies: [army, { ...army, sweep: 0.5 }] }), 'They hold every post');
  assert.match(says(0, { theater: { ...hold, event: 2 }, posts })!, /Fleetfall/);
  assert.doesNotMatch(
    JSON.stringify(
      conquestOrders(
        at(
          0,
          state({
            theater: hold,
            posts,
            won: 60,
            exit: { ...exit, phase: 'ready' },
          }),
        ),
        'A',
      ),
    ),
    /Counterattack|Keep one squad member/,
  );
});

test('a locked post cannot report capture progress or a Lattice breach on the unlock tick', () => {
  const here = at(0, state({ theater: advance }));
  assert.equal(trendOf(here, here.conquest.posts[2]!), 'even');
  assert.equal(postLine(here)?.label, 'C blocked · Secure B');
  const next = at(0, state({ theater: { ...advance, sector: 2, required: 4, rally: 4 } }));
  assert.equal(trendOf(next, next.conquest.posts[2]!), 'ours');
  assert.match(postLine(next)!.label, /^Taking C/);
});

test('a breached siege and a completed breakthrough open E even after a relay falls', () => {
  const siege = { ...advance, variant: 2, required: 10, rally: 10, duration: 10, secured: true };
  const posts = state().posts.map((p, i) => (i === 1 || i === 3 ? post(p.x, 'ours') : p));
  assert.equal(locked(state({ theater: siege, posts }), 4), true, 'squad still needs to hold a relay');
  assert.equal(locked(state({ theater: { ...advance, sector: 3 } }), 4), true);
  const counter = { ...advance, counter: true, sector: 3, required: 12, rally: 12, duration: 20 };
  assert.equal(locked(state({ theater: counter }), 4), false);
  const breached = state({ theater: { ...counter, variant: 2, required: 24, rally: 16 } });
  assert.equal(locked(breached, 4), false);
  assert.equal(objective(breached), 'Counterattack · Secure D, E');
  assert.equal(conquestOrders(at(50, breached), 'E')[3], 'Keep one squad member at E.');
});

test('the invasion warning and route point to the same beachhead on either side of the battle', () => {
  const invasion = { ...advance, variant: 3, required: 14, rally: 14, duration: 12 };
  for (const attacks of [false, true]) {
    const battle = state({ attacks, theater: invasion });
    const mark = attacks ? 'B' : 'C';
    assert.equal(objective(battle), `Take ${mark} · Wave lost in 30s`);
    assert.equal(conquestPins(at(-180, battle))[0]!.letter, mark);
    assert.equal(objective({ ...battle, t: 90 }), 'Secure B, C, D');
    assert.equal(objective({ ...battle, theater: { ...invasion, beachhead: true } }), 'Secure B, C, D');
    assert.equal(priority({ ...battle, theater: { ...invasion, event: 2, target: 2 } }, 2), -3);
  }
});

test('the wrist identifies a ticket win, sweep or order and freezes battle time before extraction', () => {
  const result = (armies: ConquestState<unknown>['armies'], phase: 'ready' | 'arriving' = 'ready') =>
    conquestOrders(
      at(
        0,
        state({ armies, exit: { ...exit, phase, clock: 35 }, won: 651.3, t: 710, theater: { ...theater, variant: 4 } }),
      ),
      'E',
    )[3];
  assert.equal(result([army, { ...army, strength: 0 }]), 'Enemy out of reinforcements · 10m 51s');
  assert.equal(result([{ ...army, sweep: 1 }, army]), 'All posts secured · 10m 51s');
  assert.equal(result([army, army]), 'Encirclement complete · 10m 51s');
  assert.equal(result([army, army], 'arriving'), 'Arrives in 35 S');
});
