import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewOf } from '../../shared/crew/crewForTests.ts';
import type { CompanyPage } from '../../shared/rooms/companyForTests.ts';
import { markOf } from '../../shared/rooms/rally.ts';
import { warWith } from '../../shared/war/warForTests.ts';
import { perksOf } from '../../shared/war/perks.ts';
import { FILES, HOLD, WAR, bound, idsOf, pads, started, together } from './missionForTests.ts';

/** A commander's file whose vessel brings these. */
const bringing = (file: object, ...brought: string[]) => ({
  ...file,
  intro: { ordnance: Object.fromEntries(brought.map((id) => [id, 1])), brought },
});

test('each commander goes down with the four pieces their file brings, and a vessel’s own where it names others', async () => {
  const files = {
    ada: bringing(FILES.ada, 'beam', 'supply', 'barrage', 'boost'),
    ben: bringing(FILES.ben, 'beam', 'beam', 'nuke', 'boost'),
  };
  const { ada, ben, pass } = await together(files);
  pass(0.5);
  const brought = (page: CompanyPage) => page.state().brought.map(({ id }) => id);
  assert.deepEqual(brought(ada), ['beam', 'supply', 'barrage', 'boost']);
  assert.deepEqual(brought(ben), ['gatling', 'supply', 'artillery', 'boost']);
});

test('a strike one commander calls is seen at work by the others, as another’s', async () => {
  const { ada, ben, pass } = await together({ ada: bringing(FILES.ada, 'beam', 'supply', 'artillery', 'boost') });
  pass(4);
  let calls = 0;
  pass(3, (page) => (page === ada && calls++ < 2 ? { acts: calls === 1 ? [{ call: 'beam' }] : ['ordnance'] } : {}));
  const seen = (page: CompanyPage) => page.state().works?.map(({ slot, anothers }) => [slot, !!anothers]);
  assert.deepEqual([seen(ada), seen(ben)], [[[7, false]], [[7, true]]]);
});

test('both Fletcher racks share a turn only for the commander who called the jet', async () => {
  const jet = (file: object) => bringing(file, 'strafe', 'artillery', 'supply', 'boost');
  const file = jet(FILES.ada);
  file.intro.ordnance['strafe'] = 4;
  const { ada, ben, pass } = await together({ ada: file, ben: jet(FILES.ben) });
  pass(4);
  let calls = 0;
  pass(3, (page) => (page === ada && calls++ < 2 ? { acts: calls === 1 ? [{ call: 'strafe' }] : ['ordnance'] } : {}));
  const [gun, bomb] = ada.state().brought;
  const perks = perksOf(WAR, ['Jovian']);
  const extra = Number(perks.includes('storm'));
  const turn = 12 * (perks.includes('frost') ? 0.9 : 1);
  assert.ok(gun && bomb && Math.abs(gun.wait + 3 - turn) < 0.15);
  assert.deepEqual([gun.left, bomb.left, bomb.wait, bomb.ready], [3 + extra, 1 + extra, gun.wait, false]);
  const racks = ben
    .state()
    .brought.slice(0, 2)
    .map(({ left, wait, ready }) => [left, wait, ready]);
  assert.deepEqual(racks, [
    [3 + extra, 0, true],
    [1 + extra, 0, true],
  ]);
});

test('two commanders see the same dive, payload and climbing turn for both Fletcher calls', async () => {
  for (const call of ['artillery', 'strafe'] as const) {
    const { ada, ben, pass } = await together({ ada: bringing(FILES.ada, 'strafe', 'artillery', 'boost', 'supply') });
    pass(4);
    let calls = 0,
      frames = 0,
      drop = false,
      away = false;
    const strike = (page: CompanyPage) => page.state().works?.find((work) => work.jet || work.bomber);
    for (let tick = 0; tick < 106; tick++) {
      pass(0.1, (page) => (page === ada && calls++ < 2 ? { acts: calls === 1 ? [{ call }] : ['ordnance'] } : {}));
      const mine = strike(ada),
        other = strike(ben);
      if (!mine) {
        assert.equal(other, undefined);
        continue;
      }
      assert.ok(other?.anothers && !mine.anothers);
      const jet = mine.bomber ?? mine.jet;
      assert.ok(jet && Number.isFinite(jet.crossingY));
      assert.deepEqual(jet, other.bomber ?? other.jet);
      assert.equal(mine.fired, other.fired);
      if (frames === 0) assert.ok(jet.nose[1] < 0);
      if (mine.bomber?.release || mine.fired === 156) drop = true;
      away = jet.nose[1] > 0 && jet.at[1] - mine.y > 500;
      frames++;
    }
    assert.ok(frames > 50 && drop && away, call);
    assert.equal(strike(ada), undefined);
  }
});

