import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { findsAt } from '../../../../shared/missionPay.ts';
import type { Sides } from '../../../../shared/war/cause.ts';
import { checkSources } from './findsForTests.ts';
import { buildings, solids } from './missionGround.ts';
import { missionFrom } from '../../rules/mission.ts';
import type { Kits } from '../../rules/squad.ts';
import { conquestGround } from './conquestGround.ts';
import {
  flankFor,
  flankPickRadius,
  fromLine,
  landsBy,
  planConquest,
  postRadius,
  type ConquestPlan,
} from './conquestPlan.ts';
import { distance, type XZ } from './land.ts';
import { landing } from './landings.ts';
import { makeGround, survey } from './missionAt.ts';
import { generateRegion } from './regions.ts';
import { edge } from './sortiePlan.ts';
import { length, Ways } from './ways.ts';

const MODULE = new WebAssembly.Module(
  readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
);
const FILE = { version: 3, alias: 'Kestrel', save: 'pad', starter: 'Crimson' };
/** A region of the galaxy map in each of four unlike landforms, each between other sides at another difficulty. */
const PLACES: readonly (readonly [at: string, level: number, sides: Sides])[] = [
  ['juniper/sower-fen', 0, { ours: 'Crimson', theirs: 'Dorset', attacks: true, garrison: null }],
  ['rusk/cinder-cone', 1, { ours: 'Jovian', theirs: 'Saturnian', attacks: false, garrison: 'ours' }],
  ['nacre/breakwater', 3, { ours: 'Dorset', theirs: 'Crimson', attacks: true, garrison: 'theirs' }],
  ['thorn/needle-field', 4, { ours: 'Saturnian', theirs: 'Jovian', attacks: true, garrison: null }],
];
const planned = ([at, level, sides]: (typeof PLACES)[number]) => {
  const { province, seed, shape } = landing(at)!;
  return planConquest(generateRegion(province, seed, shape), seed, level, sides);
};
const made = PLACES.map((place) => ({ at: place[0], place, plan: planned(place) }));

/** What the rules hold of a fight's first tick, for a squad that asked to land at a point. */
function landed(plan: ConquestPlan, asked: XZ | null, kits?: Kits) {
  const ground = conquestGround(plan, 5, asked),
    mission = missionFrom(MODULE);
  mission.make(FILE, { assist: false, story: false, steady: false }, 5);
  mission.deploy(ground.land, ground.orders, kits);
  mission.tick();
  return { ground, run: mission.state()! };
}

test('the rules take the fight of each kind of land, between the sides and over the posts the plan names', () => {
  for (const { at, plan } of made) {
    const { ground, run } = landed(plan, null),
      { ours, theirs, attacks, level, posts, armies } = run.conquest!;
    assert.deepEqual([ours, theirs, attacks], [plan.sides.ours, plan.sides.theirs, plan.sides.attacks], at);
    assert.equal(level, plan.level);
    assert.deepEqual(
      posts.map(({ holder }) => holder),
      plan.posts.map(({ holder }) => holder),
      at,
    );
    for (const [n, post] of posts.entries()) assert.ok(distance(post, plan.posts[n]!) < 0.1, `${at}: post moved`);
    assert.ok(distance(run.p, ground.drop) < 0.1, `${at}: moved`);
    assert.ok(Math.abs(run.p.motion!.height - plan.region.height(run.p.x, run.p.z)) < 0.1, `${at}: off the ground`);
    assert.ok(armies.every(({ strength, full }) => full > 0 && full - strength < 0.1));
  }
});

test('the side that holds the planet has more to spend there', () => {
  const [, ours, theirs] = made.map(({ plan }) => landed(plan, null).run.conquest!.armies.map(({ full }) => full));
  const without = made.map(({ plan }) =>
    landed({ ...plan, sides: { ...plan.sides, garrison: null } }, null).run.conquest!.armies.map(({ full }) => full),
  );
  assert.deepEqual([ours![0]! - without[1]![0]!, ours![1]! - without[1]![1]!], [20, 0]);
  assert.deepEqual([theirs![0]! - without[2]![0]!, theirs![1]! - without[2]![1]!], [0, 20]);
});

test('five posts stand apart on the field, each with a way to the next, and the way out is off by itself', () => {
  for (const { at, plan } of made) {
    const { posts, exit, centre, ground, landings } = plan,
      ways = new Ways(ground);
    assert.equal(posts.length, 5);
    for (const [n, post] of posts.entries()) {
      assert.ok(distance(post, centre) < edge, at);
      assert.ok(distance(post, exit) > 60, `${at}: the way out is at a post`);
      for (const other of posts.slice(n + 1)) assert.ok(distance(post, other) >= 95, `${at}: two posts as one`);
      assert.ok(distance(landings[n]!, post) < postRadius + 17, `${at}: lands far from the post`);
      const next = posts[n + 1] ?? exit,
        way = length(post, ways.between(post, next));
      assert.ok(way > 0 && way < distance(post, next) * 3, `${at}: no way on from post ${n}`);
    }
  }
});

