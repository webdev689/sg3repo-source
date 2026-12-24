import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { MissionState, Step } from '../rules/mission.ts';
import { caption } from '../platform/directions.ts';
import { tagAction } from './records.ts';
import { lostTeam } from './scene/shared.ts';
import { delivery } from './crew/speech.ts';
import { breakerTalk, OrbitDialogue, originalCall, reports, tagLines } from './dialogue.ts';

const sample = (step: Step, age: number, tags = 0, sites = 0, extra: object = {}): MissionState =>
  ({
    step,
    age,
    t: 100 + age,
    paused: false,
    dead: false,
    note: null,
    profile: { alias: 'R'.repeat(18), tags },
    p: { x: 0, z: step === 'search' ? 430 : step === 'breach' ? 294 : step === 'survivors' ? 90 : -101 },
    sites: [-26, 26].map((x, i) => ({ x, z: 70, linked: Boolean(sites & (1 << i)) })),
    ...extra,
  }) as unknown as MissionState;
const call = { who: 'Venn', text: 'Old radio', born: 100, end: 106.5, tag: null };
const tag = { who: 'N. ILES', text: 'Old tag', born: 100, end: 104.6, tag: 1 };

test('flyover, descent and radio each advance once on the mission clock, with the callsign intact', () => {
  const radio = new OrbitDialogue();
  for (const [step, length, parts] of [
    ['survey', 18, ['Iles', 'Reyes', 'Iles', 'Reyes']],
    ['descent', 11, ['Iles', 'Okafor', 'Venn']],
    ['wake', 5, []],
    ['radio', 13, ['Venn', 'You', 'Venn', 'You']],
    ['emerge', 6, ['You', 'Venn']],
  ] as const) {
    const heard = [];
    for (let f = 0; f < length * 60; f++) {
      const r = sample(step, f / 60),
        { note, say } = radio.read(r, false);
      if (say) {
        assert.ok(note);
        assert.equal(say, note.who + ' · ' + note.text);
        assert.equal(radio.read(r, false).say, '');
        if (step === 'radio' && heard.length === 0) assert.ok(say.includes('R'.repeat(18)));
        heard.push(note.who);
        assert.ok(note.end - note.born >= 2.2);
        assert.ok(note.end <= 100 + length + 0.001);
      }
    }
    assert.deepEqual(heard, parts);
  }
});

test('skips, retry, death and drill do not replay old dialogue', () => {
  const radio = new OrbitDialogue();
  radio.read(sample('survey', 12), false);
  assert.equal(radio.read(sample('create', 0), false).note, null);
  assert.equal(radio.read(sample('radio', 5), false).note?.who, 'You');
  assert.equal(radio.read(sample('search', 1, 0, 0, { note: call }), false).note, null);
  assert.equal(radio.read(sample('breach', 1, 0, 0, { dead: true }), false).note, null);
  const drill = sample('throw', 1, 0, 0, { profile: { drill: true }, note: call });
  assert.deepEqual(radio.read(drill, false), { note: call, say: '' });
  assert.equal(originalCall(drill, { kind: 'announce', text: 'Venn · Old radio' }), false);
});

test('all eight identity combinations have a distinct debrief and a timed mouth track', () => {
  const tracks = new Set<string>(),
    words = new Set<string>();
  for (let mask = 0; mask < 8; mask++) {
    const radio = new OrbitDialogue(),
      said = [];
    let track = '';
    for (let f = 0; f < 600; f++) {
      const t = f / 60,
        { note, say } = radio.read(sample('meeting', t, mask), false);
      const frame = delivery(t, mask, 'R'.repeat(18));
      assert.ok(Number.isInteger(frame) && frame >= 0 && frame <= 4);
      if (!note) assert.equal(frame, 0);
      if (say) said.push(note?.text);
      if (t >= 4.3) track += frame;
    }
    assert.deepEqual(said, ['Easy, ' + 'R'.repeat(18) + '. You’re on the Iron Vow.', reports[mask]]);
    if (mask !== 7) assert.doesNotMatch(reports[mask]!, /families myself|dead team|killed/);
    words.add(reports[mask]!);
    tracks.add(track);
  }
  assert.equal(words.size, 8);
  assert.equal(tracks.size, 8);
});

