import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ArmorySound } from './armorySound.ts';
import { testBuffer } from './scoreForTests.ts';

test('blade cadence places the charge within the draw and preserves the foundry pick and hit', async () => {
  const events = {
    bladeDrawJovian: [
      ['drawJovian', 0, 1, 1],
      ['chargeJovian', 288, 1, 1],
    ],
    bladeQuickJovian: [['quickJovian', 0, 1, 1]],
    bladeImpactJovian: [['shardJovian', 0, 1, 1]],
  };
  const encoded = new TextEncoder().encode(JSON.stringify({ takes: { quickJovian: [0, 1] }, events }));
  const file = new ArrayBuffer(4 + encoded.length + 2);
  new DataView(file).setUint32(0, encoded.length, true);
  new Uint8Array(file, 4).set(encoded);
  const voice = new ArmorySound();
  const kit = {
    currentTime: 0,
    createBuffer: testBuffer,
    startRendering: () => {},
    decodeAudioData: () => Promise.resolve(testBuffer(1, 24, 24000)),
  } as unknown as BaseAudioContext;
  const play = async (name: string, pace: number) => {
    const heard: number[][] = [];
    await voice.play(
      kit,
      () => Promise.resolve(file),
      name,
      1,
      0,
      () => true,
      (sample, when) => heard.push([Math.round(1000 * (when - 1)), sample.rate]),
      pace,
    );
    return heard;
  };
  assert.deepEqual(await play('bladeDrawJovian', 1.5), [
    [0, 1],
    [192, 1],
  ]);
  assert.deepEqual(await play('bladeDrawJovian', 480 / 630), [
    [0, 1],
    [378, 1],
  ]);
  assert.deepEqual(await play('bladeQuickJovian', 1.5), [[0, 1.5]]);
  assert.deepEqual(await play('bladeImpactJovian', 1.5), [[0, 1]]);
});