test('an army comes to every post by a way 10 m broad, not in file up a footpath', () => {
  // One footpath was the only way up to a post of each of these.
  for (const at of ['rusk/battery-hill', 'tern/cold-harbor', 'vigil/drum-hill']) {
    const { posts, ground } = planned([at, 2, { ours: 'Jovian', theirs: 'Saturnian', attacks: true, garrison: null }]);
    const broad = ground.room.map((room, id) => {
      for (let n = 0; n < 25; n++)
        if (ground.closed[ground.step(id, (n % 5) - 2, Math.floor(n / 5) - 2)] !== 0) return 0;
      return Number(room === 2);
    });
    const by = ({ x, z }: XZ, mark: number) =>
      broad.findIndex((of, id) => of === mark && distance(ground.place(id), { x, z }) <= postRadius * 1.5);
    ground.flood(by(posts[0]!, 1), 1, 2, broad);
    for (const post of posts) assert.ok(by(post, 2) >= 0, `${at}: ${post.name}`);
  }
});

/** The fight at a contested front on a day (UTC). */
function front(at: string, day: number) {
  const sides: Sides = { ours: 'Jovian', theirs: 'Saturnian', attacks: true, garrison: null };
  const made = survey({ at, kind: 'conquest', level: 2, day, won: 0, cause: { front: 5, sides } });
  assert.ok(made.kind === 'conquest', at);
  return made.plan;
}

test('a contested front has a fight every day, though the first draws on its land lay out none', () => {
  // On each of these days they give no five posts. A front has no other mission, and its next seed waits for a new day.
  for (const [at, day] of [
    ['vigil/march-camp', 20_831],
    ['moth/last-echo', 20_808],
    ['flint/south-pack', 20_818],
  ] as const)
    assert.equal(front(at, day).posts.length, 5, at);
});

test('the chosen five command posts stay put for a region and day', () => {
  // Fitted cover changes the set of safe sites. Pin the order and check the routes on the same survey.
  const { posts, ground, exit } = front('flint/south-pack', 20_825);
  assert.deepEqual(
    posts.map(({ x, z }) => [x, z]),
    [
      [-488, -288],
      [-720, -344],
      [-632, -480],
      [-536, -648],
      [-752, -592],
    ],
  );
  const ways = new Ways(ground);
  for (const [n, post] of posts.entries()) {
    const next = posts[n + 1] ?? exit,
      path = length(post, ways.between(post, next));
    assert.ok(path > 0 && path < distance(post, next) * 3);
  }
});

test('every post has something to fight from, and none of it stands in the way of the vehicles or a landing', () => {
  let lanes = 0;
  for (const { at, plan } of made) {
    const cover = plan.parts.filter(({ id }) => id.startsWith('cover'));
    for (const post of plan.posts)
      assert.ok(cover.filter((part) => distance(part, post) < postRadius + 4).length >= 3, `${at}: a bare post`);
    for (const part of cover) {
      assert.ok(distance(part, plan.exit) > 6, `${at}: on the way out`);
      for (const spot of plan.landings) assert.ok(distance(part, spot) > 2.4, `${at}: where the squad lands`);
      if (plan.lane.length) assert.ok(fromLine(plan.lane, part) > 4.4, `${at}: in the lane`);
    }
    if (!plan.lane.length) continue;
    for (const point of plan.lane) assert.ok(plan.ground.outdoors(plan.ground.near(point)), at + ' roofed lane');
    lanes++;
    assert.ok(plan.posts.filter((post) => fromLine(plan.lane, post) < 30).length >= 3, `${at}: a lane to nowhere`);
  }
  assert.ok(lanes >= 2, 'vehicles have nowhere to go');
});

test('landed outposts fit the mission protocol and leave the road, flags, landings and extraction clear', () => {
  for (const { at, plan } of made) {
    const { outposts, parts, posts, lane, landings, exit } = plan;
    assert.ok(parts.length <= solids && lane.length <= 400, at);
    assert.ok(new Set(parts.flatMap((p) => (p.built ? [p.built.of] : []))).size <= buildings, at);
    assert.ok(
      outposts.some((site) => site.kind === 'bunker'),
      at,
    );
    assert.ok(
      outposts.some((site) => site.kind === 'freight'),
      at,
    );
    assert.ok(
      outposts.some((site) => site.kind === 'relay'),
      at,
    );
    for (const site of outposts) {
      assert.ok(
        site.parts.every((p) => parts.includes(p)),
        at,
      );
      assert.ok(fromLine(lane, site) > 5 + site.radius, at);
      assert.ok(
        landings.every((p) => distance(p, site) > 5 + site.radius),
        at,
      );
      assert.ok(
        posts.every((p) => distance(p, site) > 3.2 + site.radius),
        at,
      );
      assert.ok(distance(site, exit) > 9 + site.radius, at);
    }
  }
});

