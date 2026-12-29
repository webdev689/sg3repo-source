import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import type { Planned } from '../../../shared/rooms/rally.ts';
import type { Forces } from './missionPlan.ts';
import type { Sides } from '../../../shared/war/cause.ts';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';
import { makeGround, missionSeed } from '../mission/operations/missionAt.ts';
import type { Reported } from '../net/warLink.ts';
import { mate, pictures, planned, planning, rallyOf, Room, site } from './planForTests.ts';
import { padOf } from './shellForTests.ts';

const seen = pictures(beforeEach, afterEach);

test('planning opens at once, its map follows, and locking in keeps the ground, the landing and who goes', async () => {
  const { said, chart, shell, briefing, ask, map } = planning(),
    locked = () => briefing.locked;
  briefing.open(shell, site);
  const [first] = said;
  assert.ok(first && 'open' in first);
  assert.deepEqual([first.open.kind, first.open.level, first.open.locked], ['open', 1, false]);
  assert.equal(ask({ action: 'lock', squad: [] }), true, 'nothing is locked in before there is ground');
  assert.equal(locked(), undefined);
  const { map: shown, drop } = await map();
  assert.equal(shown.jobs.length, 3);
  assert.ok(shown.camps.length > 6, 'every camp and post is on it');
  // A nest keeps its own camp size. Only defended equipment and radio positions use a post marker.
  const stations = shown.jobs.flatMap((job, id) =>
    job.task === 'carry'
      ? [job, job.to]
      : job.task === 'nest' || ((shown.operation === 1 || shown.operation === 5) && id < 2)
        ? []
        : [job],
  );
  const position = ({ x, z }: { x: number; z: number }) => [x, z];
  assert.deepEqual(
    shown.camps.filter(({ size }) => size === 'job').map(position),
    shown.camps.filter((camp) => stations.some(({ x, z }) => camp.x === x && camp.z === z)).map(position),
  );
  assert.ok(shown.camps.some(({ size }) => size === 'job'));
  assert.ok(Math.hypot(drop.x - shown.middle.x, drop.z - shown.middle.z) < shown.reach);

  const asked = { x: shown.middle.x + 60, z: shown.middle.z - 90 };
  ask({ action: 'aim', x: 0, z: 0 }, { action: 'aim', ...asked });
  const aim = said.at(-1)!;
  assert.ok('aim' in aim && aim.aim.asked.x === asked.x, 'only the last point looked at is answered');
  ask({ action: 'drop', ...asked });
  const set = said.at(-1)!;
  assert.ok('drop' in set && !('map' in set));
  assert.equal(ask({ action: 'lock', squad: ['a', 'b'] }), false, 'the screen closes');
  assert.deepEqual([said.at(-1), briefing.active, chart.landing], [null, false, site]);
  assert.deepEqual(chart.shuts, ['Locked in: High Kite, Kestrel. Go to a transmat pad.']);
  assert.deepEqual(locked()!.flight, { at: site.at, kind: 'open', level: 1, drop: asked });
  assert.deepEqual([locked()!.drop.x, locked()!.squad], [set.drop.x, ['a', 'b']]);
});

test('a mission locked in is gone on from, and any change to it shuts the pads until it is locked in again', async () => {
  const { said, chart, shell, briefing, ask, map } = planning(),
    lock = async () => {
      briefing.open(shell, site);
      ask();
      await map();
      ask({ action: 'lock', squad: ['a'] });
      assert.ok(briefing.locked);
    };
  await lock();
  briefing.open(shell, site);
  const again = said.at(-1)!;
  assert.ok('open' in again);
  assert.deepEqual([again.open.locked, again.open.squad], [true, ['a']]);
  ask({ action: 'stand', squad: ['a'] });
  ask({ action: 'leave' });
  assert.ok(briefing.locked, 'one only looked at stays locked in');
  for (const change of [
    { action: 'mission', mission: 'open', level: 3 },
    { action: 'drop', x: 0, z: 0 },
    { action: 'stand', squad: ['a', 'b'] },
  ] as const) {
    await lock();
    briefing.open(shell, site);
    ask();
    await map();
    ask(change);
    assert.deepEqual([briefing.locked, chart.landing], [undefined, undefined], change.action);
    briefing.leave();
  }
  // The chart lets go of a landing site that is lost, and so does the plan.
  await lock();
  chart.landing = undefined;
  assert.equal(briefing.locked, undefined);
});

