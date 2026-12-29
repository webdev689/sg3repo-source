import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { ART } from '../platform/art.ts';
import { expandCourt } from '../gpu/districts.ts';
import { begin } from '../../../shared/war/war.ts';
import { courtLife } from '../gpu/courtLife.ts';
import { courtSight } from '../gpu/courtSight.ts';
import { residentHz, type City, type Person } from '../gpu/raumData.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { Returned } from '../platform/outcome.ts';
import { overheardCaption } from './courtCaption.ts';
import { CourtCrowd } from './courtCrowd.ts';
import { CourtReports } from './courtReports.ts';
import { canAddress, courtResident, soldierVoice, voiceSeed } from './courtResidents.ts';
import { CourtSpeech } from './homeSpeech.ts';

const player = { x: 0, z: 0, yaw: 0 };
const actor = (id: string): Person => ({
  id,
  name: id,
  lines: ['A desk greeting.', 'An obsolete errand.'],
  role: 'resident',
  outfit: 0,
  track: [],
});
function stagedCity(stage: string): City {
  const bytes = gunzipSync(readFileSync(join(stage, ART['raum/scene'][0])));
  const length = bytes.readUInt32LE();
  const scene = JSON.parse(bytes.toString('utf8', 4, 4 + length)) as City;
  const start = 4 + 4 * Math.ceil(length / 4);
  const mesh = new Float32Array(bytes.buffer, bytes.byteOffset + start, (bytes.byteLength - start) / 4);
  expandCourt(scene, mesh, () => [0, 0, 1, 1]);
  scene.people = scene.people.map(courtResident);
  return scene;
}

function fixtureCity(): City {
  const street: City = {
    people: [13, 16, 18, 19].map((id) => actor('local-' + id)),
    parts: [{ id: 'North lookout', first: 0, count: 0, min: [0, 0, 0], max: [0, 0, 0], track: [] }],
    tex: {},
    lights: [],
    glows: [],
    movers: [],
    blocks: [],
    flora: [],
    cutData: {
      clips: [{}],
      once: [],
      samples: '',
      poses: '',
      aliases: {},
      periods: {
        idle: 4.8,
        talk: 2.4,
        read: 2.88,
        glanceLeft: 1.8,
        glanceRight: 1.8,
        carryIdle: 1,
        work: 2,
        wave: 2.1,
        point: 2.4,
      },
    },
  };
  courtLife(street);
  street.people = street.people.map(courtResident);
  return street;
}
const street = fixtureCity();
function scene(lead: string, reply: string, reports?: CourtReports, district = street) {
  const [a, b] = [lead, reply].map((id) => district.people.find((person) => person.id === id));
  assert.ok(a && b);
  const crowd = new CourtCrowd({ ...district, people: [a, b] });
  const start = a.track.findIndex((row) => row[3] === 'talk' && row[4] === 0);
  const response = b.track.findIndex((row) => row[3] === 'talk' && row[4] === 0);
  assert.ok(start >= 0 && response >= 0);
  const [x, z] = a.track[start]!;
  const hear = { x, z: z + 2, yaw: 0 };
  const commands: ScoreCommand[] = [];
  const speech = new CourtSpeech((event) => commands.push(event), reports);
  const sample = (tick: number, listener = hear, talk?: Person, visible = true) => {
    const t = (tick + 0.04) / residentHz;
    const group = crowd.sample(t, [], listener);
    return speech.follow(group, listener, t, talk, talk?.lines[0], undefined, visible);
  };
  const lines = () => commands.flatMap((item) => (item.kind === 'blurb' && item.line ? [item.line] : []));
  const period = a.track.length;
  return {
    a,
    b,
    commands,
    hear,
    sample,
    speech,
    lines,
    period,
    start,
    response: response > start ? response : response + period,
  };
}

