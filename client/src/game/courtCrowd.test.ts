import type { CourtPulse } from '../platform/courtPulse.ts';
import { transferCut, packingBench } from '../gpu/courtTransfers.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { shopPoint, atelierPlot } from '../gpu/marketPlan.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { ART } from '../platform/art.ts';
import { expandCourt } from '../gpu/districts.ts';
import { DistrictMesh } from '../gpu/districtMesh.ts';
import { memorialRing } from '../gpu/courtMonument.ts';
import { clear } from './courtGuide.ts';
import { courtSight } from '../gpu/courtSight.ts';
import { resident, type City, type Person } from '../gpu/raumData.ts';
import { CourtSpeech } from './homeSpeech.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import { CourtCrowd } from './courtCrowd.ts';
import { pairedTracks } from '../gpu/courtShift.ts';
import { canAddress, courtResident } from './courtResidents.ts';

const post: Person = {
  id: 'detail-0-gate',
  name: 'Gate',
  role: 'gate',
  lines: [],
  outfit: 36,
  track: [[0, -2, 0, 'idle', 0]],
};
function street(...people: Person[]): City {
  return {
    people: people.map(courtResident),
    parts: [],
    tex: {},
    lights: [],
    glows: [],
    flora: [],
    movers: [],
    blocks: [],
    cutData: { clips: [], periods: { salute: 1.44 }, aliases: {}, once: [], samples: '', poses: '' },
  };
}

test('an oncoming commander receives one salute, never a civilian prompt or a salute through a wall', () => {
  const city = street(post);
  const actor = city.people[0]!;
  assert.equal(actor.name, '');
  assert.ok(!canAddress(actor));
  const crowd = new CourtCrowd(city);
  const sample = (t: number, x = 2, z = 2) => crowd.sample(t, [], { x, z })[0]!.pose;
  assert.equal(sample(0, 0, -5).action, 'idle');
  assert.equal(sample(1, 0, -5).action, 'idle');
  assert.equal(sample(3).action, 'idle');
  const response = sample(3.7);
  assert.equal(response.action, 'salute');
  assert.ok(Math.abs(response.yaw - Math.atan2(2, 4)) < 1e-6);
  assert.equal(sample(5.6).action, 'idle');
  assert.equal(sample(15).action, 'idle');
  sample(16, 0, 13);
  sample(17);
  assert.equal(sample(18).action, 'salute');
  const blocked = street(post);
  blocked.parts.push({ id: 'Wall', first: 0, count: 3, min: [-3, 0, 0], max: [3, 4, 0], track: [] });
  const data = new Float32Array(36);
  data.set([-3, 0, 0], 0);
  data.set([3, 0, 0], 12);
  data.set([0, 4, 0], 24);
  const wall = courtSight(blocked, [data]);
  const hidden = new CourtCrowd(blocked);
  for (const t of [0, 0.7, 1.3]) assert.equal(hidden.sample(t, wall, { x: 0, z: 2 })[0]!.pose.action, 'idle');
});

test('a porter waits without losing the parcel, resumes from the same spot and leaves the other clocks alone', () => {
  const parcel: Person = {
    ...post,
    id: 'local-0',
    outfit: 8,
    track: Array.from({ length: 40 }, (_unused, i) => [0, i / 6, 0, 'carry', i / 6]),
  };
  const pair: Person = { ...parcel, id: 'square-parts', track: [...parcel.track, [0, 7, 0, 'talk', 0]] };
  const crowd = new CourtCrowd(street(parcel, pair));
  const player = { x: 0, z: 2 };
  assert.equal(crowd.sample(0, [], player)[0]!.pose.action, 'carry');
  const wait = crowd.sample(1, [], player);
  assert.equal(wait[0]!.pose.action, 'carryIdle');
  const held = crowd.sample(4, [], player);
  assert.equal(held[0]!.pose.z, 1);
  assert.equal(held[0]!.pose.age, 3);
  assert.deepEqual(held[1]!.pose, resident(pair, 4));
  const clear = { x: 2, z: 2 };
  assert.deepEqual(crowd.sample(4.1, [], clear)[0]!.pose, resident(parcel, 1));
  assert.deepEqual(crowd.sample(4.6, [], clear)[0]!.pose, resident(parcel, 1.5));
});

