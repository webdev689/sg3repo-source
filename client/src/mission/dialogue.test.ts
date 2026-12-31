import assert from 'node:assert/strict';
import { test } from 'node:test';
import { body, given } from '../../../shared/rustForTests.ts';
import type { MissionState, Step } from '../rules/mission.ts';
import { reels } from '../platform/introStage.ts';
import { captionAt, desired, timeline } from '../platform/directions.ts';
import { reading } from './crew/reading.ts';
import { breakerTalk, OrbitDialogue, originalCall } from './dialogue.ts';

const sample = (step: Step, age: number, sites = 0, extra: object = {}): MissionState =>
  ({
    step,
    age,
    t: 100 + age,
    paused: false,
    dead: false,
    note: null,
    profile: { alias: 'R'.repeat(18) },
    p: { x: 0, z: step === 'search' ? 430 : step === 'breach' ? 294 : step === 'survivors' ? 90 : -101 },
    sites: [-26, 26].map((x, i) => ({ x, z: 70, linked: Boolean(sites & (1 << i)) })),
    ...extra,
  }) as unknown as MissionState;
const call = { who: 'Venn', text: 'Old radio', born: 100, end: 106.5 };

test('the pilot and the commander each get their own name on the same deck voice and caption clock', () => {
  const profile = { intro: { seed: 83544, vessel: 'Silent Horizon', livery: 1, commander: true }, alias: 'Kestrel_04' };
  const dialogue = new OrbitDialogue();
  for (const [age, name] of [
    [24, 'Patch'],
    [40, profile.alias],
  ] as const) {
    const run = sample('boarding', age, 0, { profile });
    const { note, say } = dialogue.read(run, false);
    assert.ok(note);
    const line = reading(run, note);
    assert.ok(line?.script && line.alias);
    assert.equal(line.speaker, 'Venn');
    assert.equal(line.channel, 'near');
    assert.equal(line.alias, name);
    assert.equal(say, 'Commander · ' + line.text);
    assert.equal(captionAt(line.script, line.alias, line.duration, run.t - note.born), note.text);
    const names = timeline(line.script, line.alias, line.duration).filter((part) => part.kind === 'name');
    assert.deepEqual(
      names.map((part) => part.text),
      [name],
    );
  }
});

test('the vault and the archive use audible voices while the two recordings keep their own delivery', () => {
  const dialogue = new OrbitDialogue();
  const at = (run: MissionState) => {
    const { note } = dialogue.read(run, false);
    assert.ok(note);
    const line = reading(run, note);
    assert.ok(line);
    return [line.speaker, line.channel, line.mood];
  };
  dialogue.read(sample('survivors', 1), false);
  assert.deepEqual(at(sample('survivors', 2, 1, { p: { x: -26, z: 70 } })), ['Okafor', 'recording', 'nervous']);
  assert.deepEqual(at(sample('survivors', 9, 3, { p: { x: 26, z: 70 } })), ['Reyes', 'recording', 'panicked']);
  assert.deepEqual(at(sample('vault', 1.4, 0, { note: call })), ['Venn', 'radio', 'nervous']);
});

test('the first sighting, fence warning and Meerkat instructions follow the speaker’s situation', () => {
  const dialogue = new OrbitDialogue();
  const mood = (run: MissionState) => {
    const { note } = dialogue.read(run, false);
    assert.ok(note);
    return reading(run, note)?.mood;
  };
  assert.equal(mood(sample('survey', 2)), 'relaxed');
  assert.equal(mood(sample('survey', 11)), 'nervous');
  const warning = { ...call, who: 'Moss', text: 'Dorset on the north fence! Get this thing running.' };
  assert.equal(mood(sample('repair', 2, 0, { note: warning })), 'aggressive');
  assert.equal(mood(sample('tank', 2, 0, { note: { ...call, text: 'Wait for it to fire.' } })), 'relaxed');
  const opening = { ...warning, text: 'Breech open! Hit it now!' };
  assert.equal(mood(sample('tank', 3, 0, { note: opening })), 'aggressive');
});

