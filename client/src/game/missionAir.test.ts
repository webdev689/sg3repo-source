import { phases } from '../platform/introStage.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Watch } from '../../../shared/commanders.ts';
import type { Start } from '../../../shared/rooms/rally.ts';
import { tiesOf } from '../net/socialLink.ts';
import type { ChatAnswer, ChatState } from '../platform/chat.ts';
import type { SharedMission } from '../rules/company.ts';
import { ChatDesk } from './chatDesk.ts';
import { MissionAir } from './missionAir.ts';
import { together } from './sharedPlay.ts';
import { shellAt, runAt } from './shellForTests.ts';
import type { FieldRun } from './menuState.ts';

function flight(i = 0, reserve = true) {
  const pilot = { id: 'p' + i, seed: i + 17, name: 'Pilot ' + i };
  const card = { ...pilot, muted: false, bond: 'friend' };
  const watch = { deployed: [pilot], contacts: [card], radio: true };
  const body = { x: 0, y: 0, z: 0, hp: 100, vx: 0, vz: 0, yaw: 0 };
  const mate = {
    slot: 1,
    ...(reserve && { seat: 1, away: true, automated: true }),
    out: false,
    p: { ...body, x: 6, most: 100 },
  };
  const squad = { me: 0, mates: [mate] };
  const names = reserve ? ['Quill', pilot.name] : ['Quill'];
  const crew = { name: 'Reed', call: 'Quill', faction: 'Crimson', seed: 7, seat: 0, points: 0 };
  const start = {
    soldiers: [crew, { ...crew, seat: reserve ? 1 : 0, seed: 300 + i, call: 'Match', relief: pilot }],
    names,
    planned: { level: 1 },
    ...(reserve && { reserveFrom: 1 }),
  } as unknown as Start;
  const { members, company } = together({ lands() {}, tick() {} }, {} as SharedMission, start, 0, null);
  const mission = { gates: [], exit: { phase: 'locked', clock: 0 } };
  const run = { ...runAt('operation'), t: 0, squad, p: body, company, members, hold: mission };
  const frame = () => run as unknown as FieldRun;
  const desk = new MissionAir();
  desk.watch = () => watch as unknown as Watch;
  function tick(t: number, busy = false) {
    run.t = t;
    const before = JSON.stringify([run, watch]);
    const line = desk.read(frame(), busy);
    assert.equal(JSON.stringify([run, watch]), before);
    return line;
  }
  tick(0);
  return { desk, run, mission, mate, squad, company, start, names, pilot, card, watch, tick, frame };
}
type Flight = ReturnType<typeof flight>;

test('private and reinforcement seats can speak once, with the deployed soldier’s actual voice', () => {
  for (let i = 0; i < 500; i++) {
    const { desk, tick, pilot, card } = flight(i, i % 2 === 0);
    desk.request('report');
    const first = tick(0.1);
    assert.ok(first);
    assert.ok(first.say.includes(pilot.name));
    assert.equal(first.note.who, pilot.name, 'the commander calls, not the starfarer they sent');
    assert.equal(first.note.ai, true);
    assert.equal(first.note.voice?.identity, 'soldier/' + (300 + i));
    assert.equal(first.note.voice?.slot, 1);
    assert.equal(first.note.voice?.take, 6);
    assert.equal(tick(0.1)?.say, '');
    assert.equal(tick(0.15)?.note, first.note);
    card.muted = true;
    assert.equal(tick(0.15), null);
  }
});

test('a player takeover, stale roster or corrected snapshot revokes a call on the same clock', () => {
  const stops: ((view: Flight) => unknown)[] = [
    (view) => (view.run.dead = true),
    (view) => (view.run.paused = true),
    (view) => (view.run.contactClosed = true),
    (view) => Object.assign(view.run.profile, { practice: true }),
    (view) => Object.assign(view.run.profile, { drill: true }),
    (view) => Object.assign(view.mission, { outcome: {} }),
    (view) => (view.run.step = 'orbit'),
    (view) => (view.run.step = 'siege'),
    (view) => Object.assign(view.squad, { fall: {} }),
    (view) => Object.assign(view.squad, { out: true }),
    (view) => (view.run.p.hp = 0),
    (view) => (view.names[1] = 'Human'),
    (view) => Object.assign(view.start, { badges: [{ level: 1 }, { account: 'Ray', level: 1 }] }),
    (view) => (view.names[1] = 'Match'),
    (view) => Object.assign(view.company!, { relief: [] }),
    (view) => Object.assign(view.company!, { borrowed: true }),
    (view) => Object.assign(view.company!, { owners: [0, 0] }),
    (view) => Object.assign(view.run, { members: [] }),
    (view) => (view.watch.deployed = []),
    (view) => Object.assign(view.watch, { deployed: undefined }),
    (view) => (view.watch.radio = false),
    (view) => (view.watch.contacts = []),
    (view) => (view.card.bond = 'blocked'),
    (view) => (view.card.muted = true),
    (view) => (view.desk.allowed = () => false),
    (view) => (view.desk.watch = () => undefined),
    (view) => (view.mate.automated = false),
    (view) => (view.mate.away = false),
    (view) => Object.assign(view.mate, { restricted: true }),
    (view) => (view.mate.out = true),
    (view) => Object.assign(view.mate, { fall: {} }),
    (view) => (view.mate.p.hp = 0),
    (view) => (view.mate.p.x = 39),
  ];
  for (const stop of stops) {
    const view = flight();
    view.desk.request('report');
    assert.ok(view.tick(0.1)?.say);
    stop(view);
    assert.equal(view.tick(0.1), null, String(stop));
    assert.equal(view.tick(0.2), null, String(stop));
  }
});

