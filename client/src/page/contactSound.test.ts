import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ART, type ArtName } from '../platform/art.ts';
import { SOUNDS, soundOf, takesOf } from '../platform/soundSheet.ts';
import { STRIKE_SOUNDS } from '../platform/strikeSounds.ts';
import { CONTACTS, contactPan, isContact } from './contactSound.ts';
import { testBuffer } from './scoreForTests.ts';
import { Score } from './score.ts';
import { victim } from './scoreTables.ts';
import { type Audio, SoundHost } from './sound.ts';

test('every first-contact event has a distinct studio file and can displace a rifle shot', () => {
  const hashes = new Set<string>();
  for (const name of CONTACTS) {
    assert.ok(isContact(name));
    const [file, hash, size] = ART[`studio/hull.${name}`];
    assert.equal(file, 'studio/hull.' + name + '.flac');
    assert.ok(size > 0);
    hashes.add(hash);
    assert.equal(victim([['shot', 'auto']], name), 'shot');
    assert.equal(victim([['travel', 'transmat']], name), undefined);
    assert.ok(soundOf(name).ducks! > 0);
    assert.equal(soundOf(name).recording, 'hull.' + name);
  }
  assert.equal(hashes.size, 17);
  assert.equal(hashes.size, CONTACTS.length);
  assert.ok(!isContact('doorHit6') && !isContact('skitter') && !isContact('constructor'));
});

function bearing(name: (typeof CONTACTS)[number], side: number) {
  const path: [number, number][] = [];
  const mark = (value: number, when: number) => path.push([value, when]);
  const param = { value: 0, setValueAtTime: mark, linearRampToValueAtTime: mark };
  contactPan(name, param as unknown as AudioParam, side, 2);
  return { fixed: param.value, path };
}

test('approaching claws keep the listener bearing and the nest crosses overhead', () => {
  for (const [name, duration] of [
    ['ductLeft', 2.81],
    ['ductRight', 2.72],
  ] as const) {
    // Camera yaw can put either duct on either side of the listener.
    for (const side of [-1, -0.17, 0, 0.16, 1]) {
      const projected = side / (0.33 + 0.67 * Math.abs(side));
      assert.deepEqual(bearing(name, side).path, [
        [projected * 0.36, 2],
        [projected * 0.55, 2.93],
        [projected, 2 + duration - 0.81],
      ]);
    }
  }
  assert.deepEqual(bearing('nestRustle', 1).path, [
    [1, 2],
    [0.48, 2.94],
    [-0.56, 3.49],
  ]);
  assert.equal(bearing('doorHit3', -0.21).fixed, -0.21);
  assert.ok(bearing('ventEast', -0.21).fixed < -0.21);
  assert.ok(bearing('ventWest', 0.21).fixed > 0.21);
});

const EFFECT_RATE = 48_000;

/** One asynchronous decode per file. The synthetic payload is only an index into the fixture. */
function page() {
  const starts: { file: ArtName; buffer: object }[] = [];
  const files: ArtName[] = [];
  const stops: number[] = [];
  const pans: number[] = [];
  const levels: number[] = [];
  const node = { connect() {}, disconnect() {} };
  // The music and rooms come from the v3 mix, the hull contacts it has no take for from the v15 studio.
  const hull = {
    'hull.ductLeft': { file: 'studio/hull.ductLeft', gain: 0.45 },
    'hull.ductRight': { file: 'studio/hull.ductRight', gain: 0.45 },
  };
  const picked = {
    cave: { file: 'audio-v3/cave', gain: 0.4 },
    hum: { file: 'audio-v3/hum', gain: 0.4 },
  };
  const routes = {
    'orbit.room.gallery': { slot: 'cave' },
    'orbit.room.bridge': { slot: 'hum' },
  };
  const audio = {
    currentTime: 0,
    sampleRate: EFFECT_RATE,
    state: 'running',
    addEventListener() {},
    suspend() {
      this.state = 'suspended';
      return Promise.resolve();
    },
    resume() {
      this.state = 'running';
      return Promise.resolve();
    },
    createGain: () => ({
      ...node,
      gain: {
        value: 1,
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        cancelScheduledValues() {},
        setTargetAtTime: (value: number) => levels.push(value),
      },
    }),
    createWaveShaper: () => ({ ...node }),
    createDynamicsCompressor: () => ({ ...node, threshold: {}, knee: {}, ratio: {}, attack: {}, release: {} }),
    createBiquadFilter: () => ({
      ...node,
      frequency: {},
      Q: {},
      gain: { value: 0, cancelScheduledValues() {}, setTargetAtTime() {} },
    }),
    createDelay: () => ({ ...node, delayTime: {} }),
    createStereoPanner() {
      const record = (value: number) => pans.push(value);
      return { ...node, pan: { setValueAtTime: record, linearRampToValueAtTime: record } };
    },
    createBuffer: testBuffer,
    decodeAudioData(bytes: ArrayBuffer) {
      const file = files[new Uint8Array(bytes)[0]!]!;
      if (file.startsWith('album/')) {
        const take = testBuffer(1, 40 * EFFECT_RATE, EFFECT_RATE);
        take.getChannelData(0)[EFFECT_RATE / 20] = 1;
        return Promise.resolve({ ...take, file });
      }
      const duration = 25.6;
      const length = Math.round(duration * EFFECT_RATE);
      // Every take at the rule's own loudness, so it is levelled by 1.
      const getChannelData = () => new Float32Array(2048).fill(0.063);
      return Promise.resolve({ file, sampleRate: EFFECT_RATE, duration, length, numberOfChannels: 1, getChannelData });
    },
    createBufferSource() {
      return {
        ...node,
        playbackRate: { value: 1 },
        loop: false,
        buffer: { file: 'freesound/hull.ductLeft' as ArtName },
        start() {
          if (!this.loop) starts.push({ file: this.buffer.file, buffer: this.buffer });
        },
        stop(t: number) {
          if (!this.loop) stops.push(t);
        },
      };
    },
  };
  const score = new Score((name) => {
    const manifest =
      name === 'audio-v3/index'
        ? { revision: 3, slots: picked, routes, sequences: {} }
        : name === 'studio/index'
          ? { revision: 15, slots: hull, routes: {}, sequences: {} }
          : null;
    if (manifest) return Promise.resolve(new TextEncoder().encode(JSON.stringify(manifest)).buffer);
    return Promise.resolve(Uint8Array.of(files.push(name) - 1).buffer);
  });
  const host = new SoundHost(() => audio as unknown as Audio, score);
  host.heard({ type: 'keydown' });
  return { audio, host, score, starts, stops, pans, levels, files };
}