test('site links, not identity counts, select the recordings in both orders', () => {
  for (const first of [1, 2])
    for (let mask = 0; mask < 8; mask++) {
      const radio = new OrbitDialogue();
      assert.doesNotMatch(radio.read(sample('survivors', 1, mask), false).say, /Iles/);
      const west = { p: { x: -26, z: 70 } };
      const east = { p: { x: 26, z: 70 } };
      const loc = first === 1 ? west : east;
      const link = sample('survivors', 9, mask, first, loc);
      assert.equal(radio.read(link, true).note, null);
      assert.equal(radio.read({ ...link, paused: true }, false).note, null);
      const a = radio.read(sample('survivors', 11, mask, first, loc), false);
      assert.match(a.say, first === 1 ? /Playback.*West recorder.*empty/ : /Playback.*East recorder.*rookie/);
      assert.equal(radio.read(sample('survivors', 14, mask, first, loc), false).say, '');
      assert.equal(radio.read(sample('survivors', 18, mask, first, loc), false).note, null);
      const b = radio.read(sample('survivors', 22, mask, 3, first === 2 ? west : east), false);
      assert.match(b.say, first === 2 ? /West recorder.*empty/ : /East recorder.*rookie/);
      assert.equal(radio.read(sample('survivors', 1, mask, 0), false).note?.who, 'Venn');
      assert.equal(radio.read(sample('meeting', 6, mask), false).note?.text, reports[mask]);
    }
});

test('each tag needs a separate press clear of the body, and returning interrupts playback for good', () => {
  for (const m of lostTeam) {
    const step = m.id === 1 ? 'breach' : 'survivors';
    const radio = new OrbitDialogue(),
      kept = 1 << (m.id - 1);
    const recording = { ...tag, tag: m.id, who: m.name, born: 150, end: 154.6 };
    const at = (z: number, age: number) => sample(step, age, kept, 0, { p: { x: m.x, z: m.z + z }, note: recording });
    assert.equal(tagAction(at(0, 50), 0), m);
    for (const z of [0, 2.68, 4.99, 12.1]) assert.equal(tagAction(at(z, 50), kept), null);
    assert.equal(tagAction(at(5, 50), kept), m);
    assert.equal(tagAction(at(11.99, 50), kept), m);
    const receipt = { ...recording, tag: null, who: 'Visor', text: m.name + ' · Tag saved.' };
    assert.deepEqual(radio.read({ ...at(0, 50), note: receipt }, false), { note: null, say: '' });
    assert.equal(radio.read(at(6, 50), false).note?.text, caption(tagLines[m.id - 1]!));
    assert.equal(radio.read(at(4.99, 51), false).note, null);
    assert.equal(radio.read(at(6, 52), false).note, null);
    assert.equal(radio.read(at(0, 53), false).note, null);
  }
});

test('the Iles recording finishes after the receipt and yields to an interruption', () => {
  const start = { ...tag, born: 150, end: 154.6 };
  const at = (age: number, fields: object = {}) => sample('breach', age, 1, 0, { p: { x: 10.1, z: 232 }, ...fields });
  for (const stop of ['end', 'wrist', 'dead', 'body', 'notice', 'early', 'room']) {
    const radio = new OrbitDialogue();
    const first = radio.read(at(50, { note: start }), false);
    assert.ok(first.note && first.note.end > start.end);
    assert.match(first.say, /Lattice screeches · Human scream/);
    assert.doesNotMatch(first.say, /[{}*]/);
    assert.equal(start.end, 154.6);
    if (stop === 'early') {
      assert.equal(radio.read(at(51), false).note, null);
    } else {
      const tail = radio.read(at(54.6, { note: start }), false);
      assert.deepEqual(tail, { note: first.note, say: '' });
      assert.deepEqual(radio.read(at(54.7), false), tail);
      if (stop === 'room') radio.read(sample('survivors', 0), false);
      if (stop === 'wrist') radio.read(at(54.8), true);
      if (stop === 'dead') radio.read(at(54.8, { dead: true }), false);
      if (stop === 'body') radio.read(at(54.8, { p: { x: 10.1, z: 238 } }), false);
      if (stop === 'notice') radio.read(at(54.8, { note: { ...call, who: 'Suit', born: 154.8 } }), false);
      if (stop === 'end')
        assert.deepEqual(radio.read(at(54.8, { note: { ...call, who: 'Visor', born: 154.8 } }), false), tail);
    }
    if (stop !== 'end') assert.equal(radio.read(at(54.9), false).note?.tag ?? null, null, stop);
    assert.equal(radio.read(at(55.6), false).note?.tag ?? null, null, stop);
  }
});

