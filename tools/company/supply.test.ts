// One hosted Company and four pages running the room and mission binaries. The pages send only a point.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { landsBy } from '../../client/src/mission/operations/conquestPlan.ts';
import { distance } from '../../client/src/mission/operations/land.ts';
import { groundFor, survey } from '../../client/src/mission/operations/missionAt.ts';
import { FILES, pads } from '../../server/rooms/missionForTests.ts';
import { markOf, type Spot } from '../../shared/rooms/rally.ts';
import { conditions } from '../../shared/war/battlefield.ts';
import { causeOf } from '../../shared/war/cause.ts';
import { report } from '../../shared/war/war.ts';
import { HOUR_NOW, warWith } from '../../shared/war/warForTests.ts';

const site = 'nacre/east-pier';
const front = { region: site, attacker: 'Dorset', defender: 'Crimson' } as const;
const flight = { at: site, kind: 'conquest', level: 4, drop: null } as const;

async function muster() {
  const file = (alias: string) => ({
    ...FILES.ada,
    alias,
    starter: front.defender,
    pledge: front.defender,
    haul: { bank: { credits: 6600 } },
  });
  const room = pads({}, { ada: file('Harrow'), ben: file('Quill'), cam: file('Rook'), dev: file('Finch') });
  const { wages, arrives, pass } = room;
  const result = { region: site, opened: HOUR_NOW, level: 0, out: true, pledges: [front.defender] };
  const first = report(warWith(front), { ...result, id: 'first' }).war;
  const built = report(first, { ...result, id: 'second' }).war;
  const source = built.posts?.[site]?.source;
  assert.ok(source);
  wages(built);
  const cut = () => {
    const raid = warWith({ ...front, region: source, bar: 0.96 });
    const { war } = report(
      { ...built, fronts: [...built.fronts, ...raid.fronts] },
      {
        ...result,
        id: 'capture',
        region: source,
        pledges: [front.attacker],
      },
    );
    assert.equal(war.posts?.[site]?.cut, HOUR_NOW);
    wages(war);
    return war;
  };
  const ada = await arrives('ada', { flight }),
    ben = await arrives('ben');
  const pages = [ada, ben, await arrives('cam'), await arrives('dev')] as const;
  pass(0.1);
  const planned = ada.rally!.planned!;
  assert.equal(planned.cause?.sides?.supply, site);
  const terrain = survey(planned);
  assert.ok(terrain.kind === 'conquest' && terrain.plan.flank);
  const { x, z } = terrain.plan.flank,
    drop = { x, z };
  const regular = landsBy(terrain.plan, null);
  const chosen = { ...flight, drop };
  ben.says({ flight: chosen, mark: drop });
  pass(0.1);
  assert.equal(ada.rally!.planned!.drop, null, 'a wing can mark a landing but cannot select it');
  ada.says({ flight: chosen });
  ben.says({ flight });
  pass(0.1);
  for (const page of pages) {
    assert.deepEqual(page.rally!.planned!.drop, drop);
    page.says({ ready: true });
  }
  const launch = (where: Spot) => {
    const start = ada.rally!.start!;
    for (const page of pages) {
      assert.deepEqual(page.rally!.start, start);
      page.lands();
    }
    pass(0.5);
    for (const [seat, page] of pages.entries()) {
      const { squad, p } = page.state();
      assert.equal(squad.me, seat);
      assert.ok(distance(p, where) < (seat ? 6 : 0.1));
      assert.equal(page.sent, undefined);
    }
    return start;
  };
  return { room, pages, cut, terrain, drop, regular, launch };
}

test('a Company keeps the supplied landing through a cut and a fresh client rejoining mid-flight', async () => {
  const { room, pages, cut, terrain, drop, launch } = await muster();
  const { pass, gone, arrives, restarts } = room;
  pass(3.3);
  const start = launch(drop);
  assert.equal(start.planned.cause?.sides?.supply, site);
  assert.deepEqual(start.planned.drop, drop);
  assert.equal(start.ground, markOf(groundFor(terrain, drop)));
  assert.notEqual(start.ground, markOf(groundFor(terrain, null)));
  gone(pages[3]);
  cut();
  pass(6);
  const back = await arrives('dev');
  pass(0.1);
  assert.deepEqual(back.rally!.start, start);
  back.lands();
  // The page checks the room's fingerprints as it consumes missed turns and subsequent updates.
  pass(5.2);
  const now = pages[0].state().t;
  assert.ok(now > 11);
  for (const [seat, page] of [pages[0], pages[1], pages[2], back].entries()) {
    const seen = page.state();
    assert.equal(seen.squad.me, seat);
    assert.ok(Math.abs(now - seen.t) < 0.25);
    assert.equal(page.sent, undefined);
    assert.equal(page.closed, null);
  }
  assert.equal(restarts.count, 0);
});

test('losing the depot during countdown sends all four to the regular landing even with a stale choice', async () => {
  const { room, pages, cut, terrain, drop, regular, launch } = await muster();
  room.pass(1.5);
  const stale = pages[0].rally!.planned!;
  assert.equal(stale.cause?.sides?.supply, site);
  const cause = causeOf(cut(), site, flight.kind, [front.defender]);
  assert.ok(typeof cause !== 'string' && cause.sides);
  assert.equal(conditions(cause.sides.scars).supply, 1);
  // A page may repeat its old coordinates and cause. Only the room's current cause may authorize the flank.
  pages[0].says({ flight: stale });
  room.pass(0.3);
  for (const page of pages) {
    const plan = page.rally!.planned!;
    assert.deepEqual(plan.cause, cause);
    assert.equal(plan.cause?.sides?.supply, undefined);
    assert.equal(plan.cause?.sides?.ours, front.defender);
  }
  room.pass(3.3);
  const start = launch(regular);
  assert.equal(start.planned.cause?.sides?.supply, undefined);
  // The regular landing stays put, but the orders must include the loss of supplies.
  const current = survey({ ...stale, cause });
  assert.equal(start.ground, markOf(groundFor(current, null)));
  assert.notEqual(start.ground, markOf(groundFor(terrain, null)));
  assert.notEqual(start.ground, markOf(groundFor(terrain, drop)));
});
