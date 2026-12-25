// The game's own pages (`client/src/net/squadLink.ts`) on the room of a Company's mission (`server/rooms/mission.ts`):
// both are real, joined by nothing but the bytes that cross between them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Dial, Unreached } from '../../client/src/net/channels.ts';
import { CompanyNews } from '../../client/src/game/companyCall.ts';
import type { Play } from '../../client/src/game/deployment.ts';
import { together as shared } from '../../client/src/game/sharedPlay.ts';
import { makeGround } from '../../client/src/mission/operations/missionAt.ts';
import type { MissionGround } from '../../client/src/mission/operations/missionGround.ts';
import { SquadLink } from '../../client/src/net/squadLink.ts';
import { companyFrom, type SharedMission } from '../../client/src/rules/company.ts';
import type { MissionInput } from '../../client/src/rules/input.ts';
import { fileOf } from '../../client/src/game/shellForTests.ts';
import { openMissionDoor } from '../../server/rooms/mission.ts';
import { openCompanyDoor } from '../../shared/rooms/companyDoor.ts';
import { STEP_MS, SavesForTests, hosted, settled } from '../../shared/rooms/hostForTests.ts';
import { helloBytes } from '../../shared/rooms/pageForTests.ts';
import type { Flight, FlownGround } from '../../shared/rooms/rally.ts';
import type { Socket } from '../../shared/rooms/roomHost.ts';
import { warWith } from '../../shared/war/warForTests.ts';
import { MISSION_WASM, ROOM_WASM } from '../../shared/rooms/roomWasmForTests.ts';

/** What one who sets nothing for the mission says. */
const none = { flight: null, locked: false, squad: [], mark: null } as const;
const flight: Flight = { at: 'juniper/sower-fen', kind: 'hold', level: 1, drop: null };
const land = makeGround({ ...flight, day: 20_000, won: 0, cause: null })!;

interface Page {
  readonly link: SquadLink;
  readonly rules: SharedMission;
  /** The network between the page and the room: cut, nothing crosses it. */
  readonly net: { cut: boolean; joins: number; drop(): void };
  input: MissionInput;
  /** What takes the page's input, once it is the game's own play and not the link by itself. */
  play?: Play;
}

/** The Lattice comes for where they go, which anyone may meet. */
const WAR = warWith({ region: flight.at, attacker: 'Lattice', defender: 'Jovian' });

/** Ada, who leads, and Ben at their Company's pads, or Ada at her own. */
async function pads(alone = false) {
  const saves = new SavesForTests(),
    paid: string[] = [];
  for (const [account, alias] of Object.entries({ ada: 'Harrow', ben: 'Quill' }))
    saves.files.set(
      account,
      JSON.stringify({
        ...{ slot: 0, crew: null },
        file: JSON.stringify({ version: 3, alias, save: 'pad', starter: 'Jovian' }),
      }),
    );
  const door = openMissionDoor({
    war: () => WAR,
    count: () => Promise.resolve({ moved: 0, bar: 0 }),
    open: openCompanyDoor.bind(null, ROOM_WASM),
    ...{ ground: () => land, leader: () => 'ada', today: () => 20_000, seed: () => 4242 },
    pay: ({ account }) => Promise.resolve(paid.push(account) > 0),
    ...{ load: (whose) => saves.load(whose), after: (millis, fire) => clock.after(millis, fire) },
  });
  const { host, clock } = hosted((account) => Promise.resolve({ account, name: account, slot: 0 }), door, saves);
  const pages: Page[] = [];
  const page = (name: string): Page => {
    const net = { cut: false, joins: 0, drop: () => undefined as void };
    const dial: Dial = (heard) => {
      if (net.cut) return Promise.reject(new Unreached('rejoining'));
      net.joins += 1;
      const socket: Socket = {
        send: (bytes) => {
          if (!net.cut) heard.message(bytes.slice());
        },
        close: (code, reason) => heard.closed(code, reason),
      };
      net.drop = () => {
        host.closed(socket);
        heard.closed(1006, '');
      };
      host.open(socket, `address of ${name}`);
      host.message(socket, helloBytes(name));
      return Promise.resolve({
        send: (bytes: Uint8Array) => {
          if (!net.cut) host.message(socket, bytes);
        },
        close: () => host.closed(socket),
      });
    };
    const one = {
      link: new SquadLink(dial, clock, () => ({ assist: false, story: false, steady: false })),
      rules: companyFrom(MISSION_WASM),
      net,
      input: {},
    };
    pages.push(one);
    return one;
  };
  /** Lets `seconds` pass with every page drawn. */
  const pass = async (seconds: number) => {
    for (let tick = 0; tick < seconds * 60; tick++) {
      for (const { link, input, play } of pages) {
        link.frame();
        (play ?? link).tick(input);
      }
      clock.advance(STEP_MS);
      if (tick % 10 === 0) await settled();
    }
  };
  const [ada, ben] = [page('ada'), page('ben')];
  if (alone) pages.pop();
  const musters = ({ link }: Page, ready: boolean) => {
    const leads = link === ada.link;
    link.musters('pads', { ready, squad: ['s1-1'], flight: leads ? flight : null, locked: leads, mark: null });
  };
  for (const each of pages) musters(each, false);
  await pass(0.5);
  return { ada, ben, pass, musters, paid, page };
}

/** Both on the mission, a second in. */
async function together(theirs: FlownGround = land) {
  const both = await pads(),
    { ada, ben, pass, musters } = both;
  for (const each of [ada, ben]) musters(each, true);
  await pass(3.3);
  for (const { link } of [ada, ben]) link.bound(link.rally!.start!);
  await pass(0.5);
  ada.link.lands(ada.rules, land);
  ben.link.lands(ben.rules, theirs);
  await pass(1);
  return both;
}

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

/** How far Ben is from where each of the two has him, in meters. */
function apart(ada: Page, ben: Page) {
  const [seen, own] = [ada.rules.state()!.squad!.mates.find(({ slot }) => slot === 1)!.p, ben.rules.state()!.p];
  return Math.hypot(seen.x - own.x, seen.z - own.z);
}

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
  assert.deepEqual(play.company, { seat: 1, names: ['Harrow', 'Quill'], owners: [0, 1], level: 1 });
  ada.link.lands(ada.rules, land);
  assert.equal(play.land(land as MissionGround, { assist: false, story: false, steady: false }), 4242);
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

test('one alone on a mission stops it with a menu, goes on from there, and is paid once they leave', async () => {
  const { ada, pass, musters, paid } = await pads(true),
    { link } = ada;
  musters(ada, true);
  await pass(3.3);
  const start = link.rally!.start!;
  link.bound(start);
  const play = (ada.play = shared(link, ada.rules, start, 0, null));
  play.land(land as MissionGround, { assist: false, story: false, steady: false });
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