test('what a mission pays lies about the field, on ground a soldier can walk to and off the vehicles’ lane', () => {
  for (const { at, plan } of made) {
    const { finds, ground, posts, landings, exit, level, lane } = plan,
      run = landed(plan, null).run,
      told = run.conquest!.finds;
    const loose = told.filter((one) => !one.container);
    checkSources(at, ground, plan.parts, plan.containers, told, run.p);
    // The rules leave Shards on one mission in four, at one of the places there are for them: this is such a one.
    const laid = finds.filter((find) => find.kind !== 'shards' || told.some((one) => distance(one, find) < 0.01));
    assert.equal(laid.filter(({ kind }) => kind === 'shards').length, 1, at);
    assert.equal(loose.length, laid.length, at);
    for (const [i, find] of laid.entries()) {
      assert.deepEqual([loose[i]!.kind, loose[i]!.count, loose[i]!.taken], [find.kind, find.count, null], at);
      assert.ok(distance(loose[i]!, find) < 0.01, `${at}: moved`);
    }
    for (const [i, find] of finds.entries()) {
      assert.equal(ground.room[ground.near(find)], 2, `${at}: nobody can stand there`);
      for (const other of finds.slice(i + 1)) assert.ok(distance(other, find) > 5, `${at}: two as one`);
      for (const other of [...posts, ...landings, exit]) assert.ok(distance(other, find) > 5, `${at}: in the way`);
      if (lane.length) assert.ok(fromLine(lane, find) > 3.4, `${at}: in the lane`);
    }
    const lie = (kind: 'shards' | 'alloy' | 'weapon') => finds.filter((find) => find.kind === kind),
      [shards, weapons] = [lie('shards'), lie('weapon')];
    assert.deepEqual({ alloy: lie('alloy').length, shards: shards.length, weapon: weapons.length }, findsAt(level), at);
    for (const find of shards) for (const post of posts) assert.ok(distance(find, post) > 40, `${at}: at a post`);
    assert.equal(posts[4]!.holder, 'theirs', at);
    assert.ok(distance(weapons[0]!, posts[4]!) < 26, `${at}: a weapon nobody has to fight for`);
  }
});

test('the squad lands by the post it asked for among those its side holds, or by the furthest forward', () => {
  const { plan } = made[1]!,
    [first, second, third] = plan.posts;
  assert.deepEqual(
    plan.posts.map(({ holder }) => holder),
    ['ours', 'ours', null, null, 'theirs'],
  );
  assert.equal(landsBy(plan, null).post, 1);
  assert.equal(landsBy(plan, first!).post, 0);
  assert.equal(landsBy(plan, second!).post, 1);
  assert.ok(landsBy(plan, third!).post < 2, 'not by one nobody has');
  assert.ok(distance(landed(plan, first!).run.p, plan.landings[0]!) < 0.1);
});

test('the same region, seed and sides make the same fight to the byte', () => {
  const { place, plan } = made[0]!,
    bytes = ({ land, orders }: ReturnType<typeof conquestGround>) => [Buffer.from(land), Buffer.from(orders)];
  assert.deepEqual(bytes(conquestGround(planned(place), 5, null)), bytes(conquestGround(plan, 5, null)));
});