test('a stale recorder cannot start after leaving the site, under a tag or at a body', () => {
  const radio = new OrbitDialogue();
  const by = (age: number, x: number, z: number) => sample('survivors', age, 1, 1, { p: { x, z } });
  radio.read(sample('survivors', 3), false);
  assert.equal(radio.read(by(4, -26, 70), true).note, null);
  assert.equal(radio.read(by(4.6, -18, 70), false).note, null);
  assert.equal(radio.read(by(5, -26, 70), false).note, null);
  radio.read(sample('survivors', 1), false);
  assert.match(radio.read(by(8, -26, 70), false).say, /West recorder/);
  assert.equal(radio.read(by(9, -17, 9), false).note, null);
  assert.equal(radio.read(by(11, -26, 70), false).note, null);
  radio.read(sample('survivors', 1), false);
  radio.read(by(4, -26, 70), true);
  assert.equal(radio.read(by(7, -26, 70), false).note, null);
  radio.read(sample('survivors', 1), false);
  assert.match(radio.read(by(3, -26, 70), false).say, /West recorder/);
  assert.equal(radio.read({ ...by(4, -26, 70), note: tag }, false).note?.text, caption(tagLines[0]));
  assert.equal(radio.read(by(5, -26, 70), false).note?.tag, 1);
  assert.equal(radio.read(by(5.6, -26, 70), false).note, null);
});

test('relay calls respect the first side, completion and reload', () => {
  for (const first of [1, 2]) {
    const radio = new OrbitDialogue();
    radio.read(sample('pad', 1), false);
    assert.match(radio.read(sample('pad', 10, 0, first), false).say, /One relay/);
    assert.match(radio.read(sample('pad', 24, 0, 3), false).say, /Both relays/);
    assert.equal(new OrbitDialogue().read(sample('pad', 25, 0, 3), false).say, '');
  }
});

/** What the radio says from the first breaker on, with the second reset at `second` seconds. */
const breakers = (first: number, second: number, extra: (age: number) => object = () => ({}), wrist = [0, 0]) => {
  const radio = new OrbitDialogue();
  const heard: string[] = [];
  for (let age = 15; age < 60; age += 0.05) {
    const linked = age < 20 ? 0 : age < second ? first : 3;
    const { say } = radio.read(sample('breach', age, 0, linked, extra(age)), age >= wrist[0]! && age < wrist[1]!);
    if (say) heard.push(say.replace('Venn · ', ''));
  }
  return heard;
};

test('every player hears the whole breaker talk in order, whichever breaker is first', () => {
  const talk = breakerTalk.map(([, , text]) => text);
  assert.equal(talk.length, 3);
  for (const first of [1, 2])
    for (const second of [50, 28, 20.1]) {
      const heard = breakers(first, second);
      assert.deepEqual(heard.slice(0, 3), talk, `${first} then ${second}`);
      assert.match(heard[3]!, /Power’s back/);
      assert.equal(heard.length, 4);
    }
  assert.equal(new OrbitDialogue().read(sample('breach', 25, 0, 1), false).say, '');
});

