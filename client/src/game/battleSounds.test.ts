import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ScoreCommand } from '../platform/messages.ts';
import { JobTrack } from './jobTrack.ts';
import { StrikeTrack } from './strikeTrack.ts';
import { battleBeds } from './battleBeds.ts';
import { soundOf } from '../platform/soundSheet.ts';
import { commandRadio } from '../mission/dialogue.ts';
import { SpeechTrack } from './speechTrack.ts';
import type { MissionState } from '../rules/mission.ts';
import { MissionMood } from './missionMood.ts';

function field(t: number, status: object = {}, assets: object[] = [], shells: object[] = [], posts: object[] = []) {
  return {
    t,
    paused: false,
    dead: false,
    p: { x: 0, y: 1.6, z: 0, yaw: 0 },
    host: [],
    conquest: {
      t,
      ours: 'Jovian',
      theirs: 'Crimson',
      won: null,
      outcome: null,
      armour: { falls: [], shells },
      posts,
      hunted: false,
      exit: { phase: 'locked' },
      combined: { assets },
      theater: {
        x: 60,
        z: 0,
        phase: 1,
        event: 0,
        serial: 0,
        started: 0,
        ends: 23,
        groups: [],
        roles: [2, 4],
        damaged: 0,
        ...status,
      },
    },
  } as unknown as MissionState;
}

function ear() {
  const track = new JobTrack();
  const heard: { voice: string; pan: number; far?: number; after?: number }[] = [];
  const send = (cmd: ScoreCommand) => {
    if (cmd.kind === 'fx') heard.push(cmd);
    if (cmd.kind === 'strike' && cmd.sound && cmd.sound !== 'prepare') heard.push(cmd.sound);
  };
  const strikes = new StrikeTrack(send);
  return (run: MissionState) => {
    track.follow(run, send, () => {});
    strikes.heard(run, []);
    return heard.splice(0);
  };
}

test('Fleetfall opens one radio channel and the delayed crash is heard at its actual point', () => {
  const hear = ear(),
    incident = { event: 2, serial: 1, started: 21 };
  hear(field(20.95));
  assert.deepEqual(
    hear(field(21, incident)).map((note) => note.voice),
    ['comm'],
  );
  assert.deepEqual(hear(field(21.05, incident)), []);
  assert.deepEqual(hear(field(30.9, incident)), [], 'no flyby after catchup');
  const impact = hear(field(31.11, incident));
  assert.deepEqual(
    impact.map((note) => note.voice),
    ['strike.bomb'],
  );
  assert.deepEqual(impact[0], { voice: 'strike.bomb', far: 60, pan: 1 });
  assert.deepEqual(hear(field(31.11, incident)), []);
  assert.deepEqual(hear(field(31.47, incident)), [], 'no double rubble over the native bomb layers');
  assert.deepEqual(hear(field(4)), [], 'rewound');
});

test('a howitzer whistles over the actual landing point without doubling the room gun or blast', () => {
  const hear = ear(),
    gun = { id: 7, side: 'theirs', kind: 'howitzer', x: 50, z: -12, tx: 3, tz: -5, action: 1 };
  hear(field(8));
  assert.deepEqual(hear(field(8.1, {}, [gun])), []);
  const round = { rise: 16, lands: 10, to: [2, 1, -7] };
  const fired = { ...gun, action: 2 };
  assert.deepEqual(hear(field(8.5, {}, [fired], [round])), []);
  assert.deepEqual(hear(field(8.9, {}, [], [round])), []);
  const notes = hear(field(9.1, {}, [], [round]));
  assert.equal(notes.length, 1);
  assert.equal(notes[0]!.voice, 'strike.whistle');
  assert.equal(notes[0]!.far, Math.hypot(2, 7));
  assert.ok(Math.abs(notes[0]!.after! - 0.9) < 1e-6);
  assert.deepEqual(hear(field(9.2, {}, [], [round])), []);
});

test('the score follows local danger, its tail, blackout and collapse', () => {
  const mood = new MissionMood();
  assert.equal(mood.read(field(0)), 'calm');
  assert.equal(mood.read(field(1, { phase: 2 })), 'near');
  assert.equal(mood.read(field(2, { event: 2, x: 300 })), 'near');
  assert.equal(mood.read(field(3, { event: 2 })), 'fight');
  assert.equal(mood.read(field(6, { event: 5 })), 'fight');
  assert.equal(mood.read(field(9, { phase: 3, event: 5 })), 'calm');
  assert.equal(mood.read(field(10, {}, [{ side: 'theirs', action: 1, tx: 2, tz: 3 }])), 'fight');
  assert.equal(mood.read(field(11, { phase: 4 })), 'last');
});

