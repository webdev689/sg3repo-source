// A tagged Company flies a complete Expedition. Nothing controls the clock inside the mission,
// the ending, or the outcome. The test only moves the two pages' controls and advances the host.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resultOf } from '../../client/src/game/missionResult.ts';
import { together } from '../../client/src/game/sharedPlay.ts';
import { assignment, directions, routePoint } from '../../client/src/mission/operations/expeditionPath.ts';
import type { ExpeditionPlan } from '../../client/src/mission/operations/expeditionPlan.ts';
import { groundFor, survey } from '../../client/src/mission/operations/missionAt.ts';
import type { MissionCommand, MissionInput } from '../../client/src/rules/input.ts';
import type { MissionState } from '../../client/src/rules/mission.ts';
import type { Paid } from '../../server/rooms/missionPay.ts';
import { pads, type Page } from './pagesForTests.ts';

// Follow each station via the game's compass. The second player covers the advance at longer range.
function controls(plan: ExpeditionPlan, range: number) {
  const path = directions(plan);
  let slow = 0,
    previous: MissionState['p'] | undefined;
  return ({ p, expedition, dead, host, armory }: MissionState): MissionInput => {
    if (!expedition || dead) return {};
    assert.ok(armory);
    const distance = (point: { x: number; z: number }) => Math.hypot(p.x - point.x, p.z - point.z);
    const { at } = assignment(plan, expedition, p, (a, b) => path(a, b, expedition));
    const [x, z] = routePoint(plan, p, path(p, at, expedition), 1.15) ?? [at.x, at.z];
    const facing = Math.atan2(x - p.x, p.z - z),
      moving = distance(at) >= 1.65;
    const enemy = host
      .filter((mob) => mob.hp > 0 && mob.t >= 0 && distance(mob) < 14)
      .sort((a, b) => distance(a) - distance(b))[0];
    const acts: MissionCommand[] = [];
    slow = previous && distance(previous) < 0.09 && moving ? slow + 1 : 0;
    previous = p;
    let yaw = facing,
      pitch = 0,
      fire = false;
    if (enemy && distance(enemy) < range) {
      yaw = Math.atan2(enemy.x - p.x, p.z - enemy.z);
      pitch = Math.atan2((enemy.lift ?? 0) + (enemy.kind === 'skitter' ? 0.48 : 1.25) - p.y, distance(enemy));
      fire = true;
      if (distance(enemy) < 1.55) acts.push('quick');
    }
    if (!armory.rounds || (!enemy && armory.rounds < armory.mag * 0.7)) acts.push('reload');
    if (slow > 8 && slow % 6 === 0) acts.push('jump');
    return {
      look: [yaw, pitch],
      x: moving ? Math.sin(facing - yaw) : 0,
      z: moving ? Math.cos(facing - yaw) : 0,
      sprint: moving && !fire,
      interact: distance(at) < 2,
      fire,
      aim: fire,
      acts,
    };
  };
}

test('two tagged commanders complete Buried Signal, extract and receive one witnessed receipt', async () => {
  const flight = { at: 'briar/tangled-bank', kind: 'expedition', level: 0, drop: null } as const;
  const payments: Paid[] = [];
  const { ada, ben, musters, pass } = await pads(false, flight, {
    day: 20_819,
    tags: { ada: 'AURA', ben: 'AURA' },
    pay: (_seat, award) => Promise.resolve(payments.push(award) > 0),
  });
  const pages = [ada, ben];
  for (const page of pages) musters(page, true);
  await pass(3.3);
  for (const { link } of pages) link.bound(link.rally!.start!);
  await pass(0.5);
  function land(page: Page) {
    const { link, rules } = page;
    const { seat, start } = link.rally!;
    assert.ok(start);
    assert.ok(seat !== null);
    assert.deepEqual(start.tags, ['AURA', 'AURA']);
    const terrain = survey(start.planned);
    assert.equal(terrain.kind, 'expedition');
    const play = together(link, rules, start, seat, null);
    play.land(groundFor(terrain, start.planned.drop), { steady: false, story: false, assist: false });
    const steer = controls(terrain.ground.shift, seat === 0 ? 8 : 12);
    page.play = play;
    return { play, steer, link, page };
  }
  const crew = pages.map(land);
  await pass(1);
  const phases = new Set<string>();
  for (let step = 0; step < 3000 && !payments.length; step++) {
    for (const { play, steer, page } of crew) {
      const state = play.state();
      phases.add(state.expedition!.exit.phase);
      page.input = steer(state);
      play.events();
    }
    await pass(0.1);
  }
  await pass(0.5);
  assert.deepEqual([...phases], ['locked', 'ready', 'arriving', 'closing']);
  assert.equal(payments.length, 2);
  for (const { play, link } of crew) {
    const result = resultOf({ ...play.state(), company: play.company!, members: play.members, sent: play.sent });
    assert.ok(result && 'expedition' in result && result.primary);
    assert.equal(result.how, 'out');
    assert.deepEqual(
      result.team.map((soldier) => soldier.status),
      ['standing', 'standing'],
    );
    assert.equal(
      result.team.find((soldier) => !soldier.you)?.of,
      play.company!.seat === 0 ? 'Quill [AURA]' : 'Harrow [AURA]',
    );
    assert.equal(link.paid, true);
  }
  for (const award of payments) {
    assert.equal(award.sortie.id, ada.link.rally!.start!.receipt);
    assert.ok('witnesses' in award && Array.isArray(award.witnesses));
    assert.deepEqual(
      award.witnesses.map((w: { account: string }) => w.account),
      ['ada', 'ben'],
    );
    assert.ok('front' in award && award.front === flight.at);
  }
});