test('the breaker talk waits out the wrist and a tag, then goes on with its next line', () => {
  const [one, two, three] = breakerTalk.map(([, , text]) => text);
  assert.deepEqual(breakers(1, 50, undefined, [22, 32]).slice(0, 3), [one, two, three]);
  const note = { ...tag, born: 122, end: 126.6 };
  const heard = breakers(1, 50, (age) => (age >= 22 && age < 26.6 ? { note } : {}));
  assert.deepEqual([heard[0], ...heard.slice(2, 4)], [one, two, three]);
});

test('Venn identifies the riflemen before the relay order and yields to a quick first link', () => {
  const radio = new OrbitDialogue();
  const at = (age: number, links = 0) => radio.read(sample('pad', age, 0, links), false);
  assert.match(at(0.1).say, /Venn · Dorset rifles/);
  assert.equal(at(0.25).say, '');
  assert.equal(at(2.9).note, null);
  assert.match(at(3.1).say, /both ground relays/);
  assert.equal(at(6.71).note, null);
  assert.match(at(0.2).say, /Dorset/);
  assert.match(at(2.6, 1).say, /One relay/);
  assert.equal(at(3.1, 1).say, '');
  assert.equal(at(6.8, 1).note, null);
});

test('arming, disarming, delivery and boss alerts follow the room', () => {
  const radio = new OrbitDialogue();
  const arm = (age: number, selected: number) =>
    radio.read(sample('throw', age, 0, 0, { note: call, support: { selected } }), false);
  assert.match(arm(0, 0).say, /Call in the Gatling/);
  assert.match(arm(1, 1).say, /Armed/);
  assert.doesNotMatch(arm(2, 0).note!.text, /Armed/);
  assert.match(arm(3, 1).say, /Armed/);
  assert.equal(arm(8, 1).note, null);
  assert.equal(radio.read(sample('inbound', 0.65), false).note, null);
  assert.match(radio.read(sample('inbound', 0.67), false).say, /You · Beacon away/);
  assert.equal(radio.read(sample('heavy', 1), false).note, null);
  assert.match(radio.read(sample('heavy', 2.3), false).say, /Grab/);
  assert.equal(radio.read(sample('vault', 0.5, 0, 0, { note: call }), false).note, null);
  assert.match(radio.read(sample('vault', 1.4, 0, 0, { note: call }), false).say, /Through the ring/);
  assert.match(
    radio.read(sample('boss', 2, 0, 0, { note: { ...call, text: 'There! The chest is open.' } }), false).say,
    /chest/i,
  );
});

test('old dialogue is filtered from spoken announcements, other events stay intact', () => {
  const run = sample('radio', 5);
  for (const who of ['Sound', 'Venn', 'N. ILES', 'S. OKAFOR', 'A. REYES', 'Visor'])
    assert.equal(originalCall(run, { kind: 'announce', text: who + ' · Words.' }), true);
  assert.equal(originalCall(run, { kind: 'announce', text: 'Tag recovered.' }), false);
  const legacy = { kind: 'fx' as const, name: 'comm', pan: 0, voice: 'comm' };
  assert.equal(originalCall(run, legacy), true);
  assert.equal(originalCall(run, { ...legacy, name: 'dorsetShot' }), false);
  assert.equal(originalCall(sample('pad', 3, 0, 0, { profile: { practice: true } }), legacy), false);
});

test('the first tag cannot shorten the archive instructions on entry', () => {
  const radio = new OrbitDialogue();
  radio.read(sample('survivors', 0.01, 1, 0, { note: tag }), false);
  radio.read(sample('survivors', 4.55, 1, 0, { note: tag }), false);
  const heard = radio.read(sample('survivors', 4.57, 1), false).note!;
  assert.match(heard.text, /Two recorders/);
  assert.ok(heard.end - 104.57 > 4.4);
  assert.equal(radio.read(sample('survivors', 9.2, 1), false).note, null);
});