test('a radio call has a faction voice, resumes at the incident clock, and never restarts with the countdown', () => {
  const heard: Extract<ScoreCommand, { kind: 'blurb' }>[] = [];
  const track = new SpeechTrack((command) => heard.push(command));
  const speakAt = (t: number, hidden = false) => {
    const run = field(t, { started: 8, event: 2, target: 2 });
    track.follow({ ...run, note: commandRadio(run) }, hidden);
  };
  speakAt(8);
  speakAt(9.1);
  assert.equal(heard.length, 1);
  assert.equal(heard[0]?.line?.speaker, 'Jovian command');
  assert.equal(heard[0]?.line?.channel, 'radio');
  assert.match(heard[0]?.line?.text ?? '', /Fleetfall C/);
  speakAt(9.2, true);
  assert.equal(heard[1]?.line, null);
  speakAt(9.5);
  assert.equal(heard[2]?.offset, 1.5);
  speakAt(11);
  assert.equal(heard[3]?.line, null);
});

test('gunship flyby and gun run use the strike mixer only once per pass', () => {
  const hear = ear();
  const ship = { id: 2, side: 'ours', kind: 'gunship', x: 12, y: 40, z: 0, action: 1, eta: 1 };
  hear(field(1, {}, [ship]));
  const approach = hear(field(1.2, {}, [{ ...ship, eta: 0.8 }]));
  assert.equal(approach[0]?.voice, 'strike.flyby');
  assert.equal(approach[0]?.after, 2.3);
  assert.equal(approach[0]?.far, Math.hypot(12, 38.4));
  assert.deepEqual(hear(field(1.6, {}, [{ ...ship, eta: 0.4 }])), []);
  const gun = { ...ship, action: 2, eta: 3 };
  assert.deepEqual(hear(field(2, {}, [gun])), [{ voice: 'strike.guns', pan: 1, far: 70 }]);
  assert.deepEqual(hear(field(2.1, {}, [gun])), []);
});

const post = { x: 0, z: 0, radius: 14, near: [1, 0], holder: 'ours', changed: null };

test('overhead formation crosses with its pitch dropping and yields to a local firefight', () => {
  const flight = (t: number) => field(t, {}, [], [], [post]);
  const escort = (t: number) => battleBeds(flight(t)).find((note) => note.id === 'escort')!;
  const before = escort(1.5),
    after = escort(3.5);
  assert.ok(before.pan > 0.5 && after.pan < -0.5);
  assert.ok(before.rate > after.rate && escort(2.5).gain > before.gain);
  const run = flight(2.5);
  const busy = { ...run, conquest: { ...run.conquest!, hunted: true } };
  assert.ok(battleBeds(busy).find((note) => note.id === 'escort')!.gain < escort(2.5).gain);
  assert.deepEqual(battleBeds({ ...run, dead: true }), []);
});

test('distant fleet and generator fall silent in blackout, nearby fire remains on the ambience bus', () => {
  const smoke = { kind: 'smoke', x: 8, z: 0, eta: 7 };
  const fleet = field(
    2.5,
    {},
    Array.from({ length: 60 }, () => smoke),
    [],
    [post],
  );
  const sounds = battleBeds(fleet);
  assert.deepEqual(
    sounds.map((note) => note.id),
    ['fleet', 'escort', 'fieldFire', 'relay'],
  );
  assert.ok(sounds.every((note) => note.bus === 'ambience' && soundOf(note.voice).recording));
  assert.ok(sounds.every((note) => note.gain > 0 && note.gain < 0.52 && Math.abs(note.pan) <= 1));
  const dark = battleBeds(field(2.5, { event: 5 }, [smoke], [], [post]));
  assert.equal(dark.length, 1);
  assert.equal(dark[0]!.id, 'fieldFire');
  assert.ok(dark[0]!.pan > 0.7);
  const storm = battleBeds({ ...fleet, world: { ground: 'storm', id: 'test', sky: 7 } });
  assert.ok(storm[0]!.cut! < sounds[0]!.cut!);
});

test('a post under attack lifts the approved combat layer only in earshot', () => {
  const skirmish = { ...post, near: [4, 2] };
  const mood = new MissionMood();
  assert.equal(mood.read(field(1, {}, [], [], [{ ...skirmish, x: 95 }])), 'calm');
  assert.equal(mood.read(field(2, {}, [], [], [skirmish])), 'fight');
  assert.equal(mood.read(field(3, {}, [], [], [post])), 'fight');
  assert.equal(mood.read(field(8, {}, [], [], [post])), 'calm');
});

test('counterattack orders use the existing radio once, even after escalation', () => {
  const hear = ear();
  const last = { phase: 2, counter: false };
  const counter = { ...last, counter: true };
  hear(field(180, last));
  assert.deepEqual(
    hear(field(180.05, counter)).map((call) => call.voice),
    ['comm'],
  );
  assert.deepEqual(hear(field(180.1, counter)), []);
  assert.deepEqual(ear()(field(180.15, counter)), []);
  const muted = ear();
  muted(field(181, { ...last, event: 5 }));
  assert.deepEqual(muted(field(181.05, { ...counter, event: 5 })), []);
});
