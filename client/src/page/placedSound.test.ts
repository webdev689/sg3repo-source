import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listen, place } from './placedSound.ts';
import { studio } from './scoreForTests.ts';
import { Score } from './score.ts';

test("an enemy's sound plays from its place in the world, a gun's heard farther than a body's; any other from its side", async () => {
  const { audio, load, voices } = studio();
  const score = new Score(load);
  score.unlock(audio);
  await score.ready();
  score.fx('dorsetShot', 0.7, 1, [3, -20]);
  score.fx('auto', 0.2);
  const [shot, own] = voices.map((voice) => voice.next!);
  assert.deepEqual([shot!.positionX.value, shot!.positionZ.value, shot!.refDistance], [3, -20, 16]);
  assert.equal(own!.pan.value, 0.2);
  assert.equal((place(audio, 'husk', 0, 0, [1, 2]) as PannerNode).refDistance, 4);
});

test('the ear stands where the player does and faces as they look', () => {
  const param = () => ({ value: 0 });
  const listener = { positionX: param(), positionZ: param(), forwardX: param(), forwardZ: param() };
  listen({ listener } as unknown as BaseAudioContext, { x: 4, z: -9, yaw: Math.PI / 2 });
  assert.deepEqual([listener.positionX.value, listener.positionZ.value, listener.forwardX.value], [4, -9, 1]);
  assert.ok(Math.abs(listener.forwardZ.value) < 1e-12);
  const old: number[][] = [];
  const older = {
    setPosition: (...to: number[]) => old.push(to),
    setOrientation: (...to: number[]) => old.push(to),
  };
  listen({ listener: older } as unknown as BaseAudioContext, { x: 4, z: -9, yaw: 0 });
  assert.deepEqual(old, [
    [4, 0, -9],
    [0, 0, -1, 0, 1, 0],
  ]);
});
