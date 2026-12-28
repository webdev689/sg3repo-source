import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldSound } from './juniperSound.ts';
import type { Contact } from './juniperCrossing.ts';

test('joining a fight stays quiet about past shots, and a full volley leaves room for the player', () => {
  let started = 0;
  const param = () => ({ value: 0, setTargetAtTime() {} });
  const node = () => ({
    connect: (other: unknown) => other,
    start: () => started++,
    gain: param(),
    pan: param(),
    playbackRate: param(),
    threshold: param(),
    ratio: param(),
  });
  const mix = fieldSound({
    currentTime: 0,
    createGain: node,
    createDynamicsCompressor: node,
    createStereoPanner: node,
    createBufferSource: node,
    createBuffer: () => ({ getChannelData: () => ({ set() {} }) }),
  } as unknown as BaseAudioContext);
  const contact = {
    x: 0,
    z: 0,
    yaw: 0,
    rain: 0,
    vehicles: [],
    sound: [],
    shots: 8,
    power: true,
    time: 25,
    reload: 0,
    down: 0,
  } as unknown as Contact;
  mix.mix(contact);
  assert.equal(started, 3);
  for (let i = 1; i <= 6; i++) {
    const time = contact.time + i / 60;
    mix.mix({
      ...contact,
      time,
      sound: Array.from({ length: 8 }, (): Contact['sound'][number] => [time, 'rifle', 5, 6]),
    });
  }
  assert.equal(started, 3 + 16);
  mix.mix({ ...contact, time: 26, shots: 9, power: false });
  assert.equal(started, 3 + 18);
  mix.mix({ ...contact, time: 27, shots: 9, power: false, down: 1, reload: 0.4 });
  assert.equal(started, 3 + 18);
});
