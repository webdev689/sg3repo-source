import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import type { Start } from '../../../shared/rooms/rally.ts';
import type { ConquestGround } from '../mission/operations/conquestGround.ts';
import { surveyed } from '../mission/operations/missionAt.ts';
import type { MissionGround } from '../mission/operations/missionGround.ts';
import { landing } from '../mission/operations/landings.ts';
import type { BriefingChoice } from '../platform/briefing.ts';
import type { SharedMission } from '../rules/company.ts';
import type { MissionFile } from '../rules/mission.ts';
import { COUNT, Departure } from './departure.ts';
import type { Place, Play } from './deployment.ts';
import type { Forces } from './missionPlan.ts';
import { mate, pictures, planned, planning, rallyOf, Room, site, soldier } from './planForTests.ts';
import { fileOf } from './shellForTests.ts';

pictures(beforeEach, afterEach);
const supplies = { pouch: true, patch: 2 } as const,
  fit = { foundry: 'Dorset', variant: 2, sight: 1 } as const;

/** The pads of a player with a mission planned, and what goes down from them. */
function pads(room: Room | null = null, leads = true) {
  const plan = planning(room, { leads }),
    shared: Partial<SharedMission> = { director: () => null },
    gone: [Place, MissionGround, MissionFile][] = [],
    down: { to: { at: string }; made: Play; ground: MissionGround }[] = [],
    troops: Forces[] = [],
    /** Whether the land was made already as each scan began, and whose troops had been asked for. */
    scans: { made: boolean; troops: readonly Forces[] }[] = [],
    before = surveyed(),
    departure = new Departure({
      ...{ page: plan.page, plan: plan.briefing, pads: () => ({ ...plan.pads, room }) },
      armies: (forces) => Promise.resolve(troops.push(forces)),
      down: (to, begin) => {
        scans.push({ made: surveyed() !== before, troops: [...troops] });
        begin(
          {
            begin: (place, file, ground) => void gone.push([place, ground!, file as MissionFile]) as never,
            play: (made, ground) => void down.push({ to, made: made(null!, shared as SharedMission), ground }) as never,
          },
          fileOf({ alias: 'Rook' }),
        );
      },
    });
  const step = (seconds = 0, stands = true, ...asked: BriefingChoice[]) =>
    departure.frame(
      seconds,
      stands,
      asked.map((each) => ({ kind: 'briefing', asked: each })),
    );
  /** Locks in the mission the player leads, for the soldiers `squad`. */
  const lock = async (squad: readonly string[] = []) => {
    plan.briefing.open(plan.shell, site);
    plan.ask();
    await plan.map();
    plan.ask({ action: 'drop', x: 60, z: -90 });
    assert.equal(plan.ask({ action: 'lock', squad }), false);
  };
  return { ...plan, shared, gone, down, scans, departure, step, lock };
}

test('nobody is ready at a pad before a mission is locked in', () => {
  const { departure, said } = pads();
  departure.begin();
  assert.deepEqual([departure.active, said.length], [false, 0]);
});

test('one alone counts down on the pad and goes to the ground they locked in, with who and what they set', async () => {
  const { gone, said, news, briefing, departure, step, lock } = pads();
  await lock(['a']);
  const { drop } = briefing.locked!;
  departure.begin();
  assert.deepEqual(said.at(-1), { gather: ['a'] }, 'the page, which keeps the crew, is asked for them');
  assert.equal(departure.waits, `Transmat in ${COUNT}`);
  const record = { name: 'Bram Li' } as never;
  step(0, true, { action: 'go', squad: [{ record, gun: fit }], supplies });
  step(1);
  step(COUNT - 1.1);
  assert.deepEqual([gone.length, departure.active], [0, true]);
  const counts = said.flatMap((each) => (each && 'count' in each ? [each.count] : []));
  assert.deepEqual(counts, [3, 2, 1], 'the page sounds each second');
  assert.equal(news.at(-1), 'Transmat in 1 second.');
  step(0.2);
  const [place, ground, file] = gone[0]!,
    { shape } = landing(site.at)!;
  assert.deepEqual([place.kind, place.level, place.shape, place.at], ['open', 1, shape, site.at]);
  assert.deepEqual([file.alias, file.supplies, departure.active], ['Rook', supplies, false]);
  // The rules' own orders say where: form, seed, arrival and level first, then the landing.
  const view = new DataView(ground.orders.buffer, ground.orders.byteOffset);
  const near = [16, 20].map((byte) => view.getInt32(byte, true) / 1000);
  assert.ok(Math.hypot(near[0]! - drop.x, near[1]! - drop.z) < 0.01);
});