// A field relief crew can reach the site before a commander's ordnance lands.
const called = (page: CompanyPage) => page.state().vehicles?.find(({ side, roam }) => side === null && roam);

test('a squadmate pilots the Mastiff with its caller’s ammunition, in the one seat both see', async () => {
  const file = bringing(FILES.ada, 'mastiff', 'supply', 'artillery', 'boost');
  file.intro.ordnance['mastiff'] = 3;
  const { ada, ben, pass } = await together({ ada: file });
  pass(4);
  let calls = 0;
  pass(6, (page) => (page === ada && calls++ < 2 ? { acts: calls === 1 ? [{ call: 'mastiff' }] : ['ordnance'] } : {}));
  for (const page of [ada, ben]) {
    const car = called(page);
    assert.deepEqual([car?.frame, car?.roam?.arms, car?.roam?.crew], ['mastiff', 'machine', 0]);
  }
  pass(8, (page) => {
    if (page !== ben) return {};
    const { p, ride } = ben.state(),
      car = called(ben);
    if (ride) return {};
    return { look: [Math.atan2(car!.x - p.x, p.z - car!.z), 0], z: 1, interact: true };
  });
  assert.deepEqual(ben.state().ride?.rounds, [360, 360]);
  for (const page of [ada, ben]) assert.equal(called(page)?.roam?.crew, 1);
  pass(0.5, (page) => ({ fire: page === ben }));
  const [left, capacity] = ben.state().ride!.rounds!;
  assert.equal(capacity, 360);
  assert.ok(left !== undefined && left >= 0 && left < capacity);
});

test('a rack holds what its caller’s rank gives, and one who was away as it was used finds the same on it', async () => {
  const file = bringing(FILES.ada, 'pantherSupply', 'supply', 'artillery', 'boost');
  file.intro.ordnance['pantherSupply'] = 3;
  const { ada, ben, pass, gone, arrives } = await together({ ada: file });
  gone(ben);
  const acts: Record<number, object> = { 60: ['frag'], 240: [{ call: 'pantherSupply' }], 241: ['ordnance'] };
  let tick = 0;
  pass(12, () => ({ acts: acts[tick++] ?? [] }));
  const left = (page: CompanyPage) => called(page)?.roam?.supplies;
  assert.deepEqual(left(ada), [12, 12]);
  pass(5, () => {
    const { p, tail } = ada.state(),
      rack = called(ada);
    return { look: [Math.atan2(rack!.x - p.x, p.z - rack!.z), 0], z: 1, acts: tail ? ['use'] : [] };
  });
  const back = await arrives('ben');
  pass(0.1);
  back.lands();
  pass(1);
  for (const page of [ada, back]) assert.deepEqual(left(page), [11, 12]);
});

test('two commanders play one mission, each seeing the other where they went', async () => {
  const { ada, ben, pass } = await together();
  pass(3, (page) => ({ x: page === ada ? 1 : -1 }));
  pass(1);
  const [hers, theirs] = [ada.state(), ben.state()];
  assert.deepEqual([hers.squad.me, theirs.squad.me], [0, 1]);
  const apart = (one: number, other: number) => assert.ok(Math.abs(one - other) < 0.05, `${one} and ${other}`);
  apart(hers.squad.mates.find(({ slot }) => slot === 1)!.p.x, theirs.p.x);
  apart(theirs.squad.mates.find(({ slot }) => slot === 0)!.p.x, hers.p.x);
  // Left and right follow the landing's heading. A rotated town need not face north.
  assert.ok(Math.hypot(hers.p.x - theirs.p.x, hers.p.z - theirs.p.z) > 6, 'they walked apart');
});

