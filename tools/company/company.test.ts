// The pages of a Company, and of one alone, at the pads and on their mission, online.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OPTIONS } from '../../client/src/game/deploymentForTests.ts';
import { CompanyNews } from '../../client/src/game/companyCall.ts';
import { together as shared } from '../../client/src/game/sharedPlay.ts';
import { fileOf, shellAt } from '../../client/src/game/shellForTests.ts';
import { makeGround } from '../../client/src/mission/operations/missionAt.ts';
import type { FieldG } from '../../client/src/mission/render/g.ts';
import { apart, bound, flight, land, none, pads, together } from './pagesForTests.ts';

const { Deployment } = await import('../../client/src/game/deployment.ts');

test('one aboard hears as their leader plans a mission and locks it in, each once, and comes to the pads for it', async () => {
  const { ada, ben, pass, musters } = await pads(),
    news = new CompanyNews(),
    said: string[] = [];
  for (const { link } of [ada, ben]) link.leave();
  const both = async (seconds: number) => {
    for (let tick = 0; tick < seconds * 10; tick++) {
      ben.link.watches('vessel', none);
      await pass(0.1);
      const words = news.hears(ben.link.rally, 'vessel');
      if (words) said.push(words);
    }
  };
  ada.link.musters('console', { ...none, flight, ready: false });
  await both(1);
  assert.deepEqual(said.splice(0), [
    'Harrow is planning a mission at Sower Fen, Juniper. Mark a landing at the galaxy map.',
  ]);
  ada.link.watches('vessel', { ...none, flight, locked: true });
  await both(1);
  musters(ada, false);
  await both(1);
  const first = 'Harrow chose Sower Fen, Juniper, on Normal. Go to a transmat pad to join.';
  assert.deepEqual(said, [first]);
  musters(ada, true);
  await both(2);
  assert.match(said[1]!, /^Your Company is ready and transmats in \d+ seconds\. Go to a transmat pad to join\.$/);
  assert.equal(said.length, 2);
  ben.link.musters('pads', { ...none, ready: true, squad: ['s1-1'], mark: { x: 4, z: 5 } });
  await pass(3.5);
  assert.deepEqual(ada.link.rally!.start?.names, ['Harrow', 'Quill']);
  assert.deepEqual(ada.link.rally!.commanders.find(({ leads }) => !leads)!.mark, { x: 4, z: 5 });
});

test('two pages play one mission, and each sees the other where they stand', async () => {
  const { ada, ben, pass } = await together();
  const from = ben.rules.state()!.p.z;
  ben.input = { z: 1 };
  await pass(2);
  assert.ok(Math.abs(ben.rules.state()!.p.z - from) > 2, 'Ben has walked');
  ben.input = {};
  await pass(1);
  assert.ok(apart(ada, ben) < 0.05, String(apart(ada, ben)));
  assert.deepEqual([ada.link.state, ada.link.line, ada.net.joins], ['joined', null, 1]);
});

test('a page whose network drops plays on once it is back, in the mission as it stands by then', async () => {
  const { ada, ben, pass } = await together();
  ben.net.cut = true;
  ben.net.drop();
  await pass(6);
  assert.deepEqual([ben.link.state, ben.link.line], ['rejoining', 'rejoining']);
  const waited = ben.rules.state()!.t;
  ben.net.cut = false;
  await pass(12);
  assert.equal(ben.link.state, 'joined');
  const [hers, theirs] = [ada.rules.state()!.t, ben.rules.state()!.t];
  assert.ok(theirs > waited + 5 && Math.abs(hers - theirs) < 0.3, `${hers} and ${theirs}`);
  ben.input = { x: 1 };
  await pass(1);
  ben.input = {};
  await pass(1);
  assert.ok(apart(ada, ben) < 0.05, String(apart(ada, ben)));
});

test('a room with nothing to say is heard all the same, at the pads and before a mission begins', async () => {
  const { ada, ben, pass, musters } = await pads();
  await pass(12);
  for (const each of [ada, ben]) musters(each, true);
  await pass(3.3);
  ada.link.bound(ada.link.rally!.start!);
  ada.link.lands(ada.rules, land);
  await pass(8);
  assert.deepEqual([ada.net.joins, ben.net.joins], [1, 1]);
});

test('a page with another ground is given the room’s and plays on that', async () => {
  const other = makeGround({ ...flight, at: 'juniper/white-birch', day: 20_000, won: 0, cause: null })!;
  const { ada, ben, pass } = await together(other);
  await pass(1);
  assert.equal(ben.net.joins, 1);
  assert.ok(ben.rules.state()!.t > 1 && apart(ada, ben) < 0.05);
});

test('the mission is over for a page whose room has gone on to another, or lost it', async () => {
  const { ada, ben, pass, musters } = await together();
  ben.net.cut = true;
  ben.net.drop();
  musters(ada, false);
  await pass(62);
  ben.net.cut = false;
  await pass(16);
  assert.deepEqual([ben.link.state, ben.link.rally!.start], ['over', null]);
  musters(ben, false);
  await pass(0.2);
  assert.equal(ben.link.state, 'joined');
  assert.equal(ada.link.rally!.commanders.length, 2);
});

