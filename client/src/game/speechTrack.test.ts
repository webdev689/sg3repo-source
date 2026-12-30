import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { starfarerRecord } from '../../../shared/crew/starfarer.ts';
import { reading } from '../mission/crew/reading.ts';
import { radioMouth } from '../mission/crew/speech.ts';
import { commandRadio, OrbitDialogue } from '../mission/dialogue.ts';
import { captionAt } from '../platform/directions.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { MissionState } from '../rules/mission.ts';
import { SpeechTrack } from './speechTrack.ts';
import { fileOf, runAt, shellAt } from './shellForTests.ts';

function listen(keyRadio?: () => void) {
  const sent: Extract<ScoreCommand, { kind: 'blurb' }>[] = [];
  const track = new SpeechTrack((command) => sent.push(command), keyRadio);
  const dialogue = new OrbitDialogue();
  const read = (step: MissionState['step'], age: number, fields: object = {}, hidden = false) => {
    const run = { step, age, t: 100 + age, profile: {}, ...fields } as MissionState;
    const { note } = dialogue.read(run, hidden);
    track.follow({ ...run, note }, hidden);
  };
  return { sent, read };
}

test('the survey and descent deliver one voice per caption, including the silence between lines', () => {
  const { sent, read } = listen();
  for (const step of ['survey', 'descent'] as const) {
    let age = 0;
    for (let i = 0; i <= (step === 'survey' ? 1080 : 750); i++) {
      read(step, age);
      read(step, age);
      age += 1 / 60;
    }
  }
  const names = ['Iles', 'Reyes', 'Iles', 'Reyes', 'Iles', 'Okafor', 'Venn'];
  assert.deepEqual(
    sent.map(({ line }) => line?.speaker),
    names.flatMap((who) => [who, undefined]),
  );
  for (const { line, offset } of sent) {
    if (line) assert.equal(line.channel, 'radio');
    assert.ok(offset >= 0 && offset < 0.017);
  }
});

test('opening the wrist cuts a recorder without replaying stale dialogue', () => {
  const { sent, read } = listen();
  const site = { x: -14, linked: true };
  read('survivors', 6);
  read('survivors', 8, { sites: [site] });
  read('survivors', 9, { sites: [site] }, true);
  read('survivors', 10, { sites: [site] });
  read('survivors', 18, { sites: [site, { x: 15, linked: true }] });
  assert.deepEqual(
    sent.map(({ line }) => line?.speaker),
    ['Okafor', undefined, 'Reyes'],
  );
  for (const { line, offset } of sent) {
    if (line) assert.equal(line.channel, 'recording');
    assert.equal(offset, 0);
  }
});

test('rejoining or rewinding starts at the visible word, and instrument captions stay silent', () => {
  const { sent, read } = listen();
  read('radio', 6);
  read('radio', 5);
  for (const who of ['Visor', 'Sound']) read('boss', 1, { note: { who, text: 'Status', born: 100, end: 102 } });
  assert.deepEqual(
    sent.map(({ line, offset }) => [line?.speaker, line?.channel, offset]),
    [
      ['You', 'near', 1.25],
      ['You', 'near', 0.25],
      [undefined, undefined, 0],
    ],
  );
});

test('timed effect captions never start a second utterance', () => {
  const { sent, read } = listen();
  for (let frame = 0; frame < 380; frame++) read('descent', 3.35 + frame / 60);
  assert.equal(sent.length, 1);
  const hum = sent[0]!.line!;
  assert.equal(hum.script, '*hum* You hear that? Commander, we have.. *hum*');
  assert.equal(hum.text, '[Hum] You hear that? Commander, we have.. [Hum]');
  assert.equal(captionAt(hum.script, 'Four', hum.duration, 0.2), '[Hum]');
  assert.equal(captionAt(hum.script, 'Four', hum.duration, 2.3), 'You hear that? Commander, we have..');
  assert.equal(captionAt(hum.script, 'Four', hum.duration, 5), '[Hum]');
});