test('one who loses the room comes back to the mission where it is, with the run they had or a new one', async () => {
  const { ada, ben, pass, gone, arrives, restarts } = await together();
  pass(2);
  gone(ben);
  pass(20);
  const back = await arrives('ben');
  pass(0.1);
  assert.deepEqual([back.rally!.seat, back.rally!.start!.number], [1, 1]);
  back.takesOver(ben);
  back.follows();
  pass(2, () => ({ x: 1 }));
  gone(back);
  const anew = await arrives('ben');
  pass(0.1);
  anew.lands();
  pass(2, () => ({ x: 1 }));
  pass(1);
  const [hers, theirs] = [ada.state(), anew.state()];
  assert.ok(Math.abs(hers.t - theirs.t) < 0.5, `${hers.t} and ${theirs.t}`);
  assert.ok(Math.abs(hers.squad.mates.find(({ slot }) => slot === 1)!.p.x - theirs.p.x) < 0.05);
  assert.equal(restarts.count, 0);
});

test('a page whose ground came out otherwise is given the room’s', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  pass(3.2);
  ada.says({ down: { mission: 1, ground: '', from: 0 } });
  pass(1);
  assert.equal(ada.sent, undefined, 'one still on its way is given none');
  ada.says({ down: { mission: 1, ground: 'another', from: 0 } });
  pass(0.1);
  assert.equal(ada.sent && markOf(ada.sent), ada.rally!.start!.ground);
  for (let turn = 0; turn < 9; turn++) {
    ada.sent = undefined;
    ada.says({ down: { mission: 1, ground: `another ${turn}`, from: 0 } });
    pass(0.1);
    if (turn > 1) assert.equal(ada.sent, undefined, 'and not over and over');
  }
  ada.lands();
  pass(1);
  assert.ok(ada.state().t > 0);
});

test('a mission goes on for whoever drops out of it and comes back, though nobody else is on the ground', async () => {
  const { ada, ben, pass, gone, arrives } = await together();
  pass(1);
  for (const page of [ada, ben]) gone(page);
  pass(3);
  const [hers, theirs] = [await arrives('ada', bound(1)), await arrives('ben', bound(1))];
  pass(1);
  assert.deepEqual([started(hers), started(theirs)], [1, 1], 'both at once');
  theirs.says({ down: null });
  pass(1);
  gone(hers);
  pass(3);
  const back = await arrives('ada', bound(1));
  pass(1);
  assert.equal(started(back), 1, 'and the last one there');
  back.says({ down: null });
  pass(1);
  assert.equal(started(back), null);
});

test('a mission waits a minute for one who is back aboard with their page loaded anew', async () => {
  const { arrives, pass, gone, paid } = pads();
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  pass(3.2);
  ada.lands();
  pass(2);
  gone(ada);
  pass(20);
  const back = await arrives('ada', { at: 'vessel' });
  pass(50);
  assert.deepEqual([back.rally!.seat, started(back), paid.length], [0, 1, 0], 'theirs to rejoin from the vessel');
  back.says(bound(1));
  pass(30);
  back.says({ down: null });
  pass(1);
  assert.deepEqual([started(back), paid.length], [null, 1], 'left by choice, it is over');
});

test('a commander alone has all four pads, and may stop their mission for as long as they like', async () => {
  const hers = crewOf(4, 'Harrow');
  const { arrives, pass, paid } = pads({ ada: hers });
  const ada = await arrives('ada', { flight: HOLD, ready: true, squad: idsOf(hers) });
  pass(3.2);
  assert.deepEqual(
    ada.rally!.start!.soldiers.map(({ seat }) => seat),
    [0, 0, 0, 0],
  );
  ada.lands();
  pass(2);
  const stands = ada.state().t;
  // Its menu is open: it takes no tick, and says only that it is there.
  const { flown } = ada;
  ada.flown = undefined;
  pass(30);
  ada.flown = flown;
  pass(0.5);
  const since = ada.state().t - stands;
  assert.ok(since > 0.3 && since < 1, `${since} seconds on`);
  assert.equal(paid.length, 0);
});