test('the Axis cast speaks through the evacuation and Venn’s last two calls break up in static', () => {
  const dialogue = new OrbitDialogue();
  const calls = given('finale.rs', 'AXIS').matchAll(/\(([\d.]+), ([\d.]+), "([^"]+)", "([^"]+)"\)/g);
  const heard = [];
  for (const [, start, length, who, text] of calls) {
    const born = 100 + Number(start);
    const run = sample('axis', Number(start) + 0.01, 0, { note: { who, text, born, end: born + Number(length) } });
    const { note, say } = dialogue.read(run, false);
    assert.ok(note);
    const line = reading(run, note);
    assert.ok(line);
    assert.equal(say, line.speaker + ' · ' + line.text);
    if (line.script) {
      assert.equal(line.text, '[Radio static] team? [Radio static] report');
      assert.deepEqual(
        timeline(line.script, 'Four', line.duration).map((part) => part.kind),
        ['fx', 'speech', 'fx', 'speech'],
      );
    }
    heard.push([line.speaker, line.channel, line.script ? 'broken' : line.mood]);
  }
  assert.deepEqual(heard, [
    ['Kovac', 'near', 'exhausted'],
    ['Venn', 'radio', 'nervous'],
    ['Adair', 'near', 'exhausted'],
    ['Venn', 'radio', 'nervous'],
    ['Moss', 'near', 'nervous'],
    ['Kovac', 'near', 'panicked'],
    ['Venn', 'radio', 'broken'],
    ['Venn', 'radio', 'broken'],
  ]);
});

