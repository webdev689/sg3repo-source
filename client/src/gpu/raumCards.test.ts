import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { ART } from '../platform/art.ts';
import { residentFrame, sprites } from './raumCards.ts';
import type { City } from './raumData.ts';
import { lens } from './raumPath.ts';

// Four frames in each facing. The horizontal atlas coordinate identifies the pose.
const clip = (start: number) => Array.from({ length: 32 }, (_unused, i) => start + i);
const cuts: City['cutData'] = {
  clips: [{ idle: clip(0), talk: clip(32), read: clip(64), wave: clip(96) }],
  periods: { idle: 4, talk: 2, read: 3, wave: 1 },
  aliases: { wristMap: 'read' },
  once: ['wave'],
  poses: Array.from({ length: 128 }, (_unused, i) => String.fromCharCode(i + 1) + '\0'.repeat(11)).join(''),
  samples: Array.from({ length: 128 }, (_unused, i) => String.fromCharCode(i, 0, 0, 1, 1, 48, 8)).join(''),
};

test('A completed gesture returns to frame zero and runs at the idle cadence', () => {
  const wave = (age: number) => residentFrame(cuts, 0, 'wave', -1, age);
  assert.equal(wave(0.99), 127);
  assert.equal(wave(1), 28);
  assert.equal(wave(1.75), 28);
  assert.equal(wave(2), 29);
  assert.equal(wave(5), 28);
  assert.equal(residentFrame(cuts, 0, 'missing', 7, 2), 30);
});

test('A conversation starts on its own clock and the shadow follows the same pose and facing', () => {
  const city = {
    flora: [],
    movers: [],
    glows: [],
    cutData: cuts,
    people: [{ id: 'envoy', outfit: 0, track: [[0, 0, Math.PI / 2, 'wristMap', 0]] }],
  } as unknown as City;
  const cards = sprites(city, 128, 128);
  const cam = lens([0, 1.6, 3], 0, 0, 0, 1);
  function frames(t: number, start?: number) {
    const { data } = cards(cam, t, new Map(), start === undefined ? '' : 'envoy', [], 16 / 9, start);
    const drawn = [];
    for (let k = 0; k < data.length; k += 12 * 6) {
      const material = data[k + 11];
      if (material === 14 || material === 18) drawn.push(data[k + 9]! * 128);
    }
    return drawn;
  }
  assert.deepEqual(frames(77.75), [72, 72]);
  assert.deepEqual(frames(77.75, 77.75), [32, 32]);
  assert.deepEqual(frames(79, 77.75), [34, 34]);
  assert.deepEqual(frames(79.25), [72, 72]);
  assert.deepEqual(frames(79.5, 79.5), [32, 32]);
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('Every staged Sol Court resident has the assigned animations and valid atlas layers in all eight directions', () => {
    const file = gunzipSync(readFileSync(join(stage, ART['raum/scene'][0])));
    const { people, cutData } = JSON.parse(file.toString('utf8', 4, 4 + file.readUInt32LE())) as City;
    const atlas = readFileSync(join(stage, ART['raum/actors'][0]));
    const width = atlas.readUInt32BE(16),
      height = atlas.readUInt32BE(20);
    const poses = Buffer.from(cutData.poses, 'base64'),
      samples = Buffer.from(cutData.samples, 'base64');
    assert.ok(people.length >= 32);
    for (const { id, outfit, track } of people) {
      const actions = new Set(track.map((row) => row[3]));
      assert.ok(
        [...actions].some((name) => name !== 'idle'),
        id,
      );
      actions.add('idle').add('talk');
      for (const action of actions) {
        const key = cutData.aliases[action] ?? action;
        const list = cutData.clips[outfit]?.[key],
          period = cutData.periods[key];
        const label = id + ' / ' + action;
        assert.ok(list?.length && list.length % 8 === 0, label);
        assert.ok(period && period > 0, label);
        const count = list.length / 8;
        for (let i = 0; i < list.length; i++) {
          const t = (((i % count) + 0.5) * period) / count;
          const pose = residentFrame(cutData, outfit, action, Math.floor(i / count), t);
          assert.equal(pose, list[i], label);
          for (let layer = 0; layer < 6; layer++) {
            const sample = poses.readUInt16LE(pose * 12 + layer * 2);
            if (layer === 0) assert.ok(sample, label);
            if (!sample) break;
            const offset = (sample - 1) * 7,
              packed = samples.readUIntLE(offset, 3);
            const w = samples[offset + 3]!,
              h = samples[offset + 4]!;
            assert.ok(w && h && (packed & 4095) + w <= width && (packed >> 12) + h <= height, label);
          }
        }
      }
    }
  });

test('adjacent speaking strips and shadows keep their full UV spans and their own safe sampling rows', () => {
  // A six-row face and a one-row collar meet at the same physical seam,
  // but their two source rectangles are separated by transparent space.
  const city = {
    flora: [],
    movers: [],
    glows: [],
    cutData: {
      ...cuts,
      clips: [{ talk: Array(8).fill(0) }],
      poses: String.fromCharCode(1, 0, 2, 0) + '\0'.repeat(8),
      samples: String.fromCharCode(3, 2 << 4, 0, 8, 6, 52, 68, 8, 12 << 4, 0, 8, 1, 52, 62),
    },
    people: [{ id: 'envoy', outfit: 0, track: [[0, 0, 0, 'talk', 0]] }],
  } as unknown as City;
  const cards = sprites(city, 64, 64);
  const view = lens([0, 1.58, 2.18], 0, 0, 0, 0.5);
  const { data } = cards(view, 81, new Map(), 'envoy', [], 16 / 9, 80);
  const found = [];
  for (let start = 0; start < data.length; start += 72) {
    const material = data[start + 11];
    if (material !== 14 && material !== 18) continue;
    const [left, first, last]: readonly [number, number, number] =
      found.length % 2 ? ([8, 12, 13] as const) : ([3, 2, 8] as const);
    found.push(material);
    const rows = [];
    for (let offset = start; offset < start + 72; offset += 12) {
      assert.equal(data[offset + 6], 1);
      assert.equal(data[offset + 7], left * 4096 + left + 7);
      assert.equal(data[offset + 8], first * 4096 + last - 1);
      rows.push(data[offset + 10]! * 64);
    }
    assert.deepEqual([Math.min(...rows), Math.max(...rows)], [first, last]);
  }
  assert.deepEqual(found, [14, 14, 18, 18]);
});