test('the caller waits for the vents, answers the knocking and names the Husks only after the lock fails', () => {
  const radio = new OrbitDialogue();
  const at = (age: number) => radio.read(sample('breach', age), false);
  assert.equal(at(2.79).note, null);
  assert.match(at(2.8).say, /Skitterlings/);
  assert.equal(at(2.8).say, '');
  assert.equal(at(5.55).note, null);
  assert.match(at(6.6).say, /You · Someone/);
  assert.match(at(8.2).say, /Back up/);
  assert.equal(at(9.28).note, null);
  assert.match(at(9.7).say, /Husks.*Lattice/);
  assert.equal(at(13.5).note, null);
  assert.equal(at(90).note, null);
  assert.match(radio.read(sample('breach', 92, 0, 0, { p: { x: -7, z: 217 } }), false).say, /breakers/);
  assert.equal(at(1).note, null);
  assert.match(at(2.81).say, /Skitterlings/);
});

test('waiting in place, sprinting and doubling back cannot start a distant instruction', () => {
  const d = new OrbitDialogue();
  const at = (age: number, z: number, furthestZ = z) =>
    d.read(sample('search', age, 0, 0, { p: { x: 0, z }, furthestZ }), false);
  assert.equal(at(100, 430).note, null);
  assert.match(at(110, 402).say, /Two clicks/);
  assert.equal(at(115, 412, 402).note, null);
  assert.equal(at(119, 402).note, null);
  assert.match(at(129, 356).say, /working/);
  assert.equal(at(199, 310).note, null);
  assert.match(at(200, 303).say, /Rifle/);
  assert.equal(at(201, 310, 303).note, null);
  assert.equal(at(210, 303).note, null);
  assert.equal(at(5, 306).note, null);
  assert.match(at(6, 302).say, /Rifle/);
  const joined = new OrbitDialogue();
  assert.equal(joined.read(sample('survivors', 120, 0, 0, { p: { x: 0, z: 190 }, furthestZ: 190 }), false).note, null);
  assert.match(
    joined.read(sample('survivors', 150, 0, 0, { p: { x: 0, z: 89 }, furthestZ: 89 }), false).say,
    /Two recorders/,
  );
});

// What is said on one unbroken walk from `from` to `to`, at `pace` metres a second.
function walked(step: Step, from: number, to: number, pace: number, sites = 0, extra: object = {}): string[] {
  const d = new OrbitDialogue();
  const said: string[] = [];
  for (let age = 60; from - (age - 60) * pace > to; age += 0.05) {
    const z = from - (age - 60) * pace;
    const { note } = d.read(sample(step, age, 0, sites, { p: { x: 0, z }, furthestZ: z, ...extra }), false);
    if (note && said.at(-1) !== note.text) said.push(note.text);
  }
  return said;
}

test('the long walk is spoken once each way through it, and a sprint never talks over the hatch or the breakers', () => {
  const rack = { rack: { broken: -1 } };
  for (const pace of [3.95, 6.25]) {
    assert.deepEqual(
      walked('search', 429, 304, pace, 0, rack).map((line) => line.split(' ').slice(0, 3).join(' ')),
      ['Iles? Two clicks', 'Your set’s working.', 'Somebody cut their', 'Good. Keep looking.', 'Hatch is buckled.'],
      `${pace}`,
    );
    const pumps = walked('breach', 276, 200, pace);
    assert.deepEqual(pumps.slice(0, 2), ['That’s our paint. They came through here.', 'Then stay on it.'], `${pace}`);
    assert.match(pumps.at(-1)!, /breakers/);
    const cells = walked('survivors', 188, 70, pace);
    assert.equal(cells[0], 'Somebody thought a suit would help.');
    assert.match(cells.at(-1)!, /recorders/);
    const lamps = walked('survivors', 60, -34, pace, 3);
    assert.deepEqual(lamps.slice(0, 2), ['These lamps are still burning.', 'Leave them be.'], `${pace}`);
    assert.match(lamps.at(-1)!, /pressure ring/);
  }
});

test('the pressure ring warning waits until both copies are safe and the last body is behind you', () => {
  const d = new OrbitDialogue();
  const at = (age: number, z: number, linked: number) =>
    d.read(sample('survivors', age, 7, linked, { p: { x: -17, z }, furthestZ: z }), false);
  assert.equal(at(1, -16, 1).note, null);
  assert.equal(at(2, 9, 3).note, null);
  assert.match(at(10, -17, 3).say, /Movement in the vault/);
  assert.equal(at(15, -25, 3).note, null);
  assert.equal(at(20, -16, 3).note, null);
});