test('another mission takes the place of the one being pictured, and what was picked is there the next time', async () => {
  const { said, shell, briefing, ask, map } = planning();
  briefing.open(shell, site);
  ask();
  ask({ action: 'mission', mission: 'open', level: 3 }, { action: 'mission', mission: 'hold', level: 4 });
  const { map: shown, drop } = await map();
  assert.equal(seen.closed, 1, 'the picture nobody saw is let go');
  assert.equal(said.filter((each) => each && 'map' in each).length, 1);
  assert.deepEqual([shown.kind, shown.level, shown.arrival, shown.gates.length], ['hold', 4, 120, 8]);
  assert.equal(drop.fixed, true);
  const before = said.length;
  ask({ action: 'drop', x: 0, z: 0 }, { action: 'aim', x: 0, z: 0 });
  assert.equal(said.length, before, 'the landing in a walled place is not picked');
  ask({ action: 'lock', squad: [] });
  const { kind, level } = briefing.locked!.flight;
  assert.deepEqual([kind, level], ['hold', 4]);
  briefing.open(shell, site);
  const again = said.at(-1)!;
  assert.ok('open' in again && again.open.kind === 'hold' && again.open.level === 4);
});

test('the button that leaves the plan does nothing on the chart', () => {
  const { said, page, shell, briefing, ask } = planning();
  briefing.open(shell, site);
  page.pad = padOf([1]);
  assert.equal(ask({ action: 'leave' }), false);
  assert.equal(shell.bindings[1], true);
  briefing.leave();
  assert.equal(said.filter((each) => each === null).length, 1);
});

test('a site has another mission each day and once one is won, and the same one until then', () => {
  const place = { seed: 77 };
  assert.equal(missionSeed(place, 20_000, 0), missionSeed(place, 20_000, 0));
  const seeds = [0, 1, 2].flatMap((day) => [0, 1, 2].map((won) => missionSeed(place, 20_000 + day, won)));
  assert.equal(new Set(seeds).size, 9);
  for (const seed of seeds) assert.ok(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 31);
});

test('whoever leads a Company chooses its mission, and locks it in once the room has it', async () => {
  const room = new Room(),
    { said, chart, shell, briefing, ask, map } = planning(room);
  briefing.open(shell, site);
  assert.ok(said[0] && 'open' in said[0] && said[0].open.shared && said[0].open.leads);
  assert.deepEqual(room.last.flight, { at: site.at, kind: 'open', level: 1, drop: null });
  assert.deepEqual([room.last.at, room.last.squad], ['console', []], 'nobody goes until the page says');
  ask();
  assert.deepEqual(said.slice(1), [{ company: null }], 'nothing is shown before the room is heard');
  room.rally = rallyOf(1, [mate(1)], { planned: null });
  ask({ action: 'mission', mission: 'open', level: 2 });
  assert.equal(room.last.flight.level, 2);
  assert.equal(said.filter((each) => each && 'map' in each).length, 0);
  assert.equal(ask({ action: 'lock', squad: [] }), true);
  assert.equal(room.last.locked, false, 'a mission the room has yet to hear of is not locked in');
  room.rally = rallyOf(1, [mate(1)]);
  ask();
  const { map: shown } = await map(),
    drop = { x: shown.middle.x + 60, z: shown.middle.z };
  assert.equal(shown.level, 2);
  ask({ action: 'drop', ...drop });
  assert.deepEqual(room.last.flight.drop, drop);
  assert.equal(ask({ action: 'lock', squad: ['a'] }), false);
  assert.deepEqual([room.last.locked, room.last.squad, chart.landing], [true, ['a'], site]);
  // From elsewhere the room is told the same.
  const { flight, locked } = briefing.tells(room.rally);
  assert.deepEqual([flight!.drop, locked], [drop, true]);
  // The war has taken the site meanwhile.
  briefing.open(shell, site);
  room.rally = rallyOf(1, [mate(1)], { refused: 'quiet' });
  ask();
  assert.deepEqual([briefing.locked, chart.landing, room.last.locked], [undefined, undefined, false]);
});

