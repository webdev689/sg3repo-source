import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attackNames } from '../../../shared/attackNames.ts';
import { attackSample, attackLevel } from './attackSound.ts';
import { studio } from './scoreForTests.ts';
import { AttackMix } from './attackMix.ts';
import { SoundHost, type Audio } from './sound.ts';
import { Score } from './score.ts';
import { wire } from './scoreMixer.ts';
import { MOST_VOICES } from './scoreTables.ts';

test('every move has a distinct levelled warning and release, cached per audio context', () => {
  const { audio } = studio();
  const signatures = new Set<string>();
  for (const move of attackNames) {
    for (const phase of ['wind', 'strike', 'hit', 'held'] as const) {
      if (phase === 'held' && !['grab', 'latch', 'throw', 'tendril'].includes(move)) continue;
      const take = attackSample(audio, move, phase);
      const repeat = attackSample(audio, move, phase, 1);
      assert.equal(repeat.buffer, take.buffer);
      assert.notEqual(take.rate, repeat.rate);
      const pcm = take.buffer.getChannelData(0);
      const level = attackLevel(take);
      const peak = pcm.reduce((best, x) => Math.max(best, Math.abs(x * level)), 0);
      const rms = Math.sqrt(pcm.reduce((sum, x) => sum + (x * level) ** 2, 0) / pcm.length);
      assert.ok(peak > 0.032 && peak < 0.64, move + ' ' + phase + ' peak ' + peak);
      assert.ok(rms > 0.008 && rms < 0.125, move + ' ' + phase + ' RMS ' + rms);
      assert.equal(Math.abs(pcm[0]!), 0);
      assert.equal(Math.abs(pcm.at(-1)!), 0);
      const key = Array.from(pcm.subarray(1, 220))
        .filter((_sample, i) => i % 17 === 0)
        .join('/');
      if (phase === 'wind' || phase === 'strike') {
        assert.ok(!signatures.has(key), move + ' ' + phase);
        signatures.add(key);
      }
    }
  }
  assert.equal(signatures.size, 2 * attackNames.length);
});

test('restraint breaks for only the actor that let go, even if another made the same sound', () => {
  const { audio, voices } = studio();
  const mix = new AttackMix(audio, 0.78);
  const wind = { actor: 8, move: 'grab', phase: 'wind', variation: 1, priority: 12 } as const;
  mix.play('attack.grab.wind', wind, 0, [6, -13]);
  mix.play('attack.grab.wind', { ...wind, actor: 9 }, 0, [20, 4]);
  assert.equal(voices[0]!.next!.positionX.value, 6);
  assert.equal(voices[0]!.next!.positionZ.value, -13);
  mix.play('attack.grab.stop', { ...wind, phase: 'stop' }, 0);
  assert.ok(voices[0]!.stopTime);
  assert.equal(voices[1]!.stopTime, undefined);
  mix.trim(MOST_VOICES);
  assert.ok(voices[1]!.stopTime);
  mix.play('attack.grab.wind', wind, MOST_VOICES, [6, -13]);
  assert.equal(voices.length, 2);
});

test('an incoming warning takes priority over routine impacts within the remaining voice budget', () => {
  const { audio, voices } = studio();
  const mix = new AttackMix(audio, 1);
  const wind = { actor: 6, move: 'sweep', phase: 'wind', variation: 1, priority: 12 } as const;
  const hit = { ...wind, actor: 2, phase: 'hit', priority: 1 } as const;
  const crowded = MOST_VOICES - 1;
  mix.play('attack.sweep.hit', hit, crowded, [6, -13]);
  mix.play('attack.sweep.wind', wind, crowded, [6, -13]);
  mix.play('attack.sweep.hit', hit, crowded, [6, -13]);
  assert.equal(voices.length, 2);
  assert.ok(voices[0]!.stopTime);
  assert.equal(voices[1]!.stopTime, undefined);
  mix.volume(0);
  assert.ok(voices[1]!.stopTime);
});

test('the live page host issues an attack from its world position and respects mute, pause and exit', () => {
  const { audio, voices, load } = studio();
  const host = new SoundHost(() => audio as Audio, new Score(load));
  const attack = { actor: 6, move: 'sweep', phase: 'wind', variation: 1, priority: 12 } as const;
  const cue = { kind: 'fx', voice: 'attack.sweep.wind', pan: 0, at: [5, -11], attack } as const;
  host.adopt(audio as Audio);
  host.run([{ kind: 'reflections', mode: 'duct' }, cue]);
  assert.equal(voices.length, 1);
  assert.equal(voices[0]!.next!.positionZ.value, -11);
  host.run([{ kind: 'volume', level: 1, effects: 0 }, cue]);
  assert.ok(voices[0]!.stopTime);
  host.run([{ kind: 'volume', level: 1, effects: 1 }, { kind: 'pause', paused: true }, cue]);
  assert.equal(voices.length, 1);
  host.run([{ kind: 'pause', paused: false }, { kind: 'reflections', mode: 'chamber' }, cue]);
  host.run([{ kind: 'reflections', mode: null }]);
  assert.equal(voices.length, 2);
  host.run([{ kind: 'fx', voice: 'planet.cut', pan: 0 }]);
  assert.ok(voices[1]!.stopTime);
});

test("the attacks' mix and the score's are held under full scale together, not each alone", () => {
  const { audio, voices } = studio();
  new AttackMix(audio, 1).play(
    'attack.stomp.strike',
    { actor: 1, move: 'stomp', phase: 'strike', variation: 0, priority: 9 },
    0,
    [0, -2],
  );
  // The last limiter each reaches is one and the same, with nothing past it that the other could add to.
  type Step = { next?: Step };
  const way = (from: Step): Step[] => (from.next ? [from, ...way(from.next)] : [from]);
  const score = way(wire(audio, 1, 1).out as unknown as Step);
  const attack = way(voices[0]!);
  assert.deepEqual(
    attack.slice(-5).map((step) => score.includes(step)),
    Array(5).fill(true),
  );
});
