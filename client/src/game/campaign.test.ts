import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MISSION_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import type { MissionInput } from '../rules/input.ts';
import { missionFrom, type MissionState } from '../rules/mission.ts';
import { campaignTick, leaveChart, leftMission, startsAs } from './campaign.ts';
import { fileOf, runAt, shellAt } from './shellForTests.ts';

/** A campaign that keeps what its run and its room are told, and how often its state is written out. */
function campaign() {
  const [ticks, told] = [[] as MissionInput[], [] as MissionInput[]];
  const read = { state: 0, events: 0 };
  const mission = {
    tick: (input: MissionInput) => ticks.push(input) > 0,
    fingerprint: () => 7n,
    state: () => ((read.state += 1), runAt('orbit') as unknown as MissionState),
    events: () => ((read.events += 1), []),
  };
  const link = { ticked: (input: MissionInput) => void told.push(input) };
  const tick = (asked: MissionInput, away: boolean, owed = false) => campaignTick({ mission, link }, asked, away, owed);
  return { ticks, told, read, tick };
}
const options = { assist: true, story: false, steady: false };

test('on a mission the campaign hears only of the settings, and its state is not written out', () => {
  const { ticks, told, read, tick } = campaign();
  assert.equal(tick({ x: 1, fire: true, acts: ['reload', { options }] }, true).run, null);
  assert.deepEqual([ticks, told], [[{ acts: [{ options }] }], [{ acts: [{ options }] }]]);
  assert.deepEqual(read, { state: 0, events: 1 }, 'what it said is still emptied');
  const { run } = tick({ x: 1, acts: ['reload'] }, false);
  assert.deepEqual([run?.step, ticks[1], read.state], ['orbit', { x: 1, acts: ['reload'] }, 1]);
});

test('a campaign its room was lost on goes on from the title, whether or not the mission is over by then', () => {
  for (const away of [true, false]) {
    const { ticks, told, tick } = campaign();
    tick({ x: 1, acts: [{ options }] }, away, true);
    assert.deepEqual(ticks, [{ ...(!away && { x: 1 }), acts: ['begin', { options }] }]);
    tick({}, away);
    assert.deepEqual([ticks[1]?.acts ?? [], told.length], [[], 2], 'once');
  }
});

test('the opening ends at the commander screen, but where the address asked for a mission', () => {
  const opened = { started: false, next: null, inMission: false, switching: false, was: undefined, owed: false };
  const next = (begun: boolean, bound: boolean) => startsAs({ ...opened, begun, bound }).next;
  assert.deepEqual([next(true, false), next(true, true), next(false, false)], ['choose', null, null]);
  const later = startsAs({ ...opened, started: true, next: 'go', begun: true, bound: false });
  assert.deepEqual(later, { next: 'go', stays: false, owed: false }, 'a room joined again goes by the shell');
});

const begun = { started: true, next: 'go', begun: true, bound: false } as const;
const lost = { ...begun, inMission: true, switching: false, owed: false };

test('a room lost on a mission and joined again leaves the mission as it was, but for another commander', () => {
  assert.deepEqual(startsAs({ ...lost, was: 'orbit' }), { next: 'go', stays: true, owed: true });
  assert.deepEqual(startsAs({ ...lost, was: 'title' }), { next: 'go', stays: true, owed: false }, 'it was there yet');
  for (const other of [{ switching: true }, { next: 'choose' }, { next: null }, { inMission: false }] as const)
    assert.deepEqual([startsAs({ ...lost, ...other, was: 'orbit' }).stays], [false], JSON.stringify(other));
});

test('a room joined twice before a tick owes the campaign what the first join did, but for another commander', () => {
  // The first join left the campaign at its title, and no tick has taken it on from there.
  const twice = { ...lost, was: 'title', owed: true } as const;
  assert.deepEqual(startsAs(twice), { next: 'go', stays: true, owed: true });
  const chosen = startsAs({ ...twice, next: 'choose', switching: true });
  assert.deepEqual(chosen, { next: 'choose', stays: false, owed: false }, 'nor is it taken past the commander screen');
  const back = startsAs({ ...twice, next: null, inMission: false });
  assert.deepEqual(back, { next: 'go', stays: false, owed: false }, 'off the mission by then, it goes on by itself');
});

test('a player back from a mission is on the deck, or at the commander screen if they left for it', async () => {
  const saved = fileOf({ save: 'orbit', cleared: true, pledge: 'Crimson' });
  for (const [switches, lost, step, route] of [
    [false, false, 'orbit', ''],
    [false, true, 'crossing', ''],
    [true, false, 'title', 'commanders'],
    [true, true, 'title', 'commanders'],
  ] as const) {
    const mission = missionFrom(MISSION_WASM),
      parts = { mission, link: { ticked: () => undefined } },
      { shell } = shellAt('operation');
    mission.make(saved, options, 7);
    // Its room lost and joined again meanwhile leaves the campaign at its title.
    if (!lost) while (mission.state()!.step !== 'orbit') mission.tick({ acts: ['begin'] });
    mission.events();
    if (switches) shell.choose({ kind: 'switchCommander' });
    shell.take();
    let owed = leftMission(shell, mission.state()!, lost);
    for (let ticks = 0; ticks < 3; ticks++) {
      const { run, events } = campaignTick(parts, shell.take(), false, owed);
      owed = false;
      shell.stepped(run!, events);
    }
    await new Promise(setImmediate);
    assert.deepEqual([shell.run?.step, shell.route], [step, route], `switches ${switches}, room lost ${lost}`);
  }
});

test('a mission locked in stays with the commander who set it, through a lost room and to no other commander', async () => {
  const { shell } = shellAt('title');
  const dropped = () => {
    const did: string[] = [];
    leaveChart({ stop: () => void did.push('stop') }, { unlock: () => void did.push('unlock') }, shell.commanders);
    return did.includes('unlock');
  };
  assert.equal(dropped(), false, 'the same commander, whose room was lost');
  shell.begin();
  assert.deepEqual([shell.commanders.next, dropped()], ['choose', true]);
  await new Promise(setImmediate);
  shell.choose({ kind: 'commander', action: 'play', slot: 1 });
  assert.deepEqual([shell.commanders.next, dropped()], ['go', true]);
});
