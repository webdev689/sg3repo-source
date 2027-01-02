import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ofGun, selected, SOUNDS, takesOf } from '../platform/soundSheet.ts';
import { MASTIFF_SHEET, STRIKE_SOUNDS, type StrikeSound } from '../platform/strikeSounds.ts';
import type { Sample } from './audioBank.ts';
import type { Buses } from './scoreMixer.ts';
import { testBuffer } from './scoreForTests.ts';
import { StrikeSounds } from './strikeSound.ts';

/** A stand-in of the page's audio: what is started, when, and where the effects bus leads. */
function studio(missing = false, approved = true) {
  const started: {
    file?: string | undefined;
    when: number;
    offset: number;
    rate: number;
    stopped: boolean;
    end: () => void;
  }[] = [];
  const param = () => {
    const kept = { value: 0 };
    const set = (value: number) => (kept.value = value);
    const same = { setValueAtTime: set, linearRampToValueAtTime: set, exponentialRampToValueAtTime: set };
    return Object.assign(kept, same, { setTargetAtTime: set, cancelScheduledValues: () => 0 });
  };
  const node = () => {
    const to = new Set<unknown>();
    const made = {
      ...{ gain: param(), pan: param(), frequency: param(), playbackRate: param(), Q: param(), type: '' },
      buffer: undefined as { file?: string } | undefined,
      onended: () => {},
      to,
      connect: (next: unknown) => to.add(next),
      disconnect: (next?: unknown) => (next ? to.delete(next) : to.clear()),
      start: (when: number, offset = 0) => {
        const sound = {
          file: made.buffer?.file,
          when,
          offset,
          rate: made.playbackRate.value,
          stopped: false,
          end: () => made.onended(),
        };
        started.push(sound);
        made.stop = (late?: number) => (sound.stopped ||= late === undefined);
      },
      stop: (_late?: number): unknown => 0,
    };
    return made;
  };
  const audio = {
    ...{ currentTime: 10, sampleRate: 48_000, createBuffer: testBuffer },
    ...{ createGain: node, createBiquadFilter: node, createStereoPanner: node },
    ...{ createBufferSource: node, createOscillator: node },
  };
  const buses = { dry: node(), effects: node(), out: node() };
  buses.effects.connect(buses.out);
  const fetched: string[] = [];
  const peek = (id: string) => {
    const chosen = id.startsWith('sfx/');
    if (missing || (chosen && !approved)) return undefined;
    const seconds = id.endsWith('flyby') ? 4.12 : id.endsWith('whistle') ? 1.93 : 0.05;
    const buffer = Object.assign(testBuffer(1, Math.round(seconds * 48_000), 48_000), { file: id });
    buffer.getChannelData(0).fill(0.2);
    return { buffer, gain: 1, rate: 1, approved: chosen } as unknown as Sample;
  };
  const bank = {
    peek,
    buffer: (id: string) => {
      fetched.push(id);
      if (!approved && id.startsWith('sfx/')) return Promise.reject(Error('missing pack'));
      return Promise.resolve(peek(id));
    },
  };
  const sounds = new StrikeSounds(audio as unknown as BaseAudioContext, buses as unknown as Buses, bank);
  return { sounds, started, buses, fetched, audio };
}
const heard = (sound: Partial<StrikeSound> & { voice: string }) => {
  const made = studio();
  made.sounds.play({ far: 0, pan: 0, ...sound });
  return made;
};

test('every sound of a strike plays, and one whose recording is missing plays nothing', () => {
  for (const voice of STRIKE_SOUNDS) {
    assert.ok(heard({ voice, after: 1.8 }).started.length, voice);
    if (!SOUNDS[voice]?.recording) continue;
    const { sounds, started } = studio(true);
    sounds.play({ voice, far: 0, pan: 0 });
    assert.equal(started.length, 0, voice);
  }
});

test('all of their recordings are fetched before the first is called for, but for the Mastiff’s and the guns’', async () => {
  const { sounds, fetched } = studio();
  await sounds.prepare();
  for (const name of STRIKE_SOUNDS) {
    for (const id of takesOf(SOUNDS[name]!))
      assert.equal(fetched.includes(id), !id.startsWith('mastiff.') && !ofGun(id), id);
    const key = selected(name);
    if (key) assert.equal(fetched.includes(key), !name.startsWith('mastiff.'), key);
  }
});

test('the Mastiff’s sheet is fetched once one is due, and again by a sound of its that is missing', () => {
  const { sounds, started, fetched } = studio(true);
  sounds.play(MASTIFF_SHEET);
  const expected = [
    'mastiff.drive',
    ...['drive', 'step', 'preload', 'jet', 'brake', 'touch', 'lock', 'vent'].map((part) => 'sfx/mastiff.' + part),
  ];
  assert.deepEqual(fetched, expected);
  sounds.play({ voice: 'strike.thud', far: 0, pan: 0 });
  assert.equal(fetched.length, expected.length);
  sounds.play({ voice: 'mastiff.step', far: 0, pan: 0 });
  assert.deepEqual([fetched.length, started.length], [expected.length * 2, 0]);
  sounds.play({ voice: 'lobber.click', far: 0, pan: 0 });
  assert.match(fetched.at(-1)!, /^guns\/lobber\.click/, 'and so is a gun’s');
});