test('a visor receipt from the seal does not suppress the next breaker call', () => {
  const d = new OrbitDialogue();
  d.read(sample('breach', 55, 0, 0, { p: { x: -26, z: 196 } }), false);
  const feedback = { ...call, who: 'Visor', text: 'Pressure seal open.', born: 155, end: 158 };
  const linked = sample('breach', 56, 0, 1, { p: { x: -26, z: 196 }, note: feedback });
  assert.equal(d.read(linked, false).say, 'Venn · ' + breakerTalk[0]![2]);
  assert.equal(d.read({ ...linked, age: 56.5, t: 156.5 }, false).note?.who, 'Venn');
});

const rust = (file: string) => readFileSync(new URL(`../../../crates/mission/src/${file}`, import.meta.url), 'utf8');

test('the lost team and their tags are the room’s own', () => {
  const tables = rust('tables.rs');
  const table = tables.slice(
    tables.indexOf('pub const LOST_TEAM'),
    tables.indexOf('\n];', tables.indexOf('pub const LOST_TEAM')),
  );
  const theirs = [...table.matchAll(/Fallen \{([^}]*)\}/g)].map(([, body]) => {
    const field = (name: string) => new RegExp(`${name}: ("[^"]*"|[-\\d.]+)`).exec(body!)![1]!;
    const text = (name: string) => JSON.parse(field(name)) as string;
    return {
      x: Number(field('x')),
      z: Number(field('z')),
      id: Number(field('id')),
      name: text('name'),
      role: text('role'),
      line: text('line'),
    };
  });
  assert.deepEqual(theirs, lostTeam);
});

test('a tag is offered where and when the room reads one', () => {
  const route = rust('route.rs');
  const at = route.indexOf('pub fn read_tag');
  const body = route.slice(at, route.indexOf('\n    }\n', at));
  assert.deepEqual(
    [...body.matchAll(/Step::(\w+)/g)].map(([, step]) => step!.toLowerCase()),
    ['survivors', 'vault', 'breach'],
  );
  assert.deepEqual(
    [...body.matchAll(/< ([\d.]+)\)/g)].map(([, n]) => Number(n)),
    [5, 2.72, 12],
  );
});

test('crossing the bay sideways ends a recorder just like leaving down the passage', () => {
  const radio = new OrbitDialogue();
  const at = (age: number, x: number) => radio.read(sample('survivors', age, 0, 1, { p: { x, z: 70 } }), false);
  radio.read(sample('survivors', 1), false);
  assert.match(at(3, -26).say, /West recorder/);
  assert.ok(at(4, -14).note);
  assert.equal(at(5, -13.99).note, null);
  assert.equal(at(6, -26).note, null);
});
test('a rewind to the middle of the same line announces it once on the new attempt', () => {
  const radio = new OrbitDialogue();
  for (const age of [3, 2]) {
    assert.match(radio.read(sample('survey', age), false).say, /Search Four/);
    assert.equal(radio.read(sample('survey', age), false).say, '');
  }
});
test('a fitted pack has one suit announcement in the relay bay and on the surface', () => {
  const line = 'Boost pack online. Jump again in midair to ignite.';
  for (const step of ['breach', 'pad', 'siege', 'strafe'] as const) {
    const radio = new OrbitDialogue();
    const run = sample(step, 28, 0, 0, { note: { who: 'Suit', text: line, tag: null, born: 128, end: 132 } });
    assert.equal(originalCall(run, { kind: 'announce', text: 'Suit · ' + line }), true);
    assert.equal(radio.read(run, false).say, 'Suit · ' + line);
    const repeat = radio.read(run, false);
    assert.equal(repeat.note?.text, line);
    assert.equal(repeat.say, '');
  }
});