test('another site only looked at is not locked in for the rest, and the one that was stays so', async () => {
  const room = new Room(),
    { chart, shell, briefing, ask, map } = planning(room);
  briefing.open(shell, site);
  room.rally = rallyOf(1, [mate(1)], { planned: { ...planned, level: 1 } });
  ask();
  await map();
  ask({ action: 'lock', squad: ['a'] });
  assert.equal(room.last.locked, true);
  const other = { at: 'juniper/sower-fen', world: 'Juniper', site: 'Sower Fen' };
  briefing.open(shell, other);
  assert.deepEqual([room.last.flight?.at, room.last.locked], [other.at, false]);
  // The page says who stands there as it opens, and the room may have no mission for it.
  ask({ action: 'stand', squad: ['a', 'b'] });
  room.rally = rallyOf(1, [mate(1)], { planned: { ...planned, at: other.at }, refused: 'quiet' });
  ask();
  assert.equal(room.last.locked, false);
  ask({ action: 'leave' });
  const { flight, locked, squad } = briefing.tells(room.rally);
  assert.deepEqual([flight?.at, locked, squad, chart.landing], [site.at, true, ['a'], site]);
});

test('the rest of a Company see the mission as it is chosen, and set who they take on it', async () => {
  const room = new Room(),
    { said, chart, shell, briefing, ask, map } = planning(room, { leads: false });
  briefing.open(shell, site);
  room.rally = rallyOf(2, [mate(1), mate(2)]);
  ask({ action: 'stand', squad: ['a'] });
  const last = (await map()).drop;
  assert.deepEqual([room.last.squad, room.last.flight], [['a'], null]);
  // Another landing on the same ground is shown, and undoes nothing.
  const spot = { x: last.x + 40, z: last.z };
  room.rally = rallyOf(2, [mate(1), mate(2)], { planned: { ...planned, drop: spot } });
  ask({ action: 'drop', x: 0, z: 0 });
  const moved = said.at(-1)!;
  assert.ok('drop' in moved && moved.drop.asked.x === spot.x, 'where they land is not theirs to pick');
  assert.equal(ask({ action: 'lock', squad: ['a', 'b'] }), false);
  assert.deepEqual(chart.shuts, ['Your squad is set.'], 'the pads wait for whoever leads');
  assert.equal(chart.landing, undefined);
  assert.deepEqual(briefing.tells(room.rally).squad, ['a', 'b']);
  // What they set is for that mission alone.
  const other = rallyOf(2, [mate(1), mate(2)], { planned: { ...planned, level: 4 } });
  assert.deepEqual(briefing.tells(other).squad, []);
  briefing.open(shell, site);
  room.rally = { ...other, locked: true };
  ask();
  assert.equal((await map()).map.level, 4);
  ask({ action: 'lock', squad: ['b'] });
  assert.equal(chart.shuts.at(-1), 'Your squad is set. Go to a transmat pad.');
});

test('a commander picks no harder than their level opens, nor goes on with a harder one they come to lead', async () => {
  const alone = planning(null, { credits: 1139 });
  alone.briefing.open(alone.shell, site);
  const [first] = alone.said;
  assert.ok(first && 'open' in first);
  assert.equal(first.open.commanderLevel, 4);
  alone.ask({ action: 'mission', mission: 'open', level: 4 });
  assert.equal((await alone.map()).map.level, 1);

  const room = new Room(),
    { shell, briefing, ask, map } = planning(room, { credits: 1140 });
  briefing.open(shell, site);
  const hard = { ...planned, level: 4 };
  room.rally = rallyOf(2, [mate(1), mate(2)], { planned: hard });
  ask();
  assert.equal((await map()).map.level, 4, 'they go along on any their leader opens');
  room.rally = rallyOf(2, [mate(2, { leads: true }), mate(1, { leads: false })], { planned: hard });
  ask();
  assert.equal(room.last.flight!.level, 2);
});

test('a site is planned with a mission its front has, whatever was picked last', () => {
  const war = warWith({ region: site.at, attacker: 'Jovian', defender: 'Dorset' }) as Reported;
  const { said, shell, briefing } = planning(null, { link: { war, hour: HOUR_NOW } });
  briefing.open(shell, site);
  const [first] = said;
  assert.ok(first && 'open' in first && first.open.kind === 'conquest');
});

