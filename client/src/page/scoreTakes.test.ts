import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { ART } from '../platform/art.ts';
import { gainOf, SOUNDS, type Sound } from '../platform/soundSheet.ts';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';

/** The art, open to a recording that a test adds. */
const art = ART as unknown as Record<string, unknown>;
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

/** The sheet with `line` for the sound `name` while `t` runs, each of its recordings one of the art. */
function onSheet(t: TestContext, name: string, line: Partial<Sound>, files: readonly string[]) {
  const was = SOUNDS[name]!;
  SOUNDS[name] = { ...was, ...line };
  for (const file of files) art['freesound/' + file] = ['', '', 0];
  t.after(() => {
    SOUNDS[name] = was;
    for (const file of files) delete art['freesound/' + file];
  });
}

test('a sound of several takes plays another each time, each at its own level on the sheet', async (t) => {
  onSheet(t, 'down', { recording: 'try', takes: [0, 6, -6], stray: 0 }, ['try', 'try.2', 'try.3']);
  const { audio, load, voices, context } = studio();
  const score = new Score(load);
  score.unlock(audio);
  await score.ready();
  for (let turn = 0; turn < 6; turn++) {
    context.currentTime += 1;
    score.fx('down');
  }
  const played = voices.slice(-6).map(({ buffer, next }) => [buffer!.file, next!.next!.gain.value] as const);
  assert.equal(new Set(played.slice(0, 3).map(([file]) => file)).size, 3);
  assert.equal(new Set(played.slice(3).map(([file]) => file)).size, 3);
  const level = Object.fromEntries(played);
  assert.ok(Math.abs(level['freesound/try.2']! / level['freesound/try']! - gainOf(6)) < 1e-6);
  assert.ok(Math.abs(level['freesound/try.3']! / level['freesound/try']! - gainOf(-6)) < 1e-6);
});

test("a gun's sound and a soldier's fall with a recording of their own play it, not the kit's parts", async (t) => {
  onSheet(t, 'fireFurrow1', { recording: 'shot', takes: [0] }, ['shot']);
  onSheet(t, 'soldierFall', { recording: 'fall', takes: [0, 0] }, ['fall', 'fall.2']);
  const { audio, load, voices, files, context } = studio();
  const score = new Score(load);
  score.unlock(audio);
  await score.ready();
  const before = voices.length;
  score.guns(['fireFurrow1']);
  await settle();
  score.fx('fireFurrow1');
  const shot = { actor: 6, take: 'reach', direction: 0, at: [-3, -4], gain: 0.45 } as const;
  score.aftermath(shot);
  context.currentTime += 0.5;
  score.aftermath({ ...shot, actor: 7 });
  await settle();
  const heard = voices.slice(before);
  assert.deepEqual(heard[0]!.buffer!.file, 'freesound/shot');
  assert.deepEqual(
    new Set(heard.slice(1).map(({ buffer }) => buffer!.file)),
    new Set(['freesound/fall', 'freesound/fall.2']),
  );
  assert.deepEqual([heard[1]!.next!.positionX.value, heard[1]!.next!.positionZ.value], [-3, -4]);
  assert.ok(!files.includes('mission/arms/cues'));
  score.aftermath({ ...shot, actor: 6 });
  assert.ok(heard[1]!.stopTime, "a finishing shot cuts that soldier's own fall");
  assert.equal(heard[2]!.stopTime, undefined);
  const falls = voices.length;
  score.aftermath({ ...shot, actor: 8 });
  await settle();
  assert.equal(voices.length, falls, 'one explosion does not stack a fall for each of its soldiers');
  score.aftermath(null);
  assert.ok(heard[2]!.stopTime, 'leaving the field cuts every fall');
});