const quiet: CourtPulse = {
  clock: 0,
  night: 0,
  rain: 0,
  wind: 0,
  fog: 0,
  axis: false,
  refugees: false,
  wounded: false,
  victory: false,
  alert: false,
  damage: 0,
  wards: [0, 0, 0, 0],
  decorated: false,
  mourning: false,
};
function watches() {
  const city = street();
  city.cutData.periods = {
    idle: 4.8,
    walk: 0.96,
    talk: 2.4,
    wave: 2.1,
    read: 2.88,
    salute: 1.44,
    work: 2,
    carry: 1.2,
    carryIdle: 1,
    glanceLeft: 1.8,
    glanceRight: 1.8,
    point: 2.4,
  };
  city.cutData.clips = Array.from({ length: 48 }, () => ({}));
  city.parts.push({ id: 'Watch Mess and east gallery', first: 0, count: 0, min: [0, 0, 0], max: [0, 0, 0], track: [] });
  return new CourtCrowd(city);
}

test('both timed memorial visits clear the terminal footings between steps, including the return to the pad', () => {
  const city = street();
  memorialRing(new DistrictMesh(city, 'north', () => [0, 0, 1, 1]));
  const crowd = watches();
  crowd.sample(57, [], undefined, quiet);
  const arrivals = crowd.sample(65, [], undefined, { ...quiet, mourning: true });
  for (const id of ['watch-honour', 'watch-shore-leave']) {
    const { track } = arrivals.find(({ person }) => person.id === id)!.person;
    assert.ok(
      track.some((frame) => frame[3] === 'salute'),
      id,
    );
    for (const [i, [x, z]] of track.entries()) {
      const [a, b] = track.at(i - 1)!;
      assert.ok(clear(city.blocks, (x + a) / 2, (z + b) / 2, Math.abs(x - a) / 2, Math.abs(z - b) / 2), id);
    }
  }
});

test('a relief shift walks both districts and the mess, with no early arrivals or involuntary prompts', () => {
  const crowd = watches();
  assert.equal(crowd.sample(56, [], undefined, quiet).length, 0);
  const posts = new Map<string, Set<string>>();
  for (let t = 57; t < 240; t++) {
    const people = crowd.sample(t, [], undefined, quiet);
    for (const { person, pose } of people) {
      assert.ok(!canAddress(person));
      const seen = posts.get(person.id) ?? new Set<string>();
      posts.set(person.id, seen);
      if (Math.abs(pose.z) > 35 && Math.abs(pose.x) >= 15) seen.add(pose.x < 0 ? 'west' : 'east');
      if (pose.z < -74 && pose.x < -19) seen.add('mess');
    }
  }
  assert.deepEqual(Array.from(posts.keys()).sort(), [
    'watch-break',
    'watch-galley',
    'watch-relief-0',
    'watch-relief-1',
    'watch-shore-leave',
  ]);
  for (const id of ['watch-relief-0', 'watch-relief-1']) assert.deepEqual(posts.get(id), new Set(['west', 'east']));
  for (const id of ['watch-galley', 'watch-break']) assert.ok(posts.get(id)?.has('mess'));
});

test('verified losses call local parties to their pads, and changing the report lets each finish its route', () => {
  const crowd = watches();
  const incident = { ...quiet, alert: true, wounded: true, refugees: true, mourning: true };
  const byId = (t: number, pulse = incident) =>
    new Map(crowd.sample(57 + t, [], undefined, pulse).map((row) => [row.person.id, row]));
  const arrivals = byId(0);
  assert.equal(arrivals.get('watch-casualty')!.transfer, 0);
  const formed = byId(0.75);
  assert.ok(formed.get('watch-casualty')!.wounded);
  assert.ok(formed.get('watch-casualty')!.transfer! > 0 && formed.get('watch-casualty')!.transfer! < 1);
  assert.equal(formed.get('watch-casualty')!.transfer, formed.get('watch-orderly')!.transfer);
  const response = byId(5.1);
  for (const id of ['watch-evacuee', 'watch-berths', 'watch-picket-west', 'watch-picket-east'])
    assert.ok(response.has(id));
  const cleared = byId(8, quiet);
  assert.ok(cleared.get('watch-casualty')!.wounded);
  assert.ok(!cleared.has('watch-honour'), 'the second arrival waits while the pad is occupied');
  const later = byId(96, quiet);
  for (const id of [
    'watch-casualty',
    'watch-orderly',
    'watch-evacuee',
    'watch-berths',
    'watch-picket-west',
    'watch-picket-east',
  ])
    assert.ok(!later.has(id));
  assert.ok(byId(97, { ...quiet, mourning: true }).has('watch-honour'));
});