test('one who does not choose the landing marks where they would, for as long as the mission is the same', async () => {
  const room = new Room(),
    { said, shell, briefing, ask, map } = planning(room, { leads: false });
  briefing.open(shell, site);
  room.rally = rallyOf(2, [mate(1), mate(2)]);
  ask();
  const { map: shown, drop } = await map();
  const far = shown.middle.x + 4 * shown.reach;
  ask({ action: 'mark', x: far, z: shown.middle.z });
  const { mark, flight } = room.last;
  assert.ok(mark && mark.x < shown.middle.x + shown.reach, 'it stands where a squad can land');
  assert.equal(flight, null, 'they choose nothing');
  const last = said.at(-1)!;
  assert.ok('drop' in last && last.drop.x === drop.x, 'the squad lands where it did');
  ask({ action: 'unmark' });
  assert.equal(room.last.mark, null);
  ask({ action: 'mark', x: 0, z: 0 });
  room.rally = rallyOf(2, [mate(1), mate(2)], { planned: { ...planned, level: 4 } });
  ask();
  assert.equal(room.last.mark, null, 'another mission has other ground');
  room.rally = rallyOf(1, [mate(1), mate(2)]);
  ask();
  ask({ action: 'mark', x: 0, z: 0 });
  assert.equal(room.last.mark, null, 'whoever leads lands them there');
});

test('a guest whose Company ends is not left with the landing its leader set', () => {
  for (const [player, stays] of [
    [2, false],
    [1, true],
  ] as const) {
    const room = new Room();
    const { shell, briefing, ask, pads } = planning(room, { leads: stays });
    briefing.open(shell, site);
    room.rally = rallyOf(player, [mate(1), mate(2)]);
    ask();
    [pads.room, pads.leader, pads.leads] = [null, null, true];
    ask();
    ask();
    assert.equal(briefing.active, stays, `commander ${player}`);
  }
});

test('the briefing opens on a mission its front has, and tells how the front goes as it changes', () => {
  const front = { region: site.at, attacker: 'Lattice', defender: 'Jovian' } as const;
  const link = { war: warWith({ ...front, bar: 0.4 }) as Reported, hour: HOUR_NOW + 1 };
  const { said, shell, briefing, ask } = planning(new Room(), { link });
  briefing.open(shell, site);
  const [first] = said;
  assert.ok(first && 'open' in first && first.open.war?.front);
  const { kinds, bar, left, title, sides } = first.open.war.front;
  assert.deepEqual(
    [kinds, first.open.kind],
    [['hold', 'open', 'expedition'], 'open'],
    'the kind last picked, where it has that',
  );
  assert.deepEqual([bar, left, title], [0.4, '47h 0m', 'The Lattice is taking it']);
  assert.deepEqual(
    sides.map(({ name, own }) => [name, own]),
    [
      ['Lattice', false],
      ['Jovian', true],
    ],
  );
  const wars = () => said.filter((each) => each && 'war' in each).length;
  ask();
  ask();
  assert.equal(wars(), 0, 'nothing is said that has not changed');
  link.war = warWith({ ...front, bar: 0.3 });
  ask();
  link.war = warWith();
  ask();
  assert.equal(wars(), 2);
  const last = said.at(-1)!;
  assert.ok('war' in last && last.war.front === null);
  // Two factions have one kind of mission between them.
  link.war = warWith({ region: site.at, attacker: 'Jovian', defender: 'Dorset' });
  briefing.open(shell, site);
  const again = said.findLast((each) => each && 'open' in each)!;
  assert.ok('open' in again && again.open.kind === 'conquest');
});

test('one who joins a Company as they plan is taken to its mission', () => {
  const room = new Room(),
    { said, shell, briefing, ask, pads } = planning(room);
  pads.leader = null;
  briefing.open(shell, site);
  assert.ok(said[0] && 'open' in said[0] && said[0].open.shared);
  pads.leader = 'Pilot 1';
  assert.equal(ask(), true);
  assert.equal(room.left, 1, 'their own room is left');
  const again = said.at(-1)!;
  assert.ok('open' in again && again.open.shared);
});

