import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ScoreCommand } from '../platform/messages.ts';
import { SoundOut } from './soundOut.ts';

/** The game's sound, and the batches it sends. */
function soundSent() {
  const sent: (readonly ScoreCommand[])[] = [];
  return { sound: new SoundOut((commands) => sent.push(commands)), sent };
}

test("a frame's sounds go to the page in one batch as its drawing begins, and a frame with none sends nothing", () => {
  const { sound, sent } = soundSent();
  sound.flush();
  sound.score({ kind: 'fx', voice: 'one', pan: 0 });
  sound.score({ kind: 'fx', voice: 'two', pan: 0.5 });
  assert.deepEqual(sent, [], 'held until the frame draws');
  sound.flush();
  sound.flush();
  assert.deepEqual(sent, [
    [
      { kind: 'fx', voice: 'one', pan: 0 },
      { kind: 'fx', voice: 'two', pan: 0.5 },
    ],
  ]);
});

test("the score's asks go with the frame's sounds, in the order the game made them", () => {
  const { sound, sent } = soundSent();
  sound.score({ kind: 'cue', name: 'hunt' });
  sound.score({ kind: 'fx', voice: 'one', pan: 0 });
  sound.score({ kind: 'volume', level: 0.78 });
  sound.score({ kind: 'pause', paused: true });
  sound.flush();
  assert.deepEqual(sent, [
    [
      { kind: 'cue', name: 'hunt' },
      { kind: 'fx', voice: 'one', pan: 0 },
      { kind: 'volume', level: 0.78 },
      { kind: 'pause', paused: true },
    ],
  ]);
});