test('cold contacts resolve once, preserve yaw on replay, respect pause and vanish on a title cut', async () => {
  const { audio, host, score, starts, stops, pans, levels, files } = page();
  const left = { kind: 'fx', voice: 'ductLeft', pan: -0.17 } as const;
  const right = { kind: 'fx', voice: 'ductRight', pan: 0.16 } as const;
  host.run([{ kind: 'cue', name: 'signal' }, left, left]);
  assert.equal(starts.length, 0);
  await score.ready();
  assert.equal(score.state().error, '');
  assert.equal(starts.length, 1);
  assert.equal(starts[0]?.file, 'freesound/hull.ductLeft');
  assert.ok(pans[2]! < pans[1]! && pans[1]! < pans[0]! && pans[0]! < 0);
  // Signal's piece is the pumps' too. A fight's, with its drums, and the quarantine's come ahead.
  assert.deepEqual(
    files.filter((file) => file.startsWith('album/')),
    ['album/signal', 'album/hunt', 'album/hunt.drums', 'album/wreck'],
  );
  // The piece, its room, the two ahead, and the owner's picks for the sheet's sounds.
  const everyones = Object.entries(SOUNDS).filter(([name]) => !STRIKE_SOUNDS.has(name));
  const sheet = new Set(
    everyones.flatMap(([, sound]) =>
      takesOf(sound).map((take) => (Object.hasOwn(ART, take) ? take : 'freesound/' + take)),
    ),
  );
  const picks = files.filter((file) => sheet.has(file));
  assert.equal(score.state().decoded, 4 + new Set(picks).size);
  host.hidden(true);
  host.run([right, { kind: 'pause', paused: true }]);
  host.hidden(false);
  assert.equal(score.state().context, 'suspended');
  assert.equal(starts.length, 1);
  host.run([{ kind: 'pause', paused: false }, right]);
  assert.equal(score.state().context, 'running');
  assert.equal(starts[1]?.file, 'freesound/hull.ductRight');
  assert.ok(pans[5]! > pans[4]! && pans[4]! > pans[3]! && pans[3]! > 0);
  audio.currentTime += 0.25;
  host.run([
    { ...left, pan: 0.42 },
    { kind: 'volume', level: 0 },
  ]);
  assert.ok(pans[8]! > pans[7]! && pans[7]! > pans[6]! && pans[6]! > 0);
  assert.strictEqual(starts[0]?.buffer, starts[2]?.buffer);
  assert.equal(files.filter((name) => name === 'freesound/hull.ductLeft').length, 1);
  assert.equal(levels.at(-1), 0);
  assert.equal(score.state().volume, 0);
  assert.equal(score.state().effects, 3);
  host.run([{ kind: 'cue', name: 'title' }]);
  assert.equal(score.state().effects, 0);
  assert.equal(stops.length, 3);
  assert.equal(levels.at(-1), 1);
  await score.ready();
  assert.equal(score.state().current, 'title');
  assert.equal(score.state().error, '');
});