test('one who steps off the pad, or whose soldiers cannot go now, does not go down', async () => {
  const { gone, news, briefing, departure, step, lock } = pads();
  await lock(['a']);
  departure.begin();
  step(1);
  step(1, false);
  assert.deepEqual([departure.active, news.at(-1)], [false, 'Not ready.']);
  assert.ok(briefing.locked, 'what is locked in stays');
  departure.begin();
  step(0, true, { action: 'go', squad: [], supplies });
  step(COUNT);
  assert.deepEqual([gone.length, departure.active, briefing.locked], [0, false, undefined]);
  assert.match(news.at(-1)!, /Nobody in your squad can go now/);
});

const start: Start = {
  ...{ number: 3, planned, seed: 9, manifest: '{}', ground: '', names: ['Pilot 1', 'Pilot 2'] },
  badges: [{ level: 41, title: 'Signal Keeper' }, { level: 3 }],
  tags: ['AURA', ''],
  soldiers: [
    { ...soldier, seat: 0 },
    { ...soldier, seat: 1 },
    { ...soldier, seat: 0 },
  ],
};
const ready = (player: number) => mate(player, { at: 'pads', ready: true });

test('a Company goes down as its room begins the mission, on the ground of it, and one who left may go back', () => {
  const room = new Room(),
    { down, departure, step, shared } = pads(room, false);
  room.rally = rallyOf(2, [mate(1), mate(2)], { locked: true });
  departure.begin();
  assert.deepEqual([room.last.at, room.last.ready], ['pads', true]);
  assert.equal(departure.waits, 'Connecting', 'until the room has heard them');
  room.rally = rallyOf(2, [mate(1), ready(2)], { locked: true });
  step(9);
  assert.equal(down.length, 0, 'the room counts, not the page');
  assert.match(departure.waits, /Pilot 1/);
  room.rally = rallyOf(2, [ready(1), ready(2)], { locked: true, start, seat: 1 });
  step();
  assert.deepEqual([room.bounds, departure.active], [[start], false]);
  const [{ made, ground, to }] = down as [(typeof down)[0]];
  assert.equal(to.at, site.at);
  assert.equal(made.start, start);
  assert.equal(made.director, shared.director);
  assert.ok(ground.land.length > 1000);
  assert.deepEqual(made.company, {
    seat: 1,
    names: start.names,
    badges: start.badges,
    tags: start.tags,
    owners: [0, 1, 0],
    level: 2,
  });
  assert.deepEqual([made.members.length, made.sent.at], [3, site.at]);
  // Back aboard while the others are still down.
  departure.follows(room);
  assert.equal(room.bounds.length, 2);
  assert.equal(down[1]!.made.director, shared.director);
  assert.deepEqual(down[1]!.made.company?.badges, start.badges);
  assert.deepEqual(down[1]!.made.company?.tags, ['AURA', '']);
  assert.deepEqual(down[1]!.made.company?.names, ['Pilot 1', 'Pilot 2']);
});

test('one who never opened the map goes under the scan at once: its ground is made there, its troops asked for before', () => {
  const field = { region: 'held', ours: 'Jovian' } as const,
    sides = { ours: 'Crimson', theirs: 'Jovian', attacks: false, garrison: null } as const;
  for (const [place, kind, cause, forces] of [
    ['juniper/sower-fen', 'open', { front: 10, sides: null, field }, field],
    ['nacre/east-pier', 'conquest', { front: 10, sides }, sides],
  ] as const) {
    const room = new Room(),
      { down, scans, departure } = pads(room, false),
      theirs = { ...start, planned: { ...planned, at: place, kind, cause } };
    room.rally = rallyOf(2, [ready(1), ready(2)], { start: theirs, seat: 1 });
    departure.follows(room);
    assert.deepEqual(scans, [{ made: false, troops: [forces] }], kind);
    assert.ok(down[0]!.ground.land.length > 1000);
  }
});