test('the two of them speak in person aboard, each line once, with mouths that open on it and close at its end', () => {
  for (const [step, seconds, heard] of [
    ['boarding', 42, ['Venn', 'Venn', 'You', 'Venn', 'Venn', 'You', 'Venn', 'Venn']],
    ['foundries', 30, ['You', 'Venn', 'You', 'Venn', 'You', 'Venn', 'You', 'Venn']],
    ['meeting', 8.5, ['You', 'Venn']],
  ] as const) {
    const { sent, read } = listen();
    for (let tick = 0; tick < seconds * 60; tick++) read(step, (tick + 0.23) / 60);
    const lines = sent.flatMap(({ line }) => line ?? []);
    assert.deepEqual(
      lines.map(({ speaker }) => speaker),
      heard,
    );
    assert.equal(sent.length, 2 * lines.length, 'each ends before the next begins');
    for (const { channel, script, text, duration } of lines) {
      assert.equal(channel, 'near');
      const shapes = Array.from({ length: 60 }, (_shape, i) =>
        radioMouth(script ?? text, duration, (i / 60) * duration),
      );
      assert.ok(shapes.some(Boolean));
      assert.equal(radioMouth(script ?? text, duration, duration - 0.001), 0);
    }
  }
});

test('the radio sends the pilot name with the unexpanded line for the page voice', () => {
  const { sent, read } = listen();
  read('radio', 1, { profile: { alias: 'Kestrel' } });
  assert.equal(sent[0]?.line?.script, '{call}, do you read? Search Four contact is lost.');
  assert.equal(sent[0]?.line?.alias, 'Kestrel');
});

test('Venn keys the radio at each real transmission, never over an answer, a resume or their talk aboard', () => {
  let keys = 0;
  const { read, sent } = listen(() => {
    keys += 1;
  });
  read('radio', 0.65);
  read('radio', 0.67);
  assert.equal(keys, 1);
  read('radio', 4.9);
  read('radio', 5.5);
  assert.equal(sent.at(-1)?.line?.speaker, 'You');
  assert.equal(keys, 1);
  read('radio', 7.49);
  read('radio', 7.5);
  assert.equal(keys, 2);
  read('radio', 8, {}, true);
  read('radio', 8.6);
  assert.equal(sent.at(-1)?.line?.speaker, 'Venn');
  read('boarding', 4);
  assert.equal(sent.at(-1)?.line?.speaker, 'Venn');
  assert.equal(keys, 2);
});

test('the wrist preserves live instructions at their real offset, without a second comm chirp', () => {
  for (const step of ['pad', 'breach', 'search'] as const) {
    let clicks = 0;
    const { sent, read } = listen(() => clicks++);
    const position = { x: 0, z: step === 'search' ? 359 : 0 };
    read(step, 40, { p: { x: 0, z: 430 }, sites: [] });
    const linked = step === 'search' ? [] : [{ x: 14, z: 0, linked: true }];
    const fields = { p: position, sites: linked };
    read(step, 50, fields);
    read(step, 50.3, fields, true);
    read(step, 50.9, fields);
    read(step, 51, fields);
    assert.deepEqual(
      sent.map((cue) => cue.line?.speaker),
      ['Venn', undefined, 'Venn'],
    );
    assert.ok(Math.abs(sent[2]!.offset - 0.9) < 1e-6);
    assert.equal(clicks, 1);
    read(step, 51.2, fields, true);
    read(step, 55, fields);
    assert.equal(sent.length, 4);
    assert.equal(sent.at(-1)?.line, null);
  }
});