test('a visiting casualty and orderly follow their own arrival time, without orphan replies', () => {
  const crowd = watches();
  const listener = { x: -8, z: 1, yaw: 0 };
  const speech = new CourtSpeech(() => {});
  const late = new CourtSpeech(() => {});
  const lines = new Set<string>();
  for (let tick = 0; tick < 90; tick++) {
    const t = 97.3 + tick / 10;
    const people = crowd
      .sample(t, [], listener, { ...quiet, wounded: true })
      .filter(({ person }) => person.id === 'watch-casualty' || person.id === 'watch-orderly');
    const heard = speech.follow(people, listener, t);
    if (heard) lines.add(heard.text);
    if (tick >= 53) assert.equal(late.follow(people, listener, t), undefined);
  }
  assert.deepEqual([...lines], ['Easy. It’s my left leg.', 'Lean on me. Short steps.']);
});

test('a decorated commander receives a local greeting in step with the gate salute', () => {
  const crowd = new CourtCrowd(street(post));
  const player = { x: 0, z: 2 };
  crowd.sample(58, [], player, quiet);
  const greeting = crowd.sample(58.7, [], player, { ...quiet, decorated: true })[0]!;
  assert.equal(greeting.pose.action, 'salute');
  assert.ok(greeting.remark);
  const calls: ScoreCommand[] = [];
  const speech = new CourtSpeech((command) => calls.push(command));
  const listener = { ...player, yaw: 0 };
  assert.equal(speech.follow([greeting], listener, 58.7)?.text, greeting.remark);
  speech.follow([greeting], listener, 58.74);
  assert.equal(calls.length, 1);
  const greetingVoice = calls[0];
  assert.ok(greetingVoice?.kind === 'blurb' && greetingVoice.line?.channel === 'near');
  assert.equal(crowd.sample(60.8, [], player, quiet)[0]!.remark, undefined);
});

test('a campaign update between two lines leaves the reply on topic until the next exchange', () => {
  const city = street();
  Object.assign(city.cutData.periods, { talk: 2.4, glanceLeft: 1.8, glanceRight: 1.8, idle: 4.8 });
  const [first, second] = pairedTracks(
    city,
    -1,
    [[0, 0, 'right', 'talk', 'glanceLeft', 'listen', 'idle']],
    [[2, 0, 'left', 'listen', 'glanceRight', 'talk', 'idle']],
    0,
  );
  city.people = [
    { ...post, id: 'local-13', track: first },
    { ...post, id: 'local-16', track: second },
  ];
  const crowd = new CourtCrowd(city);
  const relief = { ...quiet, victory: true };
  assert.match(crowd.sample(0.1, [], undefined, { ...quiet, refugees: true })[0]!.remark!, /coming in/);
  assert.match(crowd.sample(5, [], undefined, relief)[1]!.remark!, /shuttles/);
  const speech = new CourtSpeech(() => {});
  const listener = { x: 1, z: 0, yaw: 0 };
  const sample = (t: number, pulse: CourtPulse) => speech.follow(crowd.sample(t, [], undefined, pulse), listener, t);
  assert.match(sample(0.1, { ...quiet, refugees: true })!.text, /coming in/);
  const answer = second.findIndex((row) => row[3] === 'talk') / 6 + 0.02;
  assert.match(sample(answer, relief)!.text, /shuttles/);
  const next = first.length / 6;
  assert.match(crowd.sample(next + 0.1, [], undefined, relief)[0]!.remark!, /loaf/);
  assert.match(crowd.sample(next + 5, [], undefined, quiet)[1]!.remark!, /gate/);
});

test('a transmat clips from the floor with a stable pivot and no seams', () => {
  assert.equal(transferCut([2, 8, 40, 20, 20, 60], 0), null);
  const strip = transferCut([2, 28, 40, 40, 20, 40], 0.5)!;
  assert.equal(strip[1] + strip[3], 68);
  assert.equal(strip[5], strip[3]);
  assert.ok(strip[3] > 0 && strip[3] < 40);
  assert.deepEqual(transferCut([2, 8, 40, 20, 20, 60], 1), [2, 8, 40, 20, 20, 60]);
});

