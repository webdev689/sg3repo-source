// A page that was away from its Company's mission, or came out otherwise than the room, and is brought back to it.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import '../../client/src/game/deploymentForTests.ts';
import type { Step } from '../../client/src/game/deployment.ts';
import { together as shared } from '../../client/src/game/sharedPlay.ts';
import { makeGround } from '../../client/src/mission/operations/missionAt.ts';
import type { MissionGround } from '../../client/src/mission/operations/missionGround.ts';
import type { FieldG } from '../../client/src/mission/render/g.ts';
import { companyFrom } from '../../client/src/rules/company.ts';
import { openCompanyDoor } from '../../shared/rooms/companyDoor.ts';
import { MISSION_WASM, ROOM_WASM } from '../../shared/rooms/roomWasmForTests.ts';
import { bound, flight, land, type Page, together } from './pagesForTests.ts';

const { Deployment } = await import('../../client/src/game/deployment.ts');

/** Ben on the mission as the game plays it, and each step it showed him. */
function shownTo(ben: Page) {
  const steps: Step[] = [],
    start = ben.link.rally!.start!,
    play = shared(ben.link, ben.rules, start, 1, null),
    mission = new Deployment({} as FieldG, play, land as MissionGround);
  ben.play = { ...play, tick: (input) => void steps.push(mission.tick(input)!) };
  return steps;
}

/** How many times they told him that the mission began. */
const begun = (steps: readonly Step[]) =>
  steps.flatMap(({ events }) => events).filter(({ kind }) => kind === 'scene').length;

/** Cuts Ben off for `seconds`, and lets him come back. */
async function away({ ben, pass }: Awaited<ReturnType<typeof together>>, seconds: number) {
  ben.net.cut = true;
  ben.net.drop();
  await pass(seconds);
  ben.net.cut = false;
}

test('a page whose first tick on the land comes late is told once that the mission began', async () => {
  for (const seconds of [0.2, 0.7, 5]) {
    const { ada, ben, pass } = await bound();
    for (const { link, rules } of [ada, ben]) link.lands(rules, land);
    ben.play = { tick: () => undefined };
    await pass(seconds);
    const steps = shownTo(ben);
    await pass(3);
    assert.equal(begun(steps), 1, `${seconds} seconds late`);
  }
});

test('a page that comes back says it is behind until it has caught up, and is told only the last of it', async () => {
  for (const seconds of [2, 12]) {
    const both = await together(),
      { ada, ben, pass } = both,
      steps = shownTo(ben);
    const most = () => Math.max(...steps.splice(0).map(({ events }) => events.length));
    ada.input = { fire: true, z: 1 };
    await pass(3);
    assert.ok(steps.every(({ behind }) => !behind));
    const usual = most();
    await away(both, seconds);
    steps.length = 0;
    await pass(9);
    const late = steps.map(({ behind }) => !!behind),
      caught = late.lastIndexOf(true) + 1;
    assert.equal(late.includes(true), seconds > 2, 'up to four seconds are taken in one tick');
    assert.ok(late.slice(late.indexOf(true), caught).every(Boolean) && caught < late.length - 60);
    const told = most();
    assert.ok(told < usual * 10, `${seconds} seconds away: ${told} at once, and ${usual} before`);
    await pass(1);
    assert.ok(most() > 0, 'and hears the fight again');
  }
});

test('a page away as the squad falls is told so once, however much of the mission it missed', async () => {
  const { manifest, seed } = (await together()).ben.link.rally!.start!,
    ground = makeGround({ ...flight, level: 4, day: 20_000, won: 0, cause: null })!,
    room = openCompanyDoor(ROOM_WASM, ground, manifest, seed)!,
    news: Uint8Array[] = [];
  // Two who only stand there, and the four seconds the room goes on for once they have fallen.
  while (room.ended() === null) news.push((room.tick(), room.news()));
  const fell = news.length;
  while (news.length < fell + 240) news.push((room.tick(), room.news()));
  for (const [before, after] of [
    [20, 30],
    [200, 100],
    [600, 200],
  ] as const) {
    const rules = companyFrom(MISSION_WASM),
      told: string[] = [];
    rules.join(ground, manifest, seed, 1);
    const hears = (stretches: readonly Uint8Array[]) => {
      for (const stretch of stretches) assert.ok(rules.hear(stretch));
      while (rules.behind()) told.push(...(rules.tick({}), rules.events()).map(({ kind }) => kind));
    };
    for (let from = 0; from < fell - before; from += 20) hears(news.slice(from, Math.min(from + 20, fell - before)));
    assert.ok(!told.includes('defeat'));
    hears(news.slice(fell - before, fell + after));
    assert.equal(told.filter((kind) => kind === 'defeat').length, 1, `${before + after} ticks missed`);
    assert.equal(rules.state()!.dead, true);
  }
});

test('a page whose run parts from the room’s begins it again twice, and is then let go', async () => {
  const { ada, ben, pass } = await together(),
    steps = shownTo(ben),
    said = mock.method(console, 'error', () => undefined),
    hear = ben.rules.hear.bind(ben.rules);
  let parts = false;
  ben.rules.hear = (stretch) => {
    const follows = hear(stretch) && !parts;
    parts = false;
    return follows;
  };
  const after = async (seconds: number) => {
    parts = true;
    await pass(seconds);
    return [ben.link.state, ben.net.joins];
  };
  try {
    for (const [seconds, joins] of [
      [3, 2],
      [6, 3],
    ] as const) {
      assert.deepEqual(await after(seconds), ['joined', joins]);
      assert.ok(Math.abs(ada.rules.state()!.t - ben.rules.state()!.t) < 0.3);
    }
    assert.equal((await after(1))[0], 'over');
    assert.equal(said.mock.callCount(), 2);
    assert.equal(begun(steps), 1, 'a run begun again closes no menu of the player’s');
  } finally {
    said.mock.restore();
  }
});