test('the live channel and the deck speak one recruit name without leaking the previous officer or hull', () => {
  for (const step of ['radio', 'boarding'] as const) {
    const aboard = step === 'boarding';
    const intro = { seed: 83544, vessel: aboard ? 'Silent Horizon' : '', livery: 1, commander: aboard };
    const profile = fileOf({ intro, alias: 'Kestrel' });
    const age = aboard ? 24 : 1;
    const { shell, score, said, clear } = shellAt(step, { profile, age: age - 1, t: 8 });
    clear();
    const run = runAt(step, { profile, age, t: 9 });
    const old = 'Venn · Kestrel, this is Iron Vow.';
    for (let frame = 0; frame < 2; frame++) shell.stepped(run, [{ kind: 'announce', text: old }]);
    const captions = said.filter((entry) => entry.kind === 'announce');
    const lines = score.filter((entry) => entry.kind === 'blurb');
    assert.equal(captions.length, 1);
    assert.equal(lines.length, 1);
    const line = lines[0]!.line!;
    assert.equal(line.channel, aboard ? 'near' : 'radio');
    assert.equal(line.alias, 'Patch');
    assert.match(line.text, /Patch/);
    assert.doesNotMatch(line.text, /Venn|Kestrel|Iron Vow/);
    assert.equal(captions[0]!.text, 'Commander · ' + line.text);
  }
});

test('a room visor receipt reaches neither the HUD nor the speaker, pause transcript or screen reader', () => {
  const note = {
    who: 'Visor',
    text: 'Armor deflected the shot. Hit the amber shoulders.',
    born: 9,
    end: 11,
  };
  const event = { kind: 'announce' as const, text: 'Visor · ' + note.text };
  for (const flags of [{}, { practice: true }, { drill: true }] as const) {
    const profile = fileOf(flags);
    const { shell, score, said, clear } = shellAt('boss', { profile });
    clear();
    const incoming = runAt('boss', { profile, t: 9, age: 6, note });
    shell.stepped(incoming, [event]);
    assert.equal(incoming.note, note, 'the room record is read-only');
    assert.equal(shell.run?.note, null);
    assert.ok(!said.some((message) => message.kind === 'announce'));
    assert.ok(!score.some((message) => message.kind === 'blurb'));
    shell.togglePause();
    assert.doesNotMatch(JSON.stringify(said), /Visor|Armor deflected/);
  }
});

test('a new pilot at the same cue replaces the old voice even when the caption is identical', () => {
  const sent: Extract<ScoreCommand, { kind: 'blurb' }>[] = [];
  const track = new SpeechTrack((message) => sent.push(message));
  const note = { who: 'You', text: 'Copy.', born: 5, end: 8 };
  for (const seed of [711, 711, 712]) {
    const profile = fileOf({ intro: { seed, vessel: '', livery: 1, commander: false }, alias: 'Rain' });
    track.follow(runAt('radio', { t: 5.2, note, profile }), false);
  }
  assert.equal(sent.length, 2);
  assert.notEqual(sent[0]!.line!.identity, sent[1]!.line!.identity);
});

test('resuming an expedition call keeps the performance and receiver from its first audible tick', () => {
  const sent: Extract<ScoreCommand, { kind: 'blurb' }>[] = [];
  const track = new SpeechTrack((message) => sent.push(message));
  const cue = { who: 'Dispatch', channel: 'radio' as const, text: 'Stay together.', born: 5, end: 8 };
  const tick = (t: number, arriving: boolean) =>
    ({
      ...runAt('operation'),
      t,
      note: { ...cue },
      expedition: {
        exit: { phase: arriving ? 'arriving' : 'ready' },
        acoustics: arriving ? 'tunnel' : 'steel',
        returnLine: { strength: arriving ? 0 : 1 },
      },
    }) as unknown as MissionState;
  track.follow(tick(5, false), false);
  track.follow(tick(5.1, false), true);
  track.follow(tick(5.7, true), false);
  assert.equal(sent.length, 3);
  assert.equal(sent[1]!.line, null);
  assert.ok(Math.abs(sent[2]!.offset - 0.7) < 1e-6);
  assert.deepEqual(sent[2]!.line, sent[0]!.line);
  const moved = tick(5.8, true);
  const shown = track.caption(moved, moved.note)!;
  assert.equal(reading(moved, shown), sent[0]!.line);
  assert.notEqual(shown, moved.note);
  track.stop();
  track.follow(tick(5, true), false);
  assert.equal(sent.at(-1)!.line!.mood, 'aggressive');
});