test('only a confirmed Atelier order is handed over after dismissal', () => {
  const vendors = ['envoy-1', 'envoy-2', 'vendor-atelier'].map((id) => ({ ...post, id }));
  const crowd = new CourtCrowd(street(...vendors));
  const signal = { kind: 'envoy', action: 'stock', ahead: 0, id: 'atelier' } as const;
  const receipt = { ...signal, prepared: 'outfit' } as const;
  assert.ok(!crowd.sample(57, [], undefined, quiet, signal).some((row) => row.packing));
  assert.ok(!crowd.sample(58, [], undefined, quiet, receipt, true).some((row) => row.packing));
  const handoff = crowd.sample(63, [], undefined, quiet).filter((row) => row.packing);
  assert.equal(handoff.length, 1);
  assert.equal(handoff[0]!.person.id, 'vendor-atelier');
  assert.equal(handoff[0]!.pose.action, 'work');
  assert.deepEqual(handoff[0]!.packing, { age: 0, counter: atelierPlot, reclaim: false });
  const contents = crowd.sample(64.5, [], undefined, quiet)[2]!.packing!;
  const centres: number[][] = [];
  packingBench(contents, (centre) => centres.push(centre), false);
  const [x, , z] = shopPoint(atelierPlot, 0, 0, -0.13);
  assert.ok(
    centres.every(([boxX, boxY, boxZ]) => Math.abs(boxX! - x) < 0.18 && boxY! > 1.128 && Math.abs(boxZ! - z) < 0.28),
  );
  assert.ok(!crowd.sample(66.3, [], undefined, quiet, receipt).some((row) => row.packing));
});

test('each envoy reads only their own receipt and never packs it in the square', () => {
  for (const [index, id] of factions.entries()) {
    const actors = ['vendor-atelier', ...factions.map((_key, i) => 'envoy-' + i)];
    const crowd = new CourtCrowd(street(...actors.map((id) => ({ ...post, id }))));
    const signal = { kind: 'envoy', action: 'stock', ahead: 0, id, prepared: 'sale' } as const;
    crowd.sample(58, [], undefined, quiet, signal, true);
    const receipt = crowd.sample(60, [], undefined, quiet);
    assert.ok(!receipt.some((row) => row.packing));
    assert.deepEqual(
      receipt.filter((row) => row.pose.action === 'read').map((row) => row.person.id),
      ['envoy-' + index],
    );
    assert.equal(crowd.sample(62.5, [], undefined, quiet)[index + 1]!.pose.action, 'glanceLeft');
    assert.equal(crowd.sample(64, [], undefined, quiet)[index + 1]!.pose.action, 'idle');
  }
});

test('dawn and dusk send the relief watch to both north gates even on a quiet front', () => {
  const crowd = watches();
  crowd.sample(57, [], undefined, quiet);
  const before = crowd.sample(63, [], undefined, quiet);
  assert.ok(!before.some(({ person }) => person.id.startsWith('watch-picket-')));
  const dusk = crowd.sample(64, [], undefined, { ...quiet, night: 0.5 });
  assert.equal(dusk.filter(({ person }) => person.id.startsWith('watch-picket-')).length, 2);
  assert.ok(!dusk.some(({ wounded }) => wounded));
});

test('a real low pass draws a glance at the stop, never in mid-stride', () => {
  const tracker: Person = {
    ...post,
    id: 'local-9',
    outfit: 23,
    track: [
      [6, 18, 0, 'read', 0],
      [6, 18, 0, 'walk', 0],
    ],
  };
  const city = street(tracker);
  city.parts.push({
    id: 'Flight / Dart 16',
    first: 0,
    count: 0,
    min: [0, 0, 0],
    max: [0, 0, 0],
    track: [[1, 40, 8, 0]],
  });
  const crowd = new CourtCrowd(city);
  assert.equal(crowd.sample(60, [], undefined, quiet)[0]!.pose.action, 'point');
  assert.equal(crowd.sample(60.2, [], undefined, quiet)[0]!.pose.action, 'walk');
  assert.equal(crowd.sample(61, [], undefined, { ...quiet, rain: 1 })[0]!.pose.action, 'glanceLeft');
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('every watch route clears the staged city and plays native clips on its own outfit', () => {
    const file = gunzipSync(readFileSync(join(stage, ART['raum/scene'][0])));
    const length = file.readUInt32LE();
    const city = JSON.parse(file.toString('utf8', 4, 4 + length)) as City;
    const offset = 4 + 4 * Math.ceil(length / 4);
    expandCourt(city, new Float32Array(file.buffer, file.byteOffset + offset, (file.length - offset) / 4), () => [
      0, 0, 1, 1,
    ]);
    const crowd = new CourtCrowd(city);
    const incident = { ...quiet, wounded: true, refugees: true, alert: true, mourning: true };
    const seen = new Set<string>();
    for (let t = 57; t < 120; t++) {
      for (const { person } of crowd.sample(t, [], undefined, incident)) {
        const { id, outfit, track } = person;
        if (!id.startsWith('watch-') || seen.has(id)) continue;
        seen.add(id);
        for (const [x, z, , action] of track) {
          assert.ok(clear(city.blocks, x, z), id);
          const frames = city.cutData.clips[outfit]?.[action];
          assert.ok(frames?.length && frames.length % 8 === 0, id + ' / ' + action);
        }
      }
    }
    assert.equal(seen.size, 12);
  });
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