test('one who is ready is told why the pads close, or that the mission is another one now', () => {
  const cases = [
    [
      rallyOf(2, [mate(1), { ...ready(2), review: true }], { locked: true, planned }),
      /being changed. The pads are closed/,
    ],
    [rallyOf(2, [mate(1), ready(2)]), /being changed. The pads are closed/],
    [rallyOf(2, [mate(1), ready(2)], { locked: true, planned: { ...planned, level: 4 } }), /The mission changed/],
    [rallyOf(2, [mate(1), mate(2, { at: 'pads', ready: true, squad: [] })], { locked: true }), /Nobody in your squad/],
    [rallyOf(2, [ready(1), ready(2)], { locked: true, start }), /went down without you/],
  ] as const;
  for (const [says, why] of cases) {
    const room = new Room(),
      { news, departure, step } = pads(room, false);
    room.rally = rallyOf(2, [mate(1), mate(2)], { locked: true });
    departure.begin();
    step();
    assert.equal(departure.active, true, 'what the room said before it heard them is of before');
    room.rally = says;
    step();
    assert.equal(departure.active, false);
    assert.match(news.at(-1)!, why);
  }
});

test('a fleet score during countdown preserves a ready player and the room supplies the updated launch order', () => {
  const room = new Room();
  const { down, departure, step } = pads(room, false);
  const plan = (ours: number) => ({
    ...planned,
    at: 'nacre/east-pier',
    kind: 'conquest' as const,
    cause: {
      front: 10,
      sides: {
        ours: 'Crimson',
        theirs: 'Jovian',
        attacks: false,
        garrison: null,
        fleet: {
          hour: 10,
          ends: 16,
          job: 'guard',
          faction: 'Crimson',
          region: 'nacre/east-pier',
          front: 10,
          ours,
          theirs: 0,
        },
      },
    } as const,
  });
  room.rally = rallyOf(2, [ready(1), ready(2)], { locked: true, planned: plan(0) });
  departure.begin();
  room.rally = rallyOf(2, [ready(1), ready(2)], { locked: true, planned: plan(1), count: 2 });
  step();
  assert.equal(departure.active, true);
  const newer = { ...start, planned: plan(1) };
  room.rally = rallyOf(2, [ready(1), ready(2)], { locked: true, start: newer, planned: plan(1), seat: 1 });
  step();
  assert.deepEqual(room.bounds, [newer]);
  const ground = down[0]!.ground as ConquestGround;
  assert.deepEqual(ground.conquest.sides.fleet, newer.planned.cause.sides.fleet);
});

test('losing a flank keeps the Company ready on a regular pad, but a replacement front needs review', () => {
  const room = new Room();
  const { down, departure, step, news } = pads(room, false);
  const sides = { ours: 'Crimson', theirs: 'Jovian', attacks: false, garrison: null } as const;
  const region = 'nacre/east-pier';
  const flight = { ...planned, at: region, kind: 'conquest' as const };
  const open = { ...flight, cause: { front: 10, sides: { ...sides, supply: region } } };
  const cut = { ...flight, cause: { front: 10, sides: { ...sides, blockade: 'Jovian' as const } } };
  room.rally = rallyOf(2, [ready(1), ready(2)], { locked: true, planned: open });
  departure.begin();
  room.rally = rallyOf(2, [ready(1), ready(2)], { locked: true, planned: open, count: 0 });
  step();
  assert.equal(departure.waits, 'Confirming front');
  room.rally = rallyOf(2, [ready(1), ready(2)], { locked: true, planned: cut, count: 3 });
  step();
  assert.equal(departure.active, true);
  room.rally = rallyOf(2, [ready(1), ready(2)], { locked: true, planned: cut, count: 2 });
  step();
  assert.equal(news.filter((line) => line.includes('Flank unavailable')).length, 1);
  room.rally = rallyOf(2, [ready(1), ready(2)], {
    locked: true,
    planned: cut,
    seat: 1,
    start: { ...start, planned: cut },
  });
  step();
  const ground = down[0]!.ground as ConquestGround;
  assert.equal(ground.conquest.sides.supply, undefined);
  assert.equal(ground.conquest.sides.blockade, 'Jovian');

  room.rally = rallyOf(2, [ready(1), ready(2)], { locked: true, planned: open });
  departure.begin();
  room.rally = rallyOf(2, [ready(1), ready(2)], {
    locked: true,
    planned: { ...open, cause: { ...open.cause, front: 11 } },
  });
  step();
  assert.equal(departure.active, false);
  assert.match(news.at(-1)!, /mission changed/);
});