test('a fight between factions is shown once its soldiers are there, by the posts a side holds, whichever side it is', async () => {
  const ours: Sides = { ours: 'Jovian', theirs: 'Dorset', attacks: true, garrison: 'theirs' },
    fight = (sides: Sides): Planned => ({
      ...{ ...planned, at: 'calyx/battle-reef', kind: 'conquest' },
      cause: { front: 4, sides },
    }),
    asked: [Forces, () => void][] = [];
  const room = new Room(),
    armies = (sides: Forces) => new Promise<void>((loaded) => void asked.push([sides, loaded])),
    { said, shell, briefing, ask, map } = planning(room, { armies, leads: false }),
    maps = () => said.filter((each) => each && 'map' in each).length;
  briefing.open(shell, site);
  room.rally = rallyOf(2, [mate(1), mate(2)], { planned: fight(ours) });
  ask();
  await new Promise(setImmediate);
  assert.deepEqual(
    [asked.map(([sides]) => sides), maps()],
    [[ours], 0],
    'nobody goes down before the armies are there',
  );
  assert.equal(ask({ action: 'lock', squad: [] }), true, 'a delayed army keeps the pads shut');
  asked[0]![1]();
  const { map: shown, drop } = await map();
  assert.equal(shown.kind, 'conquest');
  assert.deepEqual(shown.sides, { ours: 'Jovian', theirs: 'Dorset' });
  assert.equal(shown.posts.map(({ letter }) => letter).join(''), 'ABCDE');
  const held = shown.posts.filter(({ holder }) => holder === 'ours');
  assert.equal(held.length, 1, 'an attacker starts with one post');
  const from = (post: { x: number; z: number }, to: { x: number; z: number }) =>
    Math.hypot(post.x - to.x, post.z - to.z);
  assert.ok(from(held[0]!, drop) < 80, 'they land by it');
  assert.equal(drop.moved, 0);

  // A point by the enemy's post brings them to their own nearest, and says how far that is.
  const enemy = shown.posts.find(({ holder }) => holder === 'theirs')!,
    spot = { x: enemy.x, z: enemy.z };
  room.rally = rallyOf(2, [mate(1), mate(2)], { planned: { ...fight(ours), drop: spot } });
  ask();
  const moved = said.at(-1)!;
  assert.ok('drop' in moved && moved.drop.moved > 90 && from(held[0]!, moved.drop) < 80);

  // The same place from the other side is another fight.
  const defends: Sides = { ...ours, ours: 'Dorset', theirs: 'Jovian', attacks: false, garrison: 'ours' };
  room.rally = rallyOf(2, [mate(1), mate(2)], { planned: fight(defends) });
  ask();
  assert.deepEqual(asked.at(-1)![0], defends);
  asked.at(-1)![1]();
  const { map: defending } = await map();
  assert.deepEqual(defending.sides, { ours: 'Dorset', theirs: 'Jovian' });
  assert.equal(defending.posts.filter(({ holder }) => holder === 'ours').length, 2, 'a defender starts with two');
});

test('a flank cut clears the proposed landing but keeps a wing commander’s chosen soldiers', async () => {
  const room = new Room();
  const { briefing, shell, ask, map } = planning(room, { leads: false });
  const sides: Sides = { ours: 'Jovian', theirs: 'Dorset', attacks: true, garrison: 'theirs' };
  const ready = (next: Sides, front = 42) =>
    rallyOf(2, [mate(1), mate(2)], {
      planned: { ...planned, kind: 'conquest', cause: { front, sides: next } },
      locked: true,
    });
  room.rally = ready({ ...sides, supply: site.at });
  briefing.open(shell, site);
  ask();
  const { drop } = await map();
  ask({ action: 'mark', x: drop.x, z: drop.z });
  ask({ action: 'lock', squad: ['pilot', 'mate'] });
  assert.ok(briefing.tells(room.rally).mark);
  assert.deepEqual(briefing.tells(ready(sides)), { flight: null, locked: false, squad: ['pilot', 'mate'], mark: null });
  assert.deepEqual(briefing.tells(ready(sides, 43)).squad, []);
});