test('a sound comes as late as it is far, and the jet is overhead when it is due', () => {
  assert.equal(heard({ voice: 'strike.thud', far: 343 }).started[0]!.when, 11);
  const soon = heard({ voice: 'strike.flyby', after: 1 }).started[0]!;
  assert.equal(soon.file, 'sfx/strike.flyby');
  assert.equal(heard({ voice: 'strike.flyby', after: -3 }).started.length, 0);
  assert.deepEqual([soon.when, Math.round(soon.offset * 100)], [10, 68], 'it starts part of the way in');
  const late = heard({ voice: 'strike.flyby', after: 3 }).started[0]!;
  assert.deepEqual([Math.round(late.when * 100), late.offset], [1132, 0]);
});

test('a gun run due a while ago is heard from where it would be, and one already over not at all', () => {
  for (const voice of ['strike.guns', 'strike.hits']) {
    const whole = heard({ voice, after: 1 }).started[0]!;
    assert.deepEqual([whole.when, whole.offset], [11, 0]);
    const late = heard({ voice, after: -1 }).started[0]!;
    assert.deepEqual([late.when, late.offset], [10, 1], voice);
    assert.equal(heard({ voice, after: -20 }).started.length, 0, voice);
  }
});

test('a near blast dulls the hearing until it is over, and a far one leaves it alone', () => {
  const { sounds, buses, started } = heard({ voice: 'strike.bomb', far: 5 });
  assert.ok(!buses.effects.to.has(buses.out), 'the effects go through the dulled ear');
  sounds.hush();
  assert.ok(buses.effects.to.has(buses.out) && buses.effects.to.size === 1);
  assert.ok(
    started.filter(({ file }) => file).every(({ stopped }) => stopped),
    'the scene has changed',
  );
  assert.ok(heard({ voice: 'strike.bomb', far: 40 }).buses.effects.to.size === 1);
  const over = heard({ voice: 'strike.bomb', far: 5 });
  for (const sound of over.started) sound.end();
  assert.ok(over.buses.effects.to.has(over.buses.out), 'the filter goes once it is heard whole');
});

test('a shell warning ends at the impact even when the player joins mid-descent', () => {
  for (const after of [1.15, 0.92, 0.21]) {
    const { started } = heard({ voice: 'strike.whistle', after });
    assert.equal(started.length, 1);
    const warning = started[0]!;
    assert.equal(warning.file, 'sfx/strike.whistle');
    assert.equal(warning.when, 10);
    assert.ok(warning.rate <= 2.2);
    assert.ok(Math.abs((1.93 - warning.offset) / warning.rate - after) < 1e-6);
  }
});

test('the approved blast and its accents share the speed of sound while the rail slug keeps its original mix', () => {
  for (const voice of ['strike.bomb', 'strike.shell']) {
    const { started } = heard({ voice, far: 34.3 });
    assert.equal(started[0]!.file, 'sfx/' + voice);
    const time = (part: string) => started.find(({ file }) => file === 'sfx/strike.' + part)?.when;
    for (const part of ['near', 'body', 'deep']) assert.equal(time(part), started[0]!.when);
    if (voice === 'strike.bomb') assert.ok(Math.abs(time('burst')! - 10.13) < 1e-6);
    assert.ok(Math.abs(time('rubble')! - 10.8) < 1e-6);
    assert.ok(Math.abs(time('rock')! - 11.1) < 1e-6);
  }
  const slug = heard({ voice: 'strike.slug' }).started;
  assert.ok(slug.every(({ file }) => !file?.startsWith('sfx/')));
  assert.ok(slug.some(({ file }) => file === 'blast.near'));
});

test('an unavailable pack leaves the original blast, whistle, plane and footstep playable', async () => {
  const { sounds, started } = studio(false, false);
  await sounds.prepare();
  const play = (voice: string) => {
    started.length = 0;
    sounds.play({ voice, far: 23, pan: 0, after: 1 });
    return started.map(({ file }) => file);
  };
  assert.ok(play('strike.bomb').includes('blast.near'));
  assert.deepEqual(play('strike.whistle'), [undefined, undefined]);
  assert.deepEqual(play('strike.flyby'), ['orbit.flyby']);
  assert.match(play('mastiff.step')[0]!, /^mastiff\.step/);
  assert.equal(heard({ voice: 'mastiff.step' }).started[0]!.file, 'sfx/mastiff.step');
  assert.equal(heard({ voice: 'mastiff.empty' }).started[0]!.file, 'mastiff.empty');
});
