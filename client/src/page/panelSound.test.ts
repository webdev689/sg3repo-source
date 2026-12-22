import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PanelSound } from './panelSound.ts';

const settle = () => new Promise((done) => setTimeout(done, 0));

interface Source {
  buffer: { name: string } | null;
  out: { gain: { value: number } } | null;
  onended?: () => void;
  connect(to: { gain: { value: number } }): void;
  start(): void;
}

function panel() {
  let now = 1000;
  const heard: { name: string; level: number }[] = [];
  const asked: string[] = [];
  const sources: Source[] = [];
  let suspended = 0;
  const samples = new Float32Array(2400).fill(0.3);
  const audio = {
    destination: {},
    resume: () => Promise.resolve(),
    suspend: () => (suspended++, Promise.resolve()),
    close: () => Promise.resolve(),
    decodeAudioData: (bytes: ArrayBuffer) =>
      Promise.resolve({
        name: asked[new Uint8Array(bytes)[0]!],
        length: 2400,
        sampleRate: 48000,
        numberOfChannels: 1,
        getChannelData: () => samples,
      }),
    createGain: () => ({ gain: { value: 1 }, connect() {}, disconnect() {} }),
    createBufferSource() {
      const source: Source = {
        buffer: null,
        out: null,
        connect: (to) => (source.out = to),
        start: () => heard.push({ name: source.buffer!.name, level: source.out!.gain.value }),
      };
      sources.push(source);
      return source;
    },
  };
  const sound = new PanelSound(
    () => audio as unknown as AudioContext,
    (name) => Promise.resolve(new Uint8Array([asked.push(name) - 1]).buffer),
    () => now,
  );
  const wait = (millis: number) => (now += millis);
  return { sound, heard, asked, sources, wait, suspended: () => suspended };
}

test('a menu opening is heard over its own first focus, at the player’s volume, and its sound is fetched once', async () => {
  const { sound, heard, asked, sources, wait, suspended } = panel();
  sound.play('menu.open', 1);
  sound.play('menu.move', 1);
  await settle();
  assert.deepEqual(asked, ['freesound/menu.open']);
  wait(500);
  sound.play('menu.move', 1);
  await settle();
  sound.play('menu.open', 0.5);
  await settle();
  assert.deepEqual(
    heard.map(({ name }) => name.replace('freesound/', '')),
    ['menu.open', 'menu.move', 'menu.open'],
  );
  assert.ok(Math.abs(heard[2]!.level - heard[0]!.level / 2) < 1e-9);
  assert.equal(asked.length, 2);
  for (const source of sources) source.onended?.();
  assert.equal(suspended(), 1, 'it sleeps once the last has ended');
});

test('a muted menu asks for nothing, and one that came too late stays silent', async () => {
  const { sound, heard, asked, wait } = panel();
  sound.play('menu.open', 0);
  assert.deepEqual(asked, []);
  sound.play('menu.open', 1);
  wait(400);
  await settle();
  assert.deepEqual(heard, []);
});