test('pending or failed army assets cannot lock a plan, and a stale failure cannot cover a replacement map', async () => {
  const room = new Room();
  // Every mission loads an army: a fight's two, and another's garrison.
  const waiting: { load: () => void; fail: (reason: Error) => void }[] = [];
  const armies = () => new Promise<void>((load, fail) => waiting.push({ load, fail }));
  const { briefing, shell, said, ask, map } = planning(room, { armies, leads: false });
  const sides: Sides = { ours: 'Jovian', theirs: 'Dorset', attacks: true, garrison: 'theirs' };
  const fight: Planned = { ...planned, kind: 'conquest', cause: { front: 42, sides } };
  const order = (planned: Planned) => rallyOf(2, [mate(1), mate(2)], { planned });
  briefing.open(shell, site);
  room.rally = order(fight);
  ask();
  assert.equal(ask({ action: 'lock', squad: ['a'] }), true);
  assert.equal(briefing.active, true);
  room.rally = order(planned);
  ask();
  waiting[1]!.load();
  assert.equal((await map()).map.kind, 'open');
  waiting[0]!.fail(new Error('late'));
  await new Promise(setImmediate);
  assert.equal(
    said.some((each) => each && 'failed' in each),
    false,
  );
  assert.equal(seen.closed, 1);
  room.rally = order(fight);
  ask();
  waiting[2]!.fail(new Error('unavailable'));
  await new Promise(setImmediate);
  assert.ok(said.some((each) => each && 'failed' in each));
  assert.equal(seen.closed, 2);
  assert.equal(ask({ action: 'lock', squad: ['a'] }), true);
  assert.equal(briefing.active, true);
});

test('a locked review of the same region releases stale orders before asking for the new front', async () => {
  const room = new Room();
  const { briefing, shell, ask, map } = planning(room);
  const order = (front: number) =>
    rallyOf(1, [mate(1)], { planned: { ...planned, level: 1, cause: { front, sides: null } } });
  briefing.open(shell, site);
  room.rally = order(100);
  ask();
  await map();
  ask({ action: 'lock', squad: ['a'] });
  assert.ok(briefing.locked);
  briefing.open(shell, site);
  room.rally = order(101);
  ask();
  await map();
  assert.equal(room.last.locked, false);
  assert.equal(briefing.locked, undefined);
  ask({ action: 'lock', squad: ['a'] });
  assert.equal(room.last.locked, true);
  assert.equal(briefing.tells(room.rally).locked, true);
});

test('the same landing gets a new survey and army when its local line changes', async () => {
  const room = new Room(),
    asked: Forces[] = [];
  const { shell, briefing, ask, map } = planning(room, {
    leads: false,
    armies: (forces) => Promise.resolve(asked.push(forces)),
  });
  briefing.open(shell, site);
  for (const kind of ['open', 'hold'] as const) {
    for (const field of [
      { ours: 'Jovian', region: 'held' },
      { ours: 'Jovian', region: 'lost' },
      { ours: 'Dorset', region: 'lost' },
    ] as const) {
      room.rally = rallyOf(2, [mate(1), mate(2)], {
        planned: { ...planned, kind, cause: { front: HOUR_NOW, sides: null, field } },
      });
      ask();
      const { map: shown } = await map();
      assert.equal(shown.kind, kind);
      assert.deepEqual(shown.field, field);
      assert.deepEqual(asked.at(-1), field);
      room.rally = { ...room.rally };
      ask();
    }
  }
  assert.equal(asked.length, 6, 'repeated room updates keep the current survey');
});

test('a failed army releases its picture and cannot be locked in until retry succeeds', async () => {
  let fails = true;
  const { shell, briefing, ask, map, said } = planning(null, {
    armies: () => (fails ? Promise.reject(new Error('offline')) : Promise.resolve()),
  });
  briefing.open(shell, site);
  const pick = { action: 'mission', mission: 'hold', level: 1 } as const;
  ask(pick);
  await new Promise(setImmediate);
  const last = said.at(-1)!;
  assert.ok(last && 'failed' in last);
  assert.equal(seen.closed, 1);
  assert.equal(ask({ action: 'lock', squad: [] }), true);
  assert.equal(briefing.locked, undefined);
  fails = false;
  ask(pick);
  await map();
  assert.equal(ask({ action: 'lock', squad: [] }), false);
});