function meetings(district: City) {
  for (const [lead, reply] of [
    ['local-13', 'local-16'],
    ['local-18', 'local-19'],
    ['square-fitter', 'square-parts'],
    ['square-relay', 'square-spotter'],
    ['square-observer', 'square-signal'],
    ...Array.from({ length: 4 }, (_entry, i) => ['detail-' + i + '-runner', 'detail-' + i + '-officer']),
  ]) {
    const { start, response, period, sample, lines, a, b, speech } = scene(lead!, reply!, undefined, district);
    assert.ok(!canAddress(a) && !canAddress(b));
    for (let i = 0; i < 4; i++) {
      const opening = start + i * period;
      const answer = response + i * period;
      const first = sample(opening);
      assert.ok(first, lead);
      assert.equal(sample(opening), first, 'same tick returns the same caption');
      assert.equal(lines().at(-1)?.speaker, voiceSeed(a));
      assert.equal(first.text, lines().at(-1)?.text);
      for (let tick = opening + 1; tick < answer; tick++) sample(tick);
      const second = sample(answer);
      assert.ok(second, reply);
      assert.equal(lines().at(-1)?.speaker, voiceSeed(b));
      assert.equal(second.text, lines().at(-1)?.text);
      assert.ok(first.end < second.born);
      assert.ok(a.track[Math.floor((first.end - 1e-6) * residentHz) % period]?.[3] === 'talk');
      assert.ok(b.track[Math.floor((second.end - 1e-6) * residentHz) % period]?.[3] === 'talk');
      speech.stop();
    }
    assert.equal(lines().length, 8);
    assert.equal(new Set(lines().map((line) => line.text)).size, 8);
    assert.equal(new Set(lines().map((line) => line.take)).size, 8);
    for (const line of lines()) assert.doesNotMatch(line.text, /errand|desk greeting/i);
  }
}

test('all nine meetings use the shared clock, both voice seeds and a fresh topic each round', () => meetings(street));
const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  test('all nine meetings follow the staged Sol Court tracks', () => meetings(stagedCity(stage)));
} else test('all nine meetings follow the staged Sol Court tracks', { skip: 'needs STARGRIM_REFERENCE' });

test('a missed, late, interrupted or distant opening never leaves a reply in the street', () => {
  for (const reason of ['missed', 'late', 'desk', 'left', 'menu']) {
    const { start, response, sample, speech, lines } = scene('square-relay', 'square-spotter');
    if (reason === 'late') sample(start + 5);
    else if (reason !== 'missed') sample(start);
    if (reason === 'desk') sample(start + 1, undefined, courtResident(actor('envoy-2')));
    if (reason === 'left') sample(start + 3, { ...player, z: 115 });
    if (reason === 'menu') speech.stop();
    sample(response - 1);
    assert.equal(sample(response), undefined);
    assert.ok(!lines().some((line) => line.speaker === 'square-spotter'), reason);
  }
});

function facade() {
  const chunks = new Float32Array(36);
  chunks.set([-3, 0, -2], 0);
  chunks.set([3, 0, -2], 12);
  chunks.set([0, 4, -2], 24);
  return courtSight(
    { ...street, parts: [{ id: 'Facade', first: 0, count: 3, min: [-3, 0, -2], max: [3, 4, -2], track: [] }] },
    [chunks],
  );
}

test('the same facade slice as the court view muffles a talker and clears during a turn', () => {
  const sight = facade();
  const commands: ScoreCommand[] = [];
  const speech = new CourtSpeech((item) => commands.push(item));
  const group = [{ person: actor('square-medic'), pose: { x: 0, z: -3, action: 'talk' } }];
  assert.equal(speech.follow(group, player, 60, undefined, '', sight), undefined);
  const said = commands[0];
  assert.ok(said?.kind === 'blurb' && said.line?.obstruction === 1);
  assert.ok(speech.follow(group, { ...player, z: -2.5 }, 60.1, undefined, '', sight));
  const move = commands[1];
  assert.ok(move?.kind === 'blurbMove' && move.obstruction === 0);
  assert.equal(speech.follow(group, player, 60.3, undefined, '', sight), undefined);
  assert.equal(commands.length, 3);
});

