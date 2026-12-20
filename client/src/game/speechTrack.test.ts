import assert from 'node:assert/strict';
import { test } from 'node:test';
import { delivery, radioMouth } from '../mission/crew/speech.ts';
import { OrbitDialogue, reports, tagLines } from '../mission/dialogue.ts';
import { caption, captionAt } from '../platform/directions.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { MissionState } from '../rules/mission.ts';
import { recordingLog } from './menuState.ts';
import { SpeechTrack } from './speechTrack.ts';

function listen() {
  const sent: Extract<ScoreCommand, { kind: 'blurb' }>[] = [];
  const track = new SpeechTrack((command) => sent.push(command));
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
    for (let i = 0; i <= (step === 'survey' ? 1080 : 660); i++) {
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
  for (const who of ['Visor', 'Sound', 'Gatling', 'Suit'])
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
  for (let frame = 0; frame < 200; frame++) read('descent', 3.45 + frame / 60);
  assert.equal(sent.length, 1);
  const hum = sent[0]!.line!;
  assert.equal(hum.script, '*hum* You hear that?');
  assert.equal(hum.text, '[Hum] You hear that?');
  assert.equal(captionAt(hum.script, 'Four', hum.duration, 0.2), '[Hum]');
  assert.equal(captionAt(hum.script, 'Four', hum.duration, 2.3), 'You hear that?');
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

test('both meeting lines share Venn’s mouth shapes, pauses and tag branch for the entire shot', () => {
  for (let tags = 0; tags < 8; tags++) {
    const { sent, read } = listen();
    for (let tick = 0; tick < 600; tick++) {
      const age = (tick + 0.23) / 60;
      const alias = 'Kestrel_04';
      read('meeting', age, { profile: { tags, alias } });
      const line = sent.at(-1)?.line;
      if (line) {
        assert.equal(line.channel, 'near');
        assert.equal(line.speaker, 'Venn');
        assert.equal(line.beats, undefined);
        if (age >= 4.3) assert.equal(line.text, reports[tags]);
        else {
          assert.equal(line.alias, alias);
          assert.equal(line.script, 'Easy, {call}. You’re on the Iron Vow.');
          assert.equal(line.text, 'Easy, Kestrel_04. You’re on the Iron Vow.');
        }
      }
      assert.equal(
        line ? radioMouth(line.script ?? line.text, line.duration, age - (age < 4.3 ? 0.36 : 4.3), line.alias) : 0,
        delivery(age, tags, alias),
      );
    }
    assert.equal(sent.length, 4);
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
  assert.equal(sent[0]?.line?.script, 'Search Four, come in. {call}, do you read?');
  assert.equal(sent[0]?.line?.alias, 'Kestrel');
});

test('the pause log shows the same readable recordings as the captions', () => {
  const team = recordingLog('Kestrel');
  assert.match(team[0]!.line, /Reyes.*\[Lattice screeches · Human scream\]$/);
  assert.match(team[1]!.line, /headset off/);
  assert.equal(team[2]!.line, '[Radio static] Seek us. [Screech]');
  for (const member of team) assert.doesNotMatch(member.line, /[{}*]/);
});