test('a menu takes the player’s hands off their soldier and stops nothing, for them or for the others', async () => {
  const { ada, ben, pass, musters } = await pads();
  for (const each of [ada, ben]) musters(each, true);
  await pass(3.3);
  const start = ben.link.rally!.start!;
  for (const { link } of [ada, ben]) link.bound(link.rally!.start!);
  await pass(0.5);
  const balance = { credits: 5000, alloy: 3, plate: [], medkit: [0, 0, 0, 0, 0] },
    intro = { seed: 7, vessel: 'Lark', livery: 12, rack: 0, commander: true };
  const file = fileOf({ alias: 'Quill', pledge: 'Jovian', intro, haul: { bank: balance, field: balance } });
  const play = shared(ben.link, ben.rules, start, 1, file);
  assert.deepEqual(play.company, {
    seat: 1,
    names: ['Harrow', 'Quill'],
    tags: undefined, // Neither commander has a registered Union.
    badges: [
      { level: 1, account: 'ada' },
      { level: 1, account: 'ben' },
    ],
    owners: [0, 1],
    level: 1,
  });
  ada.link.lands(ada.rules, land);
  assert.equal(play.land(land, { assist: false, story: false, steady: false }), 4242);
  ben.play = play;
  await pass(1);
  const { profile } = play.state();
  assert.deepEqual(
    [profile.alias, profile.pledge, profile.intro, profile.haul?.bank],
    ['Quill', 'Jovian', intro, balance],
  );
  assert.deepEqual(
    profile.haul?.field.medkit,
    [3, 0, 0, 0, 0],
    'the Medpatches they were issued, and not those in the file',
  );
  assert.equal(profile.armory?.foundry, 'Jovian');
  const stands = () => play.state().p.z;
  play.tick({ acts: ['pause'] });
  const [from, since] = [stands(), play.state().t];
  ben.input = { z: 1 };
  await pass(1);
  assert.equal(play.state().paused, true);
  assert.ok(Math.abs(stands() - from) < 0.2 && play.state().t > since + 0.8, `${stands()} from ${from}`);
  play.tick({ acts: ['pause'] });
  await pass(1);
  assert.equal(play.state().paused, false);
  assert.ok(Math.abs(stands() - from) > 1);
});

test('a menu opened while waiting on the land for the rest stays open as the mission begins', async () => {
  const { ada, ben, pass } = await bound(),
    play = shared(ben.link, ben.rules, ben.link.rally!.start!, 1, null),
    mission = new Deployment({} as FieldG, play, land),
    { shell, score } = shellAt('orbit'),
    menu = () => [shell.route, shell.paused, score.some(({ kind }) => kind === 'cue')];
  const { run, events } = mission.land(OPTIONS);
  shell.made(run, events);
  ben.play = {
    tick() {
      const step = mission.tick(shell.take())!;
      shell.stepped(step.run, step.events);
    },
  };
  await pass(1);
  shell.togglePause();
  await pass(1);
  assert.deepEqual(menu(), ['paused', true, false]);
  ada.link.lands(ada.rules, land);
  await pass(1);
  assert.deepEqual(menu(), ['paused', true, true], 'the mission has begun, under the menu');
  shell.togglePause();
  await pass(1);
  assert.deepEqual(menu().slice(0, 2), ['', false]);
});

test('one alone on a mission stops it with a menu, goes on from there, and is paid once they leave', async () => {
  const { ada, pass, musters, paid } = await pads(true),
    { link } = ada;
  musters(ada, true);
  await pass(3.3);
  const start = link.rally!.start!;
  link.bound(start);
  const play = (ada.play = shared(link, ada.rules, start, 0, null));
  play.land(land, { assist: false, story: false, steady: false });
  await pass(1);
  play.tick({ acts: ['pause'] });
  const stopped = play.state().t;
  await pass(20);
  assert.deepEqual([play.state().t, play.state().paused, link.state], [stopped, true, 'joined']);
  play.tick({ acts: ['pause'] });
  await pass(1);
  assert.ok(play.state().t > stopped + 0.8 && play.state().t < stopped + 1.2, `${play.state().t} from ${stopped}`);
  assert.deepEqual([link.paid, paid], [false, []]);
  delete ada.play;
  link.returns();
  await pass(1.5);
  assert.deepEqual([link.paid, paid], [true, ['ada']]);
});

test('one alone whose page is loaded anew finds their mission as they left it, and goes back to it', async () => {
  const { ada, pass, musters, paid, page } = await pads(true);
  musters(ada, true);
  await pass(3.3);
  ada.link.bound(ada.link.rally!.start!);
  await pass(0.5);
  ada.link.lands(ada.rules, land);
  await pass(2);
  const { t } = ada.rules.state()!;
  ada.link.leave();
  await pass(100);
  const { link, rules } = page('ada');
  link.watches('vessel', none);
  await pass(20);
  assert.deepEqual([link.rally!.seat, link.rally!.start!.number], [0, 1], 'called back from the deck');
  link.musters('pads', { ...none, ready: false, squad: ['s1-1'] });
  await pass(10);
  link.bound(link.rally!.start!);
  await pass(0.5);
  link.lands(rules, land);
  await pass(1);
  const since = rules.state()!.t - t;
  assert.ok(since > 0.5 && since < 1.5, `${since} seconds on`);
  assert.deepEqual([link.state, paid], ['joined', []]);
});
