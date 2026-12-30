import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blurbPlan } from './blurbPlan.ts';
import { calls, type Place } from './lastShiftCalls.ts';
import { records, storyPages } from './lastShiftRecords.ts';

const places = Object.keys(calls) as Place[];

test('every scene keeps the rules of dialogue and leaves time to read each line', () => {
  for (const place of places)
    for (const scene of Object.values(calls[place])) {
      assert.ok(scene.length <= 8);
      for (const [i, [seconds, who, words]] of scene.entries()) {
        assert.ok(words.split(' ').length <= 14, words);
        assert.ok(seconds >= 1.4 && words.length / seconds <= 15, words);
        assert.ok(i < 2 || new Set(scene.slice(i - 2, i + 1).map((take) => take[1])).size > 1, 'one voice too long');
        assert.ok(blurbPlan({ speaker: who, text: words, duration: seconds, channel: 'radio' }).grains.length);
      }
    }
});

test('the calls, the log, the roll and the names tell one story in each place', () => {
  const count = { wreck: 10, cave: 9, derelict: 6 };
  const everyone = new Set<string>();
  for (const place of places) {
    const { log, roll, names } = records[place];
    assert.equal(names.length, count[place]);
    names.forEach((name) => everyone.add(name));
    const stayed = names.at(-1)!;
    const surname = stayed.split(' ')[1]!;
    const { opened, leaving, entry } = calls[place];
    assert.equal(opened.at(-1)![1], stayed, 'the one who stayed has the last word');
    assert.ok(roll[1].includes(surname));
    // The recorder is a risk the squad may leave alone, so Dispatch alone says who they fought.
    for (const [, who] of [...entry, ...leaving]) assert.equal(who, 'Dispatch');
    assert.match(leaving[0]![2] + leaving[1]![2], /fought/);
    assert.match(log[1], /^At 04:10 /, 'every clock stopped with the wave');
  }
  assert.equal(everyone.size, 25, 'no name serves in two places');
});

test('each page fits the Archive and has an address of its own', () => {
  assert.equal(new Set(storyPages.map(({ id }) => id)).size, 9);
  for (const { id, kind, place, text } of storyPages) {
    assert.equal(id, kind + '/' + place);
    assert.ok(text.length <= 240, id + ' ' + text.length);
  }
});