test('a supply route can open a side approach without moving the battlefield or the default landing', () => {
  const offered = new Set<boolean>();
  for (const { at, plan } of made) {
    const { region, seed, level, sides } = plan,
      linked = planConquest(region, seed, level, { ...sides, supply: at }),
      { flank, ground, posts } = linked,
      usual = landsBy(plan, null);
    assert.equal(plan.flank, undefined);
    assert.deepEqual(landsBy(linked, null), usual);
    for (const p of posts) assert.deepEqual(landsBy(linked, p), landsBy(plan, p));
    const before = conquestGround(plan, seed, null),
      after = conquestGround(linked, seed, null);
    assert.deepEqual(after.land, before.land);
    assert.deepEqual(after.orders, before.orders);
    if (!flank) continue;
    offered.add(sides.attacks);
    assert.equal(flank.post, usual.post);
    const post = posts[usual.post]!,
      far = distance(flank, post);
    assert.equal(post.holder, 'ours');
    assert.ok(far > postRadius && far <= 54);
    assert.ok(distance(flank, usual) >= 20);
    assert.ok(posts.every((p) => p === post || distance(flank, p) > far));
    for (const p of posts) if (p.holder !== 'ours') assert.ok(distance(flank, p) >= distance(usual, p) - 10);
    assert.ok(ground.flat(ground.near(flank)) && ground.room[ground.near(flank)] === 2);
    assert.ok(length(flank, new Ways(ground).between(flank, post)) <= far * 2.1);
    assert.ok(distance(flank, linked.exit) > 9 && fromLine(linked.lane, flank) > 8);
    assert.ok(linked.parts.every((p) => distance(flank, p) > 6 + Math.hypot(p.w, p.d) / 2));
    assert.ok(linked.finds.every((p) => distance(flank, p) > 6));
    assert.deepEqual(landsBy(linked, { x: flank.x + flankPickRadius, z: flank.z }), flank);
    assert.notDeepEqual(landsBy(linked, { x: flank.x + flankPickRadius + 0.1, z: flank.z }), flank);
    assert.deepEqual(landsBy({ ...linked, sides }, flank), usual, 'a stale request has no effect after a cut');
    const kit = { foundry: sides.ours, variant: 0, sight: 0 },
      { run } = landed(linked, flank, { me: null, mates: [kit, kit, kit] });
    assert.ok(distance(run.p, flank) < 0.1, at);
    assert.equal(run.squad!.mates.length, 3);
    for (const { p } of run.squad!.mates) {
      assert.ok(distance(p, flank) > 2 && distance(p, flank) < 6, at);
      assert.ok(
        posts.every((place) => distance(p, place) > postRadius),
        at,
      );
    }
  }
  assert.equal(offered.size, 2, 'both attacking and defending forces have a usable side approach');
});

test('a mountainside across both approaches leaves only the regular landing', () => {
  // Exercise the rejection on a known open approach. Daily changes in the selected
  // sites can otherwise leave every example with a usable flank.
  const plan = made[0]!.plan,
    { ground } = plan,
    flank = flankFor(plan);
  assert.ok(flank);
  const usual = landsBy(plan, null),
    post = plan.posts[usual.post]!,
    before = ground.closed.slice();
  try {
    for (let id = 0; id < ground.closed.length; id++) {
      const at = ground.place(id);
      if (distance(at, post) <= 54 && distance(at, usual) >= 18) ground.closed[id] = 1;
    }
    assert.equal(ground.refuses(ground.near(flank), Infinity), 'Mountainside');
    assert.equal(flankFor(plan), undefined);
    assert.deepEqual(landsBy(plan, flank), usual);
  } finally {
    ground.closed.set(before);
  }
});

test('the room and the page agree on the selected flank and discard it on the same day after a cut', () => {
  const at = 'calyx/battle-reef',
    sides = { ours: 'Crimson', theirs: 'Dorset', attacks: false, garrison: null } as const,
    site = { at, kind: 'conquest' as const, level: 4, day: 20_814, won: 0 },
    linked = { ...site, cause: { front: 5, sides: { ...sides, supply: at } } },
    cut = { ...site, cause: { front: 5, sides } };
  // The previous day's nine possible approaches all fail the squad's clearance check.
  const blocked = survey({ ...linked, day: 20_813 });
  assert.ok(blocked.kind === 'conquest' && !blocked.plan.flank);
  const page = survey(linked);
  assert.ok(page.kind === 'conquest' && page.plan.flank);
  const drop = page.plan.flank,
    { land, orders } = conquestGround(page.plan, page.seed, drop);
  // The room makes its own survey. Force a new one by looking at the front with the road cut.
  const refused = makeGround({ ...cut, drop });
  assert.deepEqual(refused, makeGround({ ...cut, drop: null }));
  assert.notDeepEqual(refused?.orders, orders);
  assert.deepEqual(makeGround({ ...linked, drop }), { land, orders });
});

test('post C is open to both fleet roles on every difficulty and scores refresh without moving the ground', () => {
  const region = 'nacre/east-pier',
    front = 7;
  for (const attacks of [false, true])
    for (const level of [0, 1, 2, 3, 4]) {
      const task = {
        region,
        front,
        job: attacks ? ('raid' as const) : ('guard' as const),
        faction: 'Crimson',
        hour: 8,
        ends: 14,
        ours: 0,
        theirs: 1,
      } as const;
      const named = (ours: number) => ({
        at: region,
        kind: 'conquest' as const,
        day: 20813,
        won: 0,
        level,
        cause: {
          front,
          sides: { ours: 'Crimson', theirs: 'Jovian', attacks, garrison: null, fleet: { ...task, ours } },
        } as const,
      });
      const first = survey(named(0)),
        next = survey(named(1));
      assert.ok(first.kind === 'conquest' && next.kind === 'conquest');
      assert.equal(first.plan.posts[2]?.holder, null);
      assert.equal(first.plan.sides.fleet?.ours, 0);
      assert.equal(next.plan.sides.fleet?.ours, 1);
      assert.equal(next.plan.ground, first.plan.ground);
      assert.equal(next.plan.posts, first.plan.posts);
    }
});