test('the wrist rejoins an ongoing warning without announcing it twice or starting a clipped tail', () => {
  const d = new OrbitDialogue();
  const read = (age: number, wrist = false) => d.read(sample('pad', age), wrist);
  const first = read(0.4);
  assert.match(first.say, /Dorset/);
  assert.equal(read(0.5, true).note, null);
  const returned = read(1.51);
  assert.equal(returned.note?.text, first.note?.text);
  assert.equal(returned.say, '');
  assert.match(read(3.14).say, /both ground relays/);
  read(4.5, true);
  assert.deepEqual(read(6.62), { note: null, say: '' });
  assert.match(read(0.2).say, /Dorset/);
});

test('relay directions follow the route and ring instructions wait for the last guard', () => {
  for (const side of [1, 2]) {
    const dialogue = new OrbitDialogue();
    const at = (age: number, linked: number, hp: number, hidden = false) =>
      dialogue.read(sample('pad', age, 0, linked, { host: [{ hp, t: -1, kind: 'soldier' }] }), hidden);
    at(0, 0, 3);
    assert.match(at(12, side, 3).say, side === 1 ? /east/ : /west/);
    const joined = at(26, 3, 3);
    assert.match(joined.say, /Both relays.*riflemen/);
    assert.doesNotMatch(joined.say, /Start the transmat/);
    assert.equal(at(29, 3, 2).say, '');
    assert.equal(at(30, 3, 0, true).note, null);
    assert.match(at(31, 3, 0).say, /Yard’s clear.*ring/);
    assert.equal(at(31.2, 3, 0).say, '');
    assert.equal(at(41, 3, 0).note, null);
    at(0, 0, 3);
    assert.match(at(15, 3, 0).say, /Both relays.*ring/);
    assert.equal(at(16, 3, 0).say, '');
  }
});

test('Venn identifies the patrol before control, then keeps the last rush separate from Fletcher', () => {
  const d = new OrbitDialogue();
  const read = (step: Step, age: number) => d.read(sample(step, age), false);
  assert.match(read('emerge', 2).say, /You .*your people/);
  assert.match(read('emerge', 4).say, /Venn .*ship/);
  assert.match(read('pad', 0.15).say, /Dorset/);
  assert.match(read('siege', 0.2).say, /moving/);
  assert.match(read('siege', 10.3).say, /flanks/);
  assert.match(read('siege', 15.3).say, /Three Panthers/);
  assert.equal(read('siege', 19.5).note, null);
  assert.match(read('siege', 21.3).say, /Guns on the ring/);
  assert.equal(read('siege', 22.9).note, null);
  assert.match(read('strafe', 0.3).say, /Fletcher.*ring/);
  // From the cut ring on, the rules speak every line, as its beat comes round.
  for (const step of ['repair', 'chase', 'tank', 'axis'] as const) assert.equal(read(step, 0.1).note, null);
});

test('an interrupted recorder can be replayed deliberately at its final position without relinking', () => {
  for (const east of [false, true]) {
    const radio = new OrbitDialogue();
    const x = east ? 24.7 : -26,
      z = east ? 66 : 70;
    const site = { x, z, linked: true, radius: 3.5, progress: 1, alerted: true };
    const at = (age: number, offset = 0) => sample('survivors', age, 0, 0, { p: { x: x + offset, z }, sites: [site] });
    const joined = at(21);
    assert.equal(radio.read(joined, false).note, null);
    assert.equal(radio.replay({ ...joined, paused: true }), false);
    assert.equal(radio.replay({ ...joined, dead: true }), false);
    assert.equal(radio.replay({ ...joined, sites: [{ ...site, linked: false }] }), false);
    assert.equal(radio.replay(at(21, 3.5)), false);
    assert.ok(radio.replay(at(21, 3.49)));
    const initial = radio.read(at(21.1), false);
    assert.match(initial.say, east ? /Reyes.*East recorder/ : /Okafor.*West recorder/);
    assert.equal(radio.replay({ ...joined, note: initial.note }), false);
    assert.equal(radio.read(at(22, 12.1), false).note, null);
    assert.equal(radio.read(at(23), false).note, null);
    assert.ok(radio.replay(at(23)));
    assert.equal(radio.read(at(23.1), false).say, initial.say);
    assert.equal(radio.read(at(24), true).note, null);
    assert.equal(radio.read(at(25), false).note, null);
    assert.equal(radio.replay(at(25)), true);
    assert.equal(radio.read(at(26), false).say, initial.say);
    assert.equal(radio.read(at(32), false).note, null);
    assert.equal(radio.read(at(33), false).note, null);
    assert.equal(site.progress, 1);
  }
});