test('an immediate wrist toggle never doubles the radio click, and invalid timestamps cut cleanly', () => {
  const sent: Extract<ScoreCommand, { kind: 'blurb' }>[] = [];
  let clicks = 0;
  const track = new SpeechTrack(
    (message) => sent.push(message),
    () => clicks++,
  );
  const note = { who: 'Venn', text: 'Copy.', born: 5, end: 7 };
  const run = runAt('radio', { t: 5, note });
  track.follow(run, false);
  track.follow({ ...run, note: null }, true);
  track.follow({ ...run, t: 5.03 }, false);
  assert.equal(clicks, 1);
  track.follow({ ...run, t: NaN }, false);
  track.follow({ ...run, note: { ...note, end: Infinity } }, false);
  assert.deepEqual(
    sent.map(({ line }) => line?.speaker),
    ['Venn', undefined, 'Venn', undefined],
  );
});

// Run time and Conquest time have different origins. The countdown belongs to Conquest.
function battle(t: number, event = 2, serial = 12, target = 2) {
  return runAt('operation', {
    t: 100 + t,
    age: t,
    conquest: {
      t,
      ours: 'Jovian',
      theirs: 'Crimson',
      won: null,
      outcome: null,
      armour: { falls: [], shells: [] },
      posts: [],
      friends: [],
      exit: { phase: 'locked' },
      theater: {
        x: 60,
        z: 0,
        event,
        serial,
        target,
        phase: 2,
        started: 8,
        ends: 33,
        groups: [],
        roles: [],
        damaged: 0,
      },
    } as unknown as NonNullable<MissionState['conquest']>,
  });
}

test('Conquest captions the radio once, yields to dispatch and resumes on the incident clock', () => {
  const { shell, score, said, clear } = shellAt('operation', battle(7.9, 0, 11));
  const visible = () => shell.run?.note;
  clear();
  shell.stepped(battle(8), [], true);
  assert.ok(!score.some((entry) => entry.kind === 'blurb'));
  assert.equal(visible(), null);
  shell.stepped(battle(8.25), []);
  const first = visible();
  assert.ok(first);
  assert.equal(first.who, 'Jovian command');
  assert.equal(first.text, 'Fleetfall C. Clear 30 m before impact');
  assert.equal(first.born, 108);
  shell.stepped(battle(8.5), []);
  assert.equal(visible(), first);
  const note = { who: 'Venn', text: 'Hold.', born: 109, end: 109.5 };
  shell.stepped({ ...battle(9), note }, []);
  assert.equal(visible()?.text, 'Hold.');
  shell.stepped({ ...battle(9.5), note }, []);
  assert.equal(visible()?.text, first.text);
  assert.equal(visible()?.born, first.born);
  shell.stepped(battle(10.78), []);
  assert.equal(visible(), null);
  assert.equal(said.filter((event) => event.kind === 'announce' && event.text.includes(first.text)).length, 1);
  const sent = score.filter((entry) => entry.kind === 'blurb');
  assert.deepEqual(
    sent.map(({ line, offset }) => [line?.speaker, offset]),
    [
      ['Jovian command', 0.25],
      ['Venn', 0],
      ['Jovian command', 1.5],
      [undefined, 0],
    ],
  );
  assert.equal(sent[0]?.line?.text, first.text);
  assert.equal(sent[0]?.line?.take, 12);
  assert.equal(sent[0]?.line?.identity, 'Jovian command');
  assert.deepEqual(sent[0]?.line, sent[2]?.line);
});

test('all eight Conquest incidents share one visible transcript with the radio, including after a wrist interruption', () => {
  for (let event = 1; event <= 8; event++) {
    const dialogue = new OrbitDialogue();
    const initial = battle(8.1, event);
    const { note, say } = dialogue.read(initial, false);
    assert.ok(note?.command);
    assert.equal(note.command.serial, 12);
    assert.equal(note.channel, 'radio');
    assert.equal(note.who, event === 1 || event === 3 ? 'Jovian patrol' : 'Jovian command');
    assert.equal(say, note.who + ' · ' + note.text);
    assert.equal(reading(initial, note)?.text, note.text);
    assert.deepEqual(dialogue.read(battle(8.2, event), true), { note: null, say: '' });
    const resumed = dialogue.read(battle(8.3, event), false);
    assert.equal(resumed.say, '');
    assert.equal(resumed.note?.text, note.text);
    assert.equal(dialogue.read(battle(event === 5 ? 9.15 : 10.78, event), false).note, null);
  }
});

