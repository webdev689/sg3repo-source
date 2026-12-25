import assert from 'node:assert/strict';
import { test } from 'node:test';
import { radioMouth } from '../mission/crew/speech.ts';
import { OrbitDialogue, tagLines } from '../mission/dialogue.ts';
import { caption, captionAt } from '../platform/directions.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { MissionState } from '../rules/mission.ts';
import { recordingLog } from './menuState.ts';
import { SpeechTrack } from './speechTrack.ts';
import { fileOf, runAt, shellAt } from './shellForTests.ts';

function listen(keyRadio?: () => void) {
  const sent: Extract<ScoreCommand, { kind: 'blurb' }>[] = [];
  const track = new SpeechTrack((command) => sent.push(command), keyRadio);
  const dialogue = new OrbitDialogue();
  const read = (step: MissionState['step'], age: number, fields: object = {}, hidden = false) => {
    const run = { step, age, t: 100 + age, profile: { tags: 0 }, ...fields } as MissionState;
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

test('tags keep one voice across rooms and all three have their own recording', () => {
  const { sent, read } = listen();
  for (const [i, who] of ['N. ILES', 'S. OKAFOR', 'A. REYES'].entries()) {
    const born = 110 + 8 * i;
    const note = { who, text: 'earlier line', tag: i + 1, born, end: born + 4.6 };
    read('breach', 10, { note, t: born });
    read('survivors', 0, { note, t: born + 0.8 });
  }
  assert.deepEqual(
    sent.map(({ line }) => [line?.speaker, line?.channel, line?.text]),
    ['Iles', 'Okafor', 'Reyes'].map((name, i) => [name, 'recording', caption(tagLines[i]!)]),
  );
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
  for (const who of ['Visor', 'Sound'])
    read('boss', 1, { note: { who, text: 'Status', born: 100, end: 102, tag: null } });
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
  assert.equal(hum.script, '*hum* You hear that? Commander, we have.. *screeching and hum*');
  assert.equal(hum.text, '[Hum] You hear that? Commander, we have.. [Screech · Hum]');
  assert.equal(captionAt(hum.script, 'Four', hum.duration, 0.2), '[Hum]');
  assert.equal(captionAt(hum.script, 'Four', hum.duration, 2.3), 'You hear that? Commander, we have..');
  assert.equal(captionAt(hum.script, 'Four', hum.duration, 5), '[Screech · Hum]');
  const note = { who: 'A. REYES', text: 'old', born: 110, end: 114.6, tag: 3 };
  for (let frame = 0; frame < 276; frame++) read('survivors', 10 + frame / 60, { note });
  assert.equal(sent.length, 2);
  const tag = sent[1]!.line!;
  assert.equal(tag.script, '*static* Seek us. *screeching*');
  assert.deepEqual(
    [0.2, 2, 4].map((t) => captionAt(tag.script!, 'Four', tag.duration, t)),
    ['[Radio static]', 'Seek us.', '[Screech]'],
  );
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

test('a return to a fallen teammate cancels the active recording and cannot expose a live voice', () => {
  const { sent, read } = listen();
  const note = { who: 'N. ILES', tag: 1, born: 120, end: 124.6, text: 'Tag' };
  read('breach', 19, {
    p: { x: 10.1, z: 238 },
    note: { ...note, who: 'Visor', text: 'N. ILES · Tag saved.', tag: null, born: 119 },
  });
  read('breach', 20, { p: { x: 10.1, z: 232 }, note });
  read('breach', 21, { p: { x: 10.1, z: 234 }, note });
  read('breach', 22, { p: { x: 10.1, z: 232 }, note });
  read('boss', 23, { note: { ...note, tag: null, who: 'Iles' } });
  assert.deepEqual(
    sent.map(({ line }) => [line?.speaker, line?.channel]),
    [
      ['Iles', 'recording'],
      [undefined, undefined],
    ],
  );
});

test('the radio sends the pilot name with the unexpanded line for the page voice', () => {
  const { sent, read } = listen();
  read('radio', 1, { profile: { alias: 'Kestrel', tags: 0 } });
  assert.equal(sent[0]?.line?.script, '{call}, do you read? Search Four contact is lost.');
  assert.equal(sent[0]?.line?.alias, 'Kestrel');
});

test('the pause log shows the same readable recordings as the captions', () => {
  const team = recordingLog('Kestrel');
  assert.match(team[0]!.line, /Reyes.*\[Lattice screeches · Human scream\]$/);
  assert.match(team[1]!.line, /^\[Hum\] That damn hum/);
  assert.equal(team[2]!.line, '[Radio static] Seek us. [Screech]');
  for (const member of team) assert.doesNotMatch(member.line, /[{}*]/);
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
    const profile = fileOf({ intro, alias: 'Kestrel', tags: 7 });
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
    tag: null,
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