const owner = () => [1, 4, 7] as const;
test('one debrief reaches a duty officer, with no commander names, then the ward returns to its own work', () => {
  let slot = 1;
  const reports = new CourtReports(null, () => [slot, 4, 7]);
  const team: Returned[] = [
    { name: 'Private', call: 'Private', of: 'Private', status: 'carried', you: true, kills: 2, record: null },
  ];
  const result = { world: 'Tern', site: 'Cold Harbor', how: 'out', primary: true, team } as const;
  reports.remember('tern/cold-harbor', result);
  const distant = scene('square-relay', 'square-spotter', reports);
  const outside = { ...distant.hear, z: distant.hear.z + 6 };
  assert.equal(distant.sample(distant.start, outside), undefined);
  assert.doesNotMatch(distant.lines()[0]!.text, /Tern/);
  const { sample, start, response, lines } = scene('detail-1-runner', 'detail-1-officer', reports);
  sample(start);
  sample(response);
  assert.equal(lines().length, 2);
  assert.match(lines()[0]!.text, /Tern/);
  assert.match(lines()[1]!.text, /carried/i);
  assert.equal(lines()[1]!.mood, 'relieved');
  assert.doesNotMatch(JSON.stringify(lines()), /Private/);
  assert.equal(reports.report(1), undefined);
  reports.remember('tern/cold-harbor', result);
  slot++;
  assert.equal(reports.report(1), undefined);
  reports.remember('tern/cold-harbor', { ...result, world: 'Private' });
  assert.equal(reports.report(1), undefined);
});

test('only a current chart report with a matching active front is heard, and only once', () => {
  const war = begin(480000);
  const report = {
    hour: war.hour + 0.25,
    war: {
      ...war,
      fronts: [
        {
          region: 'tern/cold-harbor',
          attacker: 'Lattice' as const,
          defender: 'Crimson' as const,
          opened: war.hour,
          ends: war.hour + 2,
          bar: 0.5,
          steady: 0,
          pushed: { Crimson: 0, Jovian: 0, Saturnian: 0, Dorset: 0 },
        },
      ],
    },
  };
  const news = new CourtReports(report, owner);
  assert.equal(news.report(1), undefined);
  const { start, response, sample, lines } = scene('detail-0-runner', 'detail-0-officer', news);
  sample(start);
  sample(response);
  assert.match(lines()[0]!.text, /Lattice on Tern/);
  assert.match(lines()[1]!.text, /Cold Harbor/);
  assert.equal(news.report(0), undefined);
  report.hour++;
  assert.equal(new CourtReports(report, owner).report(0), undefined);
  report.hour--;
  report.war.fronts[0]!.ends = war.hour;
  assert.equal(new CourtReports(report, owner).report(0), undefined);
});

test('a portable squad voice requires the matching service ID and numeric birth seed', () => {
  const record = { ...actor('squad/a'), soldier: 'a', seed: 416 };
  assert.equal(soldierVoice(record), 'soldier/416');
  const unrelated = { ...record, soldier: 'other' };
  assert.equal(soldierVoice(unrelated), undefined);
  assert.equal(soldierVoice(actor('squad/a')), undefined);
});

test('an overheard caption fits above the controls on phones, tablets, desktop and wide screens and ends on time', () => {
  const ctx = {
    save() {},
    restore() {},
    measureText: (text: string) => ({ width: text.length * 9 }),
  } as unknown as OffscreenCanvasRenderingContext2D;
  const line = { text: 'I thought we’d lost that tray.', born: 60, end: 62 };
  for (const [w, h] of [
    [568, 320],
    [768, 432],
    [1024, 768],
    [1920, 1080],
    [2880, 1080],
  ] as const) {
    for (const touch of [true, false]) {
      const frame = { time: 61, touch, largeCaptions: true, steady: touch, safe: [58, 12, 54, 16] };
      const box = overheardCaption(ctx, w, h, line, frame);
      assert.ok(box);
      assert.ok(box.x >= 16 && box.y >= 58 && box.x + box.w <= w - 12 && box.y + box.h <= h - 54);
      if (touch) assert.ok(box.x >= 121);
      assert.equal(overheardCaption(ctx, w, h, line, { ...frame, time: 62 }), undefined);
    }
  }
});