function orderAt(...args: Parameters<typeof battle>) {
  const run = battle(...args);
  return { ...run, note: commandRadio(run) };
}

test('new orders replace the previous take while the same order survives a pause, seat change and wrist interruption', () => {
  const sent: Extract<ScoreCommand, { kind: 'blurb' }>[] = [];
  const track = new SpeechTrack((message) => sent.push(message));
  const company = { seat: 0, names: ['Rain', 'Ash'], owners: [0, 1], level: 2 };
  const order = { ...orderAt(8, 1), company };
  track.follow(order, false);
  track.follow({ ...order, paused: true }, false);
  const moved = { ...orderAt(8.25, 1), company: { ...company, seat: 1 }, profile: fileOf({ alias: 'Ash' }) };
  track.follow(moved, false);
  track.follow(orderAt(8.4, 1), true);
  track.follow(orderAt(8.5, 1), false);
  track.follow(orderAt(8.6, 1, 13), false);
  const won = battle(8.7, 1, 13);
  const over = { ...won, conquest: { ...won.conquest!, won: 8.7 } };
  track.follow({ ...over, note: commandRadio(over) }, false);
  assert.deepEqual(
    sent.map(({ line }) => line?.take),
    [12, undefined, 12, 13, undefined],
  );
  assert.equal(sent[0]?.line?.speaker, 'Jovian patrol');
  assert.equal(sent[0]?.line?.mood, 'panicked');
  assert.equal(sent[2]?.line, sent[0]?.line);
  assert.equal(sent[2]?.offset, 0.5);
});

test('Blackout uses its short transmission, and malformed or expired theater events never speak', () => {
  const sent: Extract<ScoreCommand, { kind: 'blurb' }>[] = [];
  const track = new SpeechTrack((message) => sent.push(message));
  for (const run of [battle(7.99), battle(8, 99), battle(8, 2, 12, 99), battle(8, 5), battle(9.15, 5), battle(10.78)])
    track.follow({ ...run, note: commandRadio(run) }, false);
  assert.equal(sent.length, 2);
  assert.equal(sent[0]?.line?.text, 'Blackout. Power down. Artillery is out');
  assert.equal(sent[1]?.line, null);
});

test('command clears active squad chatter and consumes suppressed reactions without reserving the whole countdown', () => {
  const pilot = starfarerRecord(openingRecruit('Vale', { seed: 41, points: 0 }), 'Vale')!;
  const sample = (t: number, reserve: number) => ({
    ...battle(t),
    profile: fileOf({ pilot }),
    squad: {
      me: 0,
      mates: [],
      charges: 2,
      given: 2,
      out: false,
      fall: null,
      hot: false,
      pointed: null,
      said: null,
      aid: null,
    },
    armory: { reserve, rounds: 20, foundry: 'Crimson', weapon: 'test', capacity: 400 } as NonNullable<
      MissionState['armory']
    >,
  });
  const dialogue = new OrbitDialogue();
  dialogue.read(sample(7.8, 41), false);
  assert.ok(dialogue.read(sample(7.9, 40), false).note?.voice);
  assert.equal(dialogue.read(sample(8, 39), false).note?.command?.serial, 12);
  const blocked = new OrbitDialogue();
  blocked.read(sample(7.9, 41), false);
  const order = blocked.read(sample(8, 40), false);
  assert.equal(order.note?.command?.serial, 12);
  for (let n = 1; n <= 5; n++) {
    const tick = blocked.read(sample(8 + n / 2, 40), false);
    assert.equal(tick.note?.text, order.note?.text);
    assert.equal(tick.say, '');
  }
  assert.equal(blocked.read(sample(11, 40), false).note, null);
  assert.equal(blocked.read(sample(11.1, 0), false).note?.text, 'I’m out of ammo!');
});
