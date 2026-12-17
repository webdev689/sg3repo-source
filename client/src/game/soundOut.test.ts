import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SoundCommand } from '../platform/messages.ts';
import { effect, SoundOut } from './soundOut.ts';

/** The game's sound over a clock the test moves, milliseconds, and the batches it sends. */
function soundAt(start = 10_000) {
  let now = start;
  const sent: (readonly SoundCommand[])[] = [];
  const sound = new SoundOut(
    (commands) => sent.push(commands),
    () => now,
  );
  const pass = (milliseconds: number) => (now += milliseconds);
  return { sound, sent, pass, now: () => now };
}

test("the page's clock runs on here while the page's audio runs, and never goes back", () => {
  const { sound, pass, now } = soundAt();
  sound.heardClock({ time: 2, at: now(), running: true, step: 0.01 });
  const first = sound.now();
  pass(20);
  assert.ok(sound.now() > first, 'it runs on between the times the page says it');
  sound.heardClock({ time: 1, at: now(), running: true, step: 0.01 });
  assert.ok(sound.now() >= first, 'a word of the page that seems behind does not take it back');
});

test("the clock leads the page's last word a little, so a sound begun now has not passed when it gets there", () => {
  const { sound, now } = soundAt();
  sound.heardClock({ time: 2, at: now(), running: true, step: 0 });
  const ahead = sound.now() - 2;
  assert.ok(ahead > 0.0249, `ahead of the page by ${ahead.toFixed(4)} s`);
  assert.ok(ahead < 0.1, 'by no more than a sound would notice');
});

test('a page whose clock moves further at once is led further: a word of it may be a whole step behind', () => {
  const { sound, now } = soundAt();
  sound.heardClock({ time: 2, at: now(), running: true, step: 0.04 });
  assert.ok(sound.now() - 2 > 0.0549);
});

test('a sound begun before a long draw leads the next by that wait, and one far longer than a frame is let be late', () => {
  const { sound, pass, now } = soundAt();
  sound.heardClock({ time: 2, at: now(), running: false, step: 0.01 });
  const lead = () => sound.now() - 2;
  const before = lead();
  sound.play('a sound', sound.now());
  pass(60);
  sound.flush();
  assert.ok(lead() - before >= 0.059, `led ${before.toFixed(3)} s, then ${lead().toFixed(3)} s`);
  const { sound: late, pass: passLate, now: lateNow } = soundAt();
  late.heardClock({ time: 2, at: lateNow(), running: false, step: 0.01 });
  const lateBefore = late.now();
  late.play('a sound', lateBefore);
  passLate(150);
  late.flush();
  assert.ok(late.now() - lateBefore < 0.01, 'a 150 ms task holds no sound after it back');
});

test("a frame's sounds go to the page in one batch as its drawing begins, and a frame with none sends nothing", () => {
  const { sound, sent } = soundAt();
  sound.flush();
  sound.play('one', 1);
  sound.play('two', 1.5);
  assert.deepEqual(sent, [], 'held until the frame draws');
  sound.flush();
  sound.flush();
  assert.deepEqual(sent, [
    [
      { kind: 'play', sound: 'one', at: 1 },
      { kind: 'play', sound: 'two', at: 1.5 },
    ],
  ]);
});

test("the score's asks go with the frame's sounds, in the order the game made them", () => {
  const { sound, sent } = soundAt();
  sound.score({ kind: 'cue', name: 'hunt' });
  sound.play('one', 1);
  sound.score({ kind: 'volume', level: 0.78 });
  sound.score({ kind: 'pause', paused: true });
  sound.flush();
  assert.deepEqual(sent, [
    [
      { kind: 'cue', name: 'hunt' },
      { kind: 'play', sound: 'one', at: 1 },
      { kind: 'volume', level: 0.78 },
      { kind: 'pause', paused: true },
    ],
  ]);
});

test("a mission's sound event plays its voice, its own name unless voiced otherwise, and a null voice is silent", () => {
  const { sound, sent } = soundAt();
  effect(sound, 'gun');
  effect(sound, 'weak', -0.4, 'bwOpen');
  effect(sound, 'blast', 0.3, null);
  effect(sound, 'awakeCut');
  sound.flush();
  assert.deepEqual(sent, [
    [
      { kind: 'fx', voice: 'gun', pan: 0 },
      { kind: 'fx', voice: 'bwOpen', pan: -0.4 },
      { kind: 'fx', voice: 'awakeCut', pan: 0 },
    ],
  ]);
});