test('one whose map did not load is told what they can do: whoever leads chooses the mission again, a guest views it again', async () => {
  for (const [leads, words] of [
    [true, 'The map did not load. Choose the mission again.'],
    [false, 'The map did not load. Go back and view the mission again.'],
  ] as const) {
    let fails = true;
    const room = new Room(),
      armies = () => (fails ? Promise.reject(new Error('offline')) : Promise.resolve()),
      { shell, briefing, ask, map, said } = planning(room, { leads, armies });
    briefing.open(shell, site);
    room.rally = rallyOf(leads ? 1 : 2, [mate(1), mate(2)], { planned: { ...planned, level: 1 } });
    ask();
    await new Promise(setImmediate);
    assert.deepEqual(said.at(-1), { failed: words });
    fails = false;
    if (leads) ask({ action: 'mission', mission: 'open', level: 1 });
    else {
      ask({ action: 'leave' });
      briefing.open(shell, site);
      ask();
    }
    await map();
  }
});

test('where no ground fits a mission, only whoever leads is told to choose, and Defense only where its front has one', () => {
  const nowhere = { ...site, at: 'kestrel/nowhere' },
    fronts = {
      contest: { attacker: 'Jovian', defender: 'Dorset' },
      siege: { attacker: 'Lattice', defender: 'Jovian' },
      // This site's own front is over.
      elsewhere: { region: 'kestrel/high-kite', attacker: 'Lattice', defender: 'Jovian' },
    } as const;
  for (const [front, mission, next] of [
    [null, 'open', 'Choose Defense, or another landing site.'],
    ['siege', 'open', 'Choose Defense, or another landing site.'],
    ['siege', 'hold', 'Choose another landing site.'],
    ['contest', 'conquest', 'Choose another landing site.'],
    ['elsewhere', 'conquest', 'Choose another landing site.'],
  ] as const) {
    const war = front && (warWith({ region: nowhere.at, ...fronts[front] }) as Reported),
      { said, shell, briefing, ask } = planning(null, { link: { war, hour: HOUR_NOW } });
    briefing.open(shell, nowhere);
    ask({ action: 'mission', mission, level: 1 });
    assert.deepEqual(said.at(-1), { failed: `This site has no room for that mission. ${next}` });
  }

  const room = new Room(),
    { said, shell, briefing, ask } = planning(room, { leads: false });
  briefing.open(shell, site);
  room.rally = rallyOf(2, [mate(1), mate(2)], { planned: { ...planned, kind: 'conquest' } });
  ask();
  const words = 'This site has no room for that mission. Wait for your leader to choose another.';
  assert.deepEqual(said.at(-1), { failed: words });
});

test('an updated regional order reuses the surveyed landing and agrees with the bytes the room flies', async () => {
  const room = new Room();
  const { briefing, shell, ask, map } = planning(room, { leads: false });
  const sides: Sides = { ours: 'Jovian', theirs: 'Dorset', attacks: true, garrison: 'theirs' };
  const ready = (next: Sides) =>
    rallyOf(2, [mate(1), mate(2)], {
      planned: { ...planned, kind: 'conquest', cause: { front: 42, sides: next } },
      locked: true,
    });
  room.rally = ready(sides);
  briefing.open(shell, site);
  ask();
  const before = await map();
  const first = makeGround(room.rally.planned!)!;
  const scars = (1 << 23) | (1 << 19) | (2 << 10) | 4;
  room.rally = ready({ ...sides, scars });
  ask();
  const after = await map();
  assert.deepEqual(after.map.posts, before.map.posts);
  assert.deepEqual(after.drop, before.drop);
  assert.equal(after.map.scars, scars);
  assert.equal(after.map.variant, before.map.variant);
  const next = makeGround(room.rally.planned!)!;
  const orders = new DataView(next.orders.buffer, next.orders.byteOffset, next.orders.byteLength);
  assert.equal(orders.getUint32(orders.byteLength - 8, true), after.map.variant);
  assert.equal(orders.getUint32(orders.byteLength - 4, true), scars);
  assert.deepEqual(first.land, next.land);
  assert.deepEqual(first.orders.slice(0, -4), next.orders.slice(0, -4));
  assert.notDeepEqual(first.orders, next.orders);
  ask({ action: 'lock', squad: ['pilot', 'mate'] });
  assert.deepEqual(briefing.tells(room.rally).squad, ['pilot', 'mate']);
});