test('a report remains available until its reply reaches the listener with captions clear', () => {
  for (const interruption of ['menu', 'far', 'covered']) {
    const reports = new CourtReports(null, owner);
    reports.remember('tern/cold-harbor', {
      world: 'Tern',
      site: 'Cold Harbor',
      how: 'out',
      primary: true,
      team: [],
    });
    const first = scene('square-relay', 'square-spotter', reports);
    assert.match(first.sample(first.start)!.text, /Tern/);
    if (interruption === 'menu') first.speech.stop();
    else if (interruption === 'far') {
      const [x, z] = first.b.track[first.response % first.b.track.length]!;
      first.sample(first.response, { x, z: z + 8, yaw: 0 });
    } else first.sample(first.response, undefined, undefined, false);
    assert.equal(first.lines().length, 1, interruption);
    const retry = scene('detail-0-runner', 'detail-0-officer', reports);
    assert.match(retry.sample(retry.start)!.text, /Tern/, interruption);
    assert.match(retry.sample(retry.response)!.text, /accounted for/);
    assert.equal(reports.report(0), undefined);
  }
});

test('an owner switch between the opening and reply cancels private mission details', () => {
  let slot = 1;
  const reports = new CourtReports(null, () => [slot, 4, 7]);
  reports.remember('tern/cold-harbor', {
    world: 'Tern',
    site: 'Cold Harbor',
    how: 'left',
    primary: false,
    team: [],
  });
  const turn = scene('square-relay', 'square-spotter', reports);
  assert.match(turn.sample(turn.start)!.text, /Tern/);
  slot++;
  assert.equal(turn.sample(turn.response), undefined);
  assert.equal(turn.lines().length, 1);
  assert.equal(reports.report(1), undefined);
});

test('a front that closes mid-exchange does not get an obsolete location call', () => {
  const war = begin(480000);
  const link = { hour: war.hour, war };
  const reports = new CourtReports(link, owner);
  const turn = scene('square-relay', 'square-spotter', reports);
  assert.ok(turn.sample(turn.start));
  link.hour++;
  assert.equal(turn.sample(turn.response), undefined);
  assert.equal(turn.lines().length, 1);
});

test('a clear nearby voice outranks a closer speaker behind a wall', () => {
  const sight = facade();
  const commands: ScoreCommand[] = [];
  const speech = new CourtSpeech((item) => commands.push(item));
  const group = [
    { person: actor('far-side'), pose: { x: 0, z: -3, action: 'talk' } },
    { person: actor('visible'), pose: { x: 4, z: 0, action: 'talk' } },
  ];
  const line = speech.follow(group, player, 60, undefined, '', sight);
  assert.ok(line);
  const said = commands[0];
  assert.ok(said?.kind === 'blurb' && said.line?.speaker === 'visible');
});

test('only the latest verified debrief survives and the missing take priority over a successful carry', () => {
  const reports = new CourtReports(null, owner);
  const common = { name: 'Private', call: 'Private', of: 'Private', kills: 2, record: null };
  const team: Returned[] = [
    { ...common, status: 'carried', you: true },
    { ...common, status: 'left', you: false },
  ];
  const result = { world: 'Tern', site: 'Cold Harbor', how: 'out', primary: true, team } as const;
  reports.remember('tern/cold-harbor', result);
  const turn = scene('square-relay', 'square-spotter', reports);
  turn.sample(turn.start);
  assert.match(turn.sample(turn.response)!.text, /missing/);
  reports.remember('tern/cold-harbor', result);
  reports.remember('unknown', result);
  assert.equal(reports.report(0), undefined);
});
