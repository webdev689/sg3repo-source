import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ART } from '../platform/art.ts';
import { ArmorySound, armoryEvent } from './armorySound.ts';
import { type Catalog, fitting, nextOption, sightLabels, picture } from './fieldArmory.ts';
import type { ArmoryChoice } from '../platform/armory.ts';

const stage = process.env['STARGRIM_REFERENCE'];
test('handguns are iron only, Rouge and the three long scopes keep distinct glass', () => {
  for (const gun of ['Carmine', 'Undertow', 'Equinox', 'Marshal'])
    for (const variant of [8, 9]) assert.deepEqual(sightLabels(gun, variant), ['Irons']);
  assert.equal(sightLabels('Rouge', 4).length, 3);
  for (const weapon of ['Longwatch', 'Solstice', 'Oracle']) assert.equal(sightLabels(weapon, 5).length, 4);
});

test('the authored sounds keep the interval and pan of each layer and discard a stale attack', async () => {
  const header = new TextEncoder().encode(
    JSON.stringify({
      takes: { a: [0, 2] },
      events: {
        fireMarshal0: [
          ['a', 0, 1, 1],
          ['a', 70, 0.5, 0.9, 0.25],
        ],
      },
    }),
  );
  const bytes = new ArrayBuffer(8 + header.length);
  new DataView(bytes).setUint32(0, header.length, true);
  new Uint8Array(bytes, 4).set(header);
  new DataView(bytes).setInt16(4 + header.length, -16384, true);
  const load = () => Promise.resolve(bytes);
  const pcm = new Float32Array(2);
  const audio = { currentTime: 1, createBuffer: () => ({ getChannelData: () => pcm }) } as unknown as BaseAudioContext;
  const kit = new ArmorySound();
  const calls: number[][] = [];
  const fire = (current: boolean) =>
    kit.play(
      audio,
      load,
      'fireMarshal0',
      2,
      0,
      () => current,
      (sample, when, pan) => calls.push([when, pan, sample.gain, sample.rate]),
    );
  await fire(false);
  assert.deepEqual(calls, []);
  await fire(true);
  assert.equal(pcm[0], -0.5);
  assert.deepEqual(calls, [
    [2, 0, 1, 1],
    [2.07, 0.25, 0.5, 0.9],
  ]);
  assert.equal(armoryEvent('bladeLight2Saturnian'), true);
  assert.equal(armoryEvent('dorsetReload'), false);
});

test('all fitted models have matching R5 icons and sound cues', { skip: !stage }, () => {
  const book = JSON.parse(readFileSync(resolve(stage!, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
  const sounds = readFileSync(resolve(stage!, ART['mission/arms/cues'][0]));
  const { events } = JSON.parse(sounds.subarray(4, 4 + sounds.readUInt32LE()).toString()) as {
    events: Record<string, unknown[]>;
  };
  const icons = new Set<string>();
  let current: ArmoryChoice = { foundry: 'Crimson', variant: 0, sight: 0 };
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 5; j++) {
      const gun = book.founders[current.foundry].arms[j]!;
      for (const bit of [0, 1]) {
        for (const event of ['fire' + gun + bit, 'reload' + gun + bit]) {
          assert.ok(events[event]?.length);
          assert.ok(armoryEvent(event));
        }
        for (const label of sightLabels(gun, current.variant)) {
          const sprite = picture(book, gun, current.sight);
          assert.notEqual(sprite, 'none');
          icons.add(sprite);
          assert.ok(fitting(book, current).includes(label));
          current = nextOption(book, current, 7);
        }
        assert.equal(current.sight, 0);
        current = nextOption(book, current, 5);
      }
      current = nextOption(book, current, 3);
    }
    current = nextOption(book, current, 1);
  }
  assert.equal(Object.keys(book.icons).length, 55);
  assert.equal(icons.size, 55);
  assert.equal(Object.keys(events).length, 120);
  for (const event of Object.keys(events)) assert.ok(armoryEvent(event), event);
});