test('flyover, descent and radio each advance once on the mission clock, with the callsign intact', () => {
  const radio = new OrbitDialogue();
  for (const [step, length, parts] of [
    ['survey', 18, ['Iles', 'Reyes', 'Iles', 'Reyes']],
    ['descent', 12.5, ['Iles', 'Okafor', 'Venn']],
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
  assert.equal(radio.read(sample('search', 1, 0, { note: call }), false).note, null);
  assert.equal(radio.read(sample('breach', 1, 0, { dead: true }), false).note, null);
  const drill = sample('throw', 1, 0, { profile: { drill: true }, note: call });
  assert.deepEqual(radio.read(drill, false), { note: call, say: '' });
  assert.equal(originalCall(drill, { kind: 'announce', text: 'Venn · Old radio' }), false);
});

test('every player hears the same talk aboard, whatever they did below, inside its film', () => {
  const intro = { seed: 1, livery: 0, vessel: '', commander: false };
  const talk = (step: Step, extra: object) => {
    const radio = new OrbitDialogue(),
      said = [];
    for (let f = 0; f < reels[step]! * 60; f++) {
      const run = sample(step, f / 60, 0, { profile: { alias: 'Kestrel_04', intro, ...extra } });
      const { note, say } = radio.read(run, false);
      if (say) said.push([note!.who, note!.text] as const);
      if (note) assert.ok(note.end - 100 <= reels[step]!);
    }
    return said;
  };
  for (const [step, lines] of [
    ['boarding', 8],
    ['foundries', 8],
    ['meeting', 2],
  ] as const) {
    const words = talk(step, {});
    assert.equal(words.length, lines);
    assert.deepEqual(talk(step, { intro: { ...intro, kills: 40 } }), words);
  }
  // The commander speaks before anyone, names every one who was lost, and themselves last.
  const [first, ...rest] = talk('boarding', {});
  assert.equal(first![0], 'Venn');
  for (const name of ['Iles', 'Okafor', 'Reyes', 'Hale', 'Kovac', 'Adair', 'Moss']) assert.ok(first![1].includes(name));
  assert.deepEqual(rest.at(-1), ['Venn', 'I’m Kestrel_04.']);
});

test('both of Fletcher’s lines play in order, wherever the player stands', () => {
  for (const z of [-101, -140]) {
    const radio = new OrbitDialogue(),
      said = [];
    for (let age = 0; age < 6.3; age += 0.05) {
      const { note, say } = radio.read(sample('strafe', age, 0, { p: { x: 0, z } }), false);
      if (say) said.push(note!.text);
    }
    assert.deepEqual(said, ['Fletcher inbound!', 'That’ll keep them down.']);
  }
});

test('site links select the recordings in both orders', () => {
  for (const first of [1, 2]) {
    const radio = new OrbitDialogue();
    assert.doesNotMatch(radio.read(sample('survivors', 1), false).say, /Iles/);
    const west = { p: { x: -26, z: 70 } };
    const east = { p: { x: 26, z: 70 } };
    const loc = first === 1 ? west : east;
    const link = sample('survivors', 9, first, loc);
    assert.equal(radio.read(link, true).note, null);
    assert.equal(radio.read({ ...link, paused: true }, false).note, null);
    const a = radio.read(sample('survivors', 11, first, loc), false);
    assert.match(a.say, first === 1 ? /Playback.*West recorder.*empty/ : /Playback.*East recorder.*rookie/);
    assert.equal(radio.read(sample('survivors', 14, first, loc), false).say, '');
    assert.equal(radio.read(sample('survivors', 18, first, loc), false).note, null);
    const b = radio.read(sample('survivors', 22, 3, first === 2 ? west : east), false);
    assert.match(b.say, first === 2 ? /West recorder.*empty/ : /East recorder.*rookie/);
    assert.equal(radio.read(sample('survivors', 1, 0, { p: { x: 0, z: 175 } }), false).note?.who, 'You');
  }
});

test('a stale recorder cannot start after leaving the site, or at a body', () => {
  const radio = new OrbitDialogue();
  const by = (age: number, x: number, z: number) => sample('survivors', age, 1, { p: { x, z } });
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
});

test('relay calls respect the first side, completion and reload', () => {
  for (const first of [1, 2]) {
    const radio = new OrbitDialogue();
    radio.read(sample('pad', 1), false);
    assert.match(radio.read(sample('pad', 10, first), false).say, /One down/);
    assert.match(radio.read(sample('pad', 24, 3), false).say, /transmat prepped/);
    assert.equal(new OrbitDialogue().read(sample('pad', 25, 3), false).say, '');
  }
});

/** What the radio says from the first breaker on, with the second reset at `second` seconds. */
const breakers = (first: number, second: number, extra: (age: number) => object = () => ({}), wrist = [0, 0]) => {
  const radio = new OrbitDialogue();
  const heard: string[] = [];
  for (let age = 15; age < 60; age += 0.05) {
    const linked = age < 20 ? 0 : age < second ? first : 3;
    const { say } = radio.read(sample('breach', age, linked, extra(age)), age >= wrist[0]! && age < wrist[1]!);
    if (say) heard.push(say.replace('Venn · ', ''));
  }
  return heard;
};

test('every player hears the whole breaker talk in order, whichever breaker is first', () => {
  const talk = breakerTalk.map(([, , text]) => text);
  assert.equal(talk.length, 2);
  for (const first of [1, 2])
    for (const second of [50, 28, 20.1]) {
      const heard = breakers(first, second);
      assert.deepEqual(heard.slice(0, 2), talk, `${first} then ${second}`);
      assert.deepEqual(heard.slice(2), [
        'Clear the way and keep moving.',
        'Got some movement coming from deeper inside.',
      ]);
    }
  assert.equal(new OrbitDialogue().read(sample('breach', 25, 1), false).say, '');
});

test('the breaker talk waits out the wrist and a body, then goes on with its next line', () => {
  const [one, two] = breakerTalk.map(([, , text]) => text);
  assert.deepEqual(breakers(1, 50, undefined, [22, 32]).slice(0, 2), [one, two]);
  const heard = breakers(1, 50, (age) => (age >= 22 && age < 26.6 ? { p: { x: 10.1, z: 238 } } : {}));
  assert.deepEqual(heard.slice(0, 2), [one, two]);
});

test('Venn sends for help before the relay order and yields to a quick first link', () => {
  const radio = new OrbitDialogue();
  const at = (age: number, links = 0) => radio.read(sample('pad', age, links), false);
  assert.match(at(0.1).say, /Venn · I have reinforcements/);
  assert.equal(at(0.25).say, '');
  assert.equal(at(2.9).note, null);
  assert.match(at(3.1).say, /ground relays/);
  assert.equal(at(6.71).note, null);
  assert.match(at(0.2).say, /reinforcements/);
  assert.match(at(2.6, 1).say, /One down/);
  assert.equal(at(3.1, 1).say, '');
  assert.equal(at(6.8, 1).note, null);
});

test('arming, disarming, delivery and boss alerts follow the room', () => {
  const radio = new OrbitDialogue();
  const arm = (age: number, selected: number) =>
    radio.read(sample('throw', age, 0, { note: call, support: { selected } }), false);
  assert.match(arm(0, 0).say, /Venn · Old radio/);
  assert.equal(arm(1, 1).note, null);
  assert.equal(arm(2, 0).note!.text, call.text);
  assert.equal(radio.read(sample('inbound', 0.65), false).note, null);
  assert.match(radio.read(sample('inbound', 0.67), false).say, /You · Beacon away/);
  assert.equal(radio.read(sample('heavy', 1), false).note, null);
  assert.match(radio.read(sample('heavy', 2.3), false).say, /Grab/);
  assert.equal(radio.read(sample('vault', 0.5, 0, { note: call }), false).note, null);
  assert.match(radio.read(sample('vault', 1.4, 0, { note: call }), false).say, /Venn · Old radio/);
  assert.equal(radio.read(sample('vault', 2.8, 0, { note: call }), false).note, null);
  assert.match(radio.read(sample('boss', 2, 0, { note: call }), false).say, /Venn · Old radio/);
});

test('old dialogue is filtered from spoken announcements, other events stay intact', () => {
  const run = sample('radio', 5);
  for (const who of ['Sound', 'Venn', 'Visor'])
    assert.equal(originalCall(run, { kind: 'announce', text: who + ' · Words.' }), true);
  assert.equal(originalCall(run, { kind: 'announce', text: 'Seal opened.' }), false);
  const legacy = { kind: 'fx' as const, name: 'comm', pan: 0, voice: 'comm' };
  assert.equal(originalCall(run, legacy), true);
  assert.equal(originalCall(run, { ...legacy, name: 'dorsetShot' }), false);
  assert.equal(originalCall(sample('pad', 3, 0, { profile: { practice: true } }), legacy), false);
});

test('the caller waits for the vents, answers the knocking and names the Lattice only after the lock fails', () => {
  const radio = new OrbitDialogue();
  const at = (age: number) => radio.read(sample('breach', age), false);
  assert.equal(at(2.79).note, null);
  assert.match(at(2.8).say, /Skitterlings/);
  assert.equal(at(2.8).say, '');
  assert.equal(at(5.55).note, null);
  assert.match(at(6.6).say, /You · Boss, we might/);
  assert.match(at(8.2).say, /distance/);
  assert.equal(at(9.28).note, null);
  assert.match(at(9.7).say, /infested with Lattice/);
  assert.equal(at(13.5).note, null);
  assert.equal(at(90).note, null);
  assert.match(radio.read(sample('breach', 92, 0, { p: { x: -7, z: 217 } }), false).say, /breakers/);
  assert.equal(at(1).note, null);
  assert.match(at(2.81).say, /Skitterlings/);
});

test('waiting in place, sprinting and doubling back cannot start a distant instruction', () => {
  const d = new OrbitDialogue();
  const at = (age: number, z: number, furthestZ = z) =>
    d.read(sample('search', age, 0, { p: { x: 0, z }, furthestZ, rack: { broken: -1 } }), false);
  assert.equal(at(100, 430).note, null);
  assert.match(at(110, 402).say, /Do you copy/);
  assert.equal(at(115, 412, 402).note, null);
  assert.equal(at(119, 402).note, null);
  assert.match(at(129, 356).say, /Still nothing/);
  assert.equal(at(199, 316).note, null);
  assert.match(at(200, 311).say, /Use a grenade/);
  assert.equal(at(201, 330, 311).note, null);
  assert.equal(at(210, 311).note, null);
  assert.equal(at(5, 316).note, null);
  assert.match(at(6, 310).say, /Use a grenade/);
  const joined = new OrbitDialogue();
  assert.equal(joined.read(sample('survivors', 120, 0, { p: { x: 0, z: 190 }, furthestZ: 190 }), false).note, null);
  assert.match(
    joined.read(sample('survivors', 150, 0, { p: { x: 0, z: 175 }, furthestZ: 175 }), false).say,
    /capturing them/,
  );
});

// What is said on one unbroken walk from `from` to `to`, at `pace` metres a second.
function walked(step: Step, from: number, to: number, pace: number, sites = 0, extra: object = {}): string[] {
  const d = new OrbitDialogue();
  const said: string[] = [];
  for (let age = 60; from - (age - 60) * pace > to; age += 0.05) {
    const z = from - (age - 60) * pace;
    const { note } = d.read(sample(step, age, sites, { p: { x: 0, z }, furthestZ: z, ...extra }), false);
    if (note && said.at(-1) !== note.text) said.push(note.text);
  }
  return said;
}

test('the long walk is spoken once each way through it, and a sprint never talks over the hatch or the breakers', () => {
  const rack = { rack: { broken: -1 } };
  for (const pace of [3.95, 6.25]) {
    assert.deepEqual(
      walked('search', 429, 304, pace, 0, rack).map((line) => line.split(' ').slice(0, 3).join(' ')),
      ['Iles? Do you', 'Still nothing. Stay', 'What happened here?', 'Your guess is', 'Use a grenade'],
      `${pace}`,
    );
    const pumps = walked('breach', 276, 200, pace);
    assert.deepEqual(pumps.slice(0, 2), ['They marked the way. They must be nearby.', 'Then stay on it.'], `${pace}`);
    assert.match(pumps.at(-1)!, /breakers/);
    assert.deepEqual(walked('survivors', 188, 70, pace), ['Seems like they were capturing them? Studying them?']);
    const lamps = walked('survivors', 60, -34, pace, 3);
    assert.deepEqual(
      lamps.slice(0, 2),
      ['What are the Lattice?', 'Transformed abominations. The Axis turns every living thing into it’s own creation.'],
      `${pace}`,
    );
    assert.match(lamps.at(-1)!, /up ahead/);
  }
});

test('the last warning before the vault waits until both copies are safe and the last body is behind you', () => {
  const d = new OrbitDialogue();
  const at = (age: number, z: number, linked: number) =>
    d.read(sample('survivors', age, linked, { p: { x: -17, z }, furthestZ: z }), false);
  assert.equal(at(1, -16, 1).note, null);
  assert.equal(at(2, 9, 3).note, null);
  assert.match(at(10, -17, 3).say, /up ahead/);
  assert.equal(at(15, -25, 3).note, null);
  assert.equal(at(20, -16, 3).note, null);
});

test('a visor receipt from the seal does not suppress the next breaker call', () => {
  const d = new OrbitDialogue();
  d.read(sample('breach', 55, 0, { p: { x: -26, z: 196 } }), false);
  const feedback = { ...call, who: 'Visor', text: 'Pressure seal open.', born: 155, end: 158 };
  const linked = sample('breach', 56, 1, { p: { x: -26, z: 196 }, note: feedback });
  assert.equal(d.read(linked, false).say, 'Venn · ' + breakerTalk[0]![2]);
  assert.equal(d.read({ ...linked, age: 56.5, t: 156.5 }, false).note?.who, 'Venn');
});

test('crossing the bay sideways ends a recorder just like leaving down the passage', () => {
  const radio = new OrbitDialogue();
  const at = (age: number, x: number) => radio.read(sample('survivors', age, 1, { p: { x, z: 70 } }), false);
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
test('the wrist rejoins an ongoing warning without announcing it twice or starting a clipped tail', () => {
  const d = new OrbitDialogue();
  const read = (age: number, wrist = false) => d.read(sample('pad', age), wrist);
  const first = read(0.4);
  assert.match(first.say, /reinforcements/);
  assert.equal(read(0.5, true).note, null);
  const returned = read(1.51);
  assert.equal(returned.note?.text, first.note?.text);
  assert.equal(returned.say, '');
  assert.match(read(3.14).say, /ground relays/);
  read(4.5, true);
  assert.deepEqual(read(6.62), { note: null, say: '' });
  assert.match(read(0.2).say, /reinforcements/);
});

test('the call to prep the transmat waits for the last guard', () => {
  for (const side of [1, 2]) {
    const dialogue = new OrbitDialogue();
    const at = (age: number, linked: number, hp: number, hidden = false) =>
      dialogue.read(sample('pad', age, linked, { host: [{ hp, t: -1, kind: 'soldier' }] }), hidden);
    at(0, 0, 3);
    assert.match(at(12, side, 3).say, /One down/);
    const joined = at(26, 3, 3);
    assert.match(joined.say, /remaining Dorset/);
    assert.doesNotMatch(joined.say, /transmat/);
    assert.equal(at(29, 3, 2).say, '');
    assert.equal(at(30, 3, 0, true).note, null);
    assert.match(at(31, 3, 0).say, /Yard’s clear.*transmat/);
    assert.equal(at(31.2, 3, 0).say, '');
    assert.equal(at(41, 3, 0).note, null);
    at(0, 0, 3);
    assert.match(at(15, 3, 0).say, /transmat prepped/);
    assert.equal(at(16, 3, 0).say, '');
  }
});

test('Venn identifies the patrol before control, then keeps the last rush separate from Fletcher', () => {
  const d = new OrbitDialogue();
  const read = (step: Step, age: number) => d.read(sample(step, age), false);
  assert.match(read('emerge', 2).say, /You .*those ours/);
  assert.match(read('emerge', 4).say, /Venn .*Dorset/);
  assert.match(read('siege', 0.2).say, /Hold your ground/);
  assert.match(read('siege', 10.3).say, /support incoming/);
  assert.match(read('siege', 15.3).say, /Dorset Panthers/);
  assert.equal(read('siege', 19.5).note, null);
  assert.match(read('siege', 21.3).say, /too many of them/i);
  assert.equal(read('siege', 22.9).note, null);
  assert.match(read('strafe', 0.3).say, /Fletcher/);
  // From the cut ring on, the rules speak every line, as its beat comes round.
  for (const step of ['repair', 'chase', 'tank', 'axis'] as const) assert.equal(read(step, 0.1).note, null);
});

test('an interrupted recorder can be replayed deliberately at its final position without relinking', () => {
  for (const east of [false, true]) {
    const radio = new OrbitDialogue();
    const x = east ? 24.7 : -26,
      z = east ? 66 : 70;
    const site = { x, z, linked: true, radius: 3.5, progress: 1, alerted: true };
    const at = (age: number, offset = 0) => sample('survivors', age, 0, { p: { x: x + offset, z }, sites: [site] });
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

test('the gallery warning reaches the caption and voice once, even across a wrist interruption', () => {
  const radio = new OrbitDialogue();
  const note = { who: 'Venn', text: 'Flicker up ahead. Watch where that beam stops.', born: 107, end: 111 };
  assert.ok(body('specimen.rs', 'specimen_contact').includes(note.text));
  const state = (age: number) =>
    sample('survivors', age, 0, {
      p: { x: 8, z: 150 },
      host: [{ kind: 'husk', hp: 4, t: 2, flicker: { state: 'listen' } }],
      note,
    });
  assert.equal(radio.read(state(6), false).note, null);
  const warning = radio.read(state(7), false);
  assert.deepEqual(warning.note, note);
  assert.equal(warning.say, 'Venn · ' + note.text);
  assert.equal(radio.read(state(8), true).note, null);
  assert.deepEqual(radio.read(state(9), false), { note, say: '' });
  assert.equal(radio.read(state(11), false).note, null);
  assert.match(radio.read(sample('breach', 25, 0, { p: { x: 0, z: 268 } }), false).say, /marked the way/);
});

const roofCall = 'Shrike overhead! Shoot while it charges or keep moving.';
const wing = { kind: 'skitter', hp: 3, t: 0, shrike: { phase: 'cruise' } };

test('walking and sprinting leave a breath before the cargo hits, then a single call before the vault', () => {
  assert.ok(body('specimen.rs', 'ossuary_contact').includes(roofCall));
  for (const pace of [3.95, 6.25]) {
    const radio = new OrbitDialogue();
    const lines: NonNullable<MissionState['note']>[] = [];
    // From the archive's gate, which holds the pilot until both recorders are found.
    const impact = 100 + (62.35 - 21) / pace + 0.74;
    for (let age = 0; age < 96 / pace; age += 0.05) {
      const z = 62.35 - age * pace;
      const host = 100 + age >= impact && z > -6 ? [wing] : [];
      const note = host.length ? { who: 'Venn', text: roofCall, born: impact, end: impact + 3.2 } : null;
      const run = sample('survivors', age, 3, { p: { x: -17, z }, furthestZ: z, host, note });
      const line = radio.read(run, false);
      if (!line.say || !line.note) continue;
      if (line.note.text === roofCall) assert.equal(reading(run, line.note)?.channel, 'radio');
      lines.push(line.note);
    }
    assert.equal(lines.length, 4);
    assert.match(lines[0]!.text, /What are the Lattice/);
    assert.match(lines[1]!.text, /Axis/);
    assert.ok(lines[1]!.end < impact - 0.3);
    for (const { text, born, end } of lines.slice(0, 2)) assert.ok(end - born >= desired(text, 'Four') - 0.01, text);
    assert.equal(lines[2]!.text, roofCall);
    assert.match(lines[3]!.text, /up ahead/);
  }
});

test('the roof warning cuts a late reply and ends on a kill, bypass, or death without reviving the reply', () => {
  for (const change of [{ host: [{ ...wing, hp: 0 }] }, { host: [] }, { dead: true }]) {
    const radio = new OrbitDialogue();
    const note = { who: 'Venn', text: roofCall, born: 107, end: 110.2 };
    const at = (age: number, more = {}) =>
      sample('survivors', age, 3, { p: { x: -17, z: 15 }, host: [wing], note, ...more });
    assert.match(radio.read(at(6, { p: { x: 0, z: 47 }, host: [] }), false).say, /Axis/);
    assert.equal(radio.read(at(7), false).say, 'Venn · ' + roofCall);
    assert.equal(radio.read(at(7.2), true).note, null);
    assert.deepEqual(radio.read(at(7.3), false), { note, say: '' });
    assert.equal(radio.read(at(7.5, change), false).note, null);
  }
});

test('visor receipts never open a channel or suppress another speaker, including practice and drills', () => {
  const visor = { ...call, who: 'Visor', text: 'Armor deflected the shot. Hit the amber shoulders.' };
  for (const profile of [{}, { drill: true }, { practice: true }]) {
    const radio = new OrbitDialogue();
    for (const step of ['boss', 'vault', 'breach', 'search'] as const) {
      const run = sample(step, 2, 0, { profile, note: visor });
      assert.deepEqual(radio.read(run, false), { note: null, say: '' });
      assert.ok(originalCall(run, { kind: 'announce', text: 'Visor · ' + visor.text }));
    }
    assert.equal(radio.read(sample('boss', 2, 0, { profile, note: call }), false).note?.who, 'Venn');
  }
  const d = new OrbitDialogue();
  const atWeld = sample('search', 2, 0, { p: { x: 0, z: 311 }, rack: { broken: -1 } });
  const first = d.read(atWeld, false);
  assert.match(first.say, /Use a grenade/);
  assert.deepEqual(d.read({ ...atWeld, note: visor, t: 103, age: 3 }, false), { note: first.note, say: '' });
});