test('dispatch interrupts a voluntary question. A request closes once only after observed movement', () => {
  const view = flight();
  view.mate.p.x = 20;
  assert.match(view.tick(0.1)!.say, /regroup/);
  assert.ok(!view.tick(0.2, true) && !view.tick(0.3));
  view.desk.request('regroup');
  for (let i = 4; i < 16; i++) view.tick(i / 10);
  assert.match(view.tick(1.7)!.say, /want me to regroup/);
  view.mate.p.x = 5;
  let closed = 0;
  for (let i = 18; i <= 75; i++) if (view.tick(i / 10)?.say.includes('Back in reach')) closed++;
  assert.equal(closed, 1);
  view.desk.request('quiet');
  view.mission.exit = { phase: 'closing', clock: 7 };
  assert.equal(view.tick(7.6), null);
  view.desk.request('resume');
  view.tick(7.7);
  assert.match(view.tick(7.8)!.say, /7 seconds/);
  assert.equal(view.tick(8.7), null);
  assert.equal(view.tick(0.1), null);
});

test('only a fresh confirmed hit can produce a bearing. Hidden hostiles, old traces and blocked rounds cannot', () => {
  const view = flight();
  Object.assign(view.run, { host: Array(40).fill({ secret: true }) });
  const trace = { born: 0, impact: true, organic: true, x: 6, z: -24 };
  Object.assign(view.mate, { trace, seen: 98, sector: 'left' });
  assert.equal(view.tick(0.1), null);
  Object.assign(trace, { born: 0.2, organic: false });
  assert.equal(view.tick(0.2), null);
  Object.assign(trace, { born: 0.3, organic: true, impact: false });
  assert.equal(view.tick(0.3), null);
  Object.assign(trace, { born: 0.4, impact: true });
  assert.match(view.tick(0.4)!.say, /north/);
  assert.equal(view.tick(0.4)?.say, '');
  const other = flight();
  Object.assign(other.mate, { focus: 24, focusUntil: 7 });
  assert.match(other.tick(0.1)!.say, /mark/);
});

test('rescue, recovery, squad readback and an injured pilot’s challenge require snapshot evidence', () => {
  const view = flight();
  const patient = { slot: 2, fall: { by: 1 } as { by: number } | null, out: false };
  Object.assign(view.squad, { mates: [view.mate, patient] });
  assert.match(view.tick(0.2)!.say, /rescue/);
  patient.fall = null;
  let update = false;
  for (let i = 3; i < 40; i++) if (view.tick(i / 10)?.say.includes('No one')) update = true;
  assert.ok(update);
  const other = flight(22, false);
  Object.assign(other.squad, { said: { slot: 1, born: 0.1, what: 'hold' } });
  assert.match(other.tick(0.1)!.say, /want me to hold/);
  const injured = flight();
  injured.mate.p.hp = 25;
  assert.match(injured.tick(0.1)!.say, /need cover/);
  injured.desk.request('push');
  for (let i = 2; i < 30; i++) injured.tick(i / 10);
  assert.match(injured.tick(3)!.note.text, /Still want to push/);
});

test('the real shell, speech track and Company desk send one local response and honor mute and sign-out', () => {
  const view = flight();
  const accounts = {
    revision: 1,
    chat() {
      throw Error('Account chat must never be reached');
    },
  };
  const social = {
    ties: { ...tiesOf({ username: 'Quill' }), watch: view.watch as unknown as Watch },
    ask: () => Promise.resolve(null),
  };
  const replies: (ChatAnswer | ChatState)[] = [];
  const chat = new ChatDesk(accounts, social, (message) => replies.push(message));
  const { shell, score } = shellAt('operation');
  chat.frame('mission', '');
  shell.air.watch = () => social.ties.watch;
  shell.air.allowed = (pilot) => chat.hearAir(pilot);
  chat.localAir = (verb) => shell.air.request(verb);
  shell.made(view.frame(), []);
  const ask = { kind: 'chat', channel: 'company', ask: 1 } as const;
  assert.deepEqual(chat.take([{ ...ask, localAir: 'report' }]), []);
  const answer = (replies.at(-1) as ChatAnswer).answer;
  assert.ok(typeof answer === 'string' && answer.includes('queued'));
  const tick = (t: number) => {
    view.run.t = t;
    shell.stepped(view.frame(), []);
    return shell.run?.note;
  };
  assert.equal(tick(0.1)?.who, 'Pilot 0');
  tick(0.11);
  assert.equal(score.filter((item) => item.kind === 'blurb' && item.line?.identity === 'soldier/300').length, 1);
  chat.take([{ ...ask, airMute: { pilot: 'p0', muted: true, session: 1 } }]);
  assert.equal(tick(0.11), null);
  chat.take([{ ...ask, airMute: { pilot: 'p0', muted: false, session: 1 } }]);
  tick(0.2);
  chat.take([{ ...ask, localAir: 'hold' }]);
  for (let i = 3; i < 16; i++) assert.equal(tick(i / 10), null);
  assert.match(tick(1.7)!.text, /hold/);
  accounts.revision = 2;
  assert.equal(tick(1.8), null);
});

test('a live commander channel falls silent at every step outside the deployed operation', () => {
  for (const step of Object.keys(phases)) {
    const view = flight();
    view.desk.request('report');
    assert.ok(view.tick(0.1)?.say);
    Object.assign(view.run, { step });
    assert.equal(!!view.tick(0.1), step === 'operation', step);
  }
});
