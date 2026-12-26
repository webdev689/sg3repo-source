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
    const { data, cut, solid, shadow } = cards(
      cam,
      t,
      new Map(),
      start === undefined ? '' : 'envoy',
      [],
      16 / 9,
      start,
    );
    assert.equal(solid - cut, 6);
    assert.equal(shadow - solid, 6);
    assert.equal(data[cut * 12 + 11], 14);
    assert.equal(data[solid * 12 + 11], 15);
    // The caster is the body range, the contact samples that pose's last strip.
    return [data[cut * 12 + 9]! * 128, data[solid * 12 + 7]];
  }
  assert.deepEqual(frames(77.75), [72, 72]);
  assert.deepEqual(frames(77.75, 77.75), [32, 32]);
  assert.deepEqual(frames(79, 77.75), [34, 34]);
  assert.deepEqual(frames(79.25), [72, 72]);
  assert.deepEqual(frames(79.5, 79.5), [32, 32]);
});

test('the sun pivot stays fixed around a resident as the camera turns or moves ahead of them', () => {
  const city = {
    flora: [],
    movers: [],
    glows: [],
    cutData: cuts,
    people: [{ id: 'reader', outfit: 0, track: [[2, -5, 0, 'idle', 0]] }],
  } as unknown as City;
  const cards = sprites(city, 128, 128);
  for (let i = 0; i < 8; i++) {
    const theta = (i * Math.PI) / 4;
    const cam = lens([2 + Math.sin(theta) * 3, 1.6, -5 + Math.cos(theta) * 3], 0, 0, 0, 1);
    const { data, cut, solid, shadow } = cards(cam, 80, new Map(), '');
    assert.equal(solid - cut, 6);
    assert.equal(shadow - solid, 6);
    for (let vertex = cut; vertex < solid; vertex++) {
      const start = vertex * 12;
      // How far along the card the light finds each corner from the feet.
      const [x, , z, toX, pivot, toZ] = data.subarray(start, start + 6) as unknown as number[];
      const local = x! * toZ! - z! * toX! - pivot!;
      const expected = (data[start + 9]! * 128 - (-i & 7) * 4) * (1.72 / 60);
      assert.ok(Math.abs(local - expected) < 1e-6);
    }
  }
});

test('the arrival uses the forming body as its caster and fades its own contact in layer zero', () => {
  const city = { flora: [], movers: [], glows: [], people: [] } as unknown as City;
  const cards = sprites(city, 1, 1);
  const cam = lens([2, 1.6, 0], 0, 0, 0, 1);
  for (const formed of [0, 0.5, 1]) {
    cam.figure = { at: [2, 0.032, -3], formed, energy: 1, portrait: {} as OffscreenCanvas };
    const { data, cut, solid, shadow } = cards(cam, 53, new Map(), '');
    assert.equal(solid - cut, 6);
    assert.equal(shadow - solid, 6);
    assert.equal(data[cut * 12 + 11], 25);
    // Its feet stand two metres along a card that faces down z.
    assert.deepEqual([...data.subarray(cut * 12 + 4, cut * 12 + 6)], [2, 1]);
    assert.deepEqual([...data.subarray(solid * 12 + 3, solid * 12 + 9)], [0, 48, 0, formed, 24, 63]);
  }
  delete cam.figure;
  const empty = cards(cam, 57, new Map(), '');
  assert.equal(empty.cut, empty.solid);
  assert.equal(empty.solid, empty.shadow);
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
          let boots = 0;
          for (let layer = 0; layer < 6; layer++) {
            const sample = poses.readUInt16LE(pose * 12 + layer * 2);
            if (layer === 0) assert.ok(sample, label);
            if (!sample) break;
            const offset = (sample - 1) * 7,
              packed = samples.readUIntLE(offset, 3);
            const w = samples[offset + 3]!,
              h = samples[offset + 4]!;
            assert.ok(w && h && (packed & 4095) + w <= width && (packed >> 12) + h <= height, label);
            const pivotY = samples[offset + 6]! - 8;
            if (pivotY <= h + 1) {
              assert.ok(h >= 2 && Math.abs(pivotY - h) <= 1, label);
              boots++;
            }
          }
          assert.equal(boots, 1, label);
        }
      }
    }
  });
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });

test('adjacent speaking strips keep their full UV spans and their own safe sampling rows', () => {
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
    if (material !== 14) continue;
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
  assert.deepEqual(found, [14, 14]);
});