test('the last breaker’s call knows whether the center is already clear', () => {
  for (const hp of [0, 3]) {
    const heard = breakers(2, 50, () => ({ host: [{ hp }] }));
    assert.match(heard[3]!, hp ? /Clear the passage/ : /Take the center passage/);
  }
});

test('Fletcher uses the inner ring at the start of the call without restarting on movement', () => {
  const step = 'strafe';
  for (const x of [2.37, 2.38, 11]) {
    const d = new OrbitDialogue();
    const at = (age: number, xx: number) => d.read(sample(step, age, 0, 0, { p: { x: xx, z: -101 } }), false);
    const first = at(0.4, x);
    assert.match(first.say, x < 2.38 ? /Hold at the ring|I’ve got you/ : /back to the ring|Step in/);
    const moved = at(1, x < 2.38 ? 10 : 0);
    assert.equal(moved.say, '');
    assert.equal(moved.note?.text, first.note?.text);
  }
});

test('a wrist interruption does not revive the same tag when the room changes', () => {
  const d = new OrbitDialogue();
  const copy = { ...tag, born: 140, end: 144.6 };
  const here = sample('breach', 40, 1, 0, { note: copy });
  assert.ok(d.read(here, false).note?.tag);
  d.read({ ...here, t: 140.1, age: 40.1 }, true);
  const after = sample('survivors', 0, 1, 0, { note: copy, t: 140.2, p: { x: 0, z: 190 } });
  assert.equal(d.read(after, false).note, null);
});

test('the gallery warning reaches the caption and voice once, even across a wrist interruption', () => {
  const radio = new OrbitDialogue();
  const note = { who: 'Venn', text: 'Flicker! Sidestep when the line goes solid.', born: 107, end: 111, tag: null };
  const state = (age: number) =>
    sample('survivors', age, 0, 0, {
      p: { x: 8, z: 150 },
      host: [{ kind: 'husk', flicker: { state: 'listen' } }],
      note,
    });
  assert.equal(radio.read(state(6), false).note, null);
  const warning = radio.read(state(7), false);
  assert.deepEqual(warning.note, note);
  assert.equal(warning.say, 'Venn · ' + note.text);
  assert.equal(radio.read(state(8), true).note, null);
  assert.deepEqual(radio.read(state(9), false), { note, say: '' });
  assert.equal(radio.read(state(11), false).note, null);
  assert.match(radio.read(sample('survivors', 25), false).say, /Two recorders/);
});

test('visor receipts never open a channel or suppress another speaker, including practice and drills', () => {
  const visor = { ...call, who: 'Visor', text: 'Armor deflected the shot. Hit the amber shoulders.' };
  for (const profile of [{}, { drill: true }, { practice: true }]) {
    const radio = new OrbitDialogue();
    for (const step of ['boss', 'vault', 'breach', 'search'] as const) {
      const run = sample(step, 2, 0, 0, { profile, note: visor });
      assert.deepEqual(radio.read(run, false), { note: null, say: '' });
      assert.ok(originalCall(run, { kind: 'announce', text: 'Visor · ' + visor.text }));
    }
    assert.equal(radio.read(sample('boss', 2, 0, 0, { profile, note: call }), false).note?.who, 'Venn');
  }
  const d = new OrbitDialogue();
  const atWeld = sample('search', 2, 0, 0, { p: { x: 0, z: 311 }, rack: { broken: -1 } });
  const first = d.read(atWeld, false);
  assert.match(first.say, /weld/);
  assert.deepEqual(d.read({ ...atWeld, note: visor, t: 103, age: 3 }, false), { note: first.note, say: '' });
});