test('a commander alone is not left behind by the time a slow room lets go', async () => {
  const { arrives, pass, clock } = pads();
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  pass(3.2);
  ada.lands();
  pass(2);
  const play = (ticks: number) => {
    for (let tick = 0; tick < ticks; tick++) ada.tick();
    clock.advance((ticks * 1000) / 60);
  };
  /** How many ticks the page has played that the room has not told of. */
  const ahead = () => Math.round(ada.state().t * 60) - ada.flown!.company_wants() + 1;
  const before = ahead();
  for (let stall = 0; stall < 3; stall++) {
    play(20);
    for (let tick = 0; tick < 60; tick++) play(1);
  }
  assert.ok(ahead() <= before + 2, `${before} ticks ahead, then ${ahead()}`);
});

test('the room freezes the field at launch for both commanders, even as the campaign moves on', async () => {
  for (const kind of ['hold', 'open'] as const) {
    const { arrives, pass, wages } = pads();
    const invasion = (bar: number) => warWith({ region: HOLD.at, attacker: 'Lattice', defender: 'Saturnian', bar });
    wages(invasion(0.15));
    const ada = await arrives('ada', { flight: { ...HOLD, kind }, ready: true });
    const ben = await arrives('ben', { ready: true });
    pass(0.2);
    assert.deepEqual(ada.rally?.planned?.cause?.field, { ours: 'Saturnian', region: 'held' });
    wages(invasion(0.9));
    pass(3.3);
    const force = { ours: 'Saturnian', region: 'lost' };
    for (const page of [ada, ben]) {
      assert.deepEqual(page.rally?.start?.planned.cause?.field, force);
      page.lands();
    }
    wages(invasion(0.1));
    pass(1);
    for (const page of [ada, ben]) {
      const line = page.state().front;
      assert.ok(line);
      const posts = line.sites.filter((site) => site.kind === 'post' || site.kind === 'rescue');
      assert.equal(line.friends.length > 0, posts.length > 0, 'unmanned posts are not recorded as casualties');
      assert.equal(line.lost, 0);
      assert.deepEqual({ ours: line.ours, region: line.region }, force);
    }
    assert.deepEqual(ada.state().front, ben.state().front);
  }
});

test('a guest moves their own recruit to a mark and both pages agree after the guest returns', async () => {
  const hers = crewOf(2, 'Harrow'),
    his = crewOf(2, 'Quill');
  const { arrives, pass, gone } = pads({ ada: hers, ben: his });
  const ada = await arrives('ada', { flight: HOLD, ready: true, squad: idsOf(hers) });
  const ben = await arrives('ben', { ready: true, squad: idsOf(his) });
  pass(3.3);
  ada.lands();
  ben.lands();
  pass(1);
  const post = (page: CompanyPage) => {
    const { mates } = page.state().squad;
    const left = mates.find((mate) => mate.slot === 2);
    const right = mates.find((mate) => mate.slot === 3);
    assert.ok(left && 'order' in left && left.order === 'follow');
    assert.ok(right && 'order' in right && right.order === 'hold' && 'holdAt' in right);
    assert.ok(Array.isArray(right.holdAt) && right.holdAt.length === 3);
    assert.ok(right.holdAt.every(Number.isFinite));
    return right.holdAt.map(Number);
  };
  pass(0.1, (page) => (page === ben ? { look: [0, -0.45] } : {}));
  pass(1 / 60, (page) => (page === ben ? { acts: ['moveHold'] } : {}));
  pass(1);
  const before = post(ada);
  assert.deepEqual(post(ben), before);
  gone(ben);
  pass(1);
  const back = await arrives('ben');
  pass(0.1);
  back.lands();
  pass(2);
  assert.deepEqual(post(back), before);
  assert.deepEqual(post(ada), before);
});
