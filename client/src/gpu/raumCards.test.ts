import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { ART } from '../platform/art.ts';
import { promenade } from './courtPromenade.ts';
import { terracePlants } from './districtGardens.ts';
import { DistrictMesh } from './districtMesh.ts';
import { shopDesk, shopDoor } from './marketPlan.ts';
import { marketFront } from './marketFronts.ts';
import { residentFrame, sprites } from './raumCards.ts';
import type { City } from './raumData.ts';
import { lens } from './raumPath.ts';
import { courtSun } from './raumShaders.ts';

function bed(name: string) {
  const city = {
    flora: [[1, 0.5, -3, 0.78, 1, name]],
    tex: { [name]: [310, 640, 48, 48] },
    movers: [],
    glows: [],
    people: [],
  } as unknown as City;
  const draw = sprites(city, 1, 1);
  return (t: number, side = false) => {
    const view = side ? lens([6, 1, -3], -Math.PI / 2, 0, 0, 1) : lens([1, 1, 2], 0, 0, 0, 1);
    const { data, cut, solid, shadow } = draw(view, t, new Map(), '');
    assert.equal(cut, 6);
    assert.equal(solid, 6);
    assert.equal(data[11], 23);
    assert.equal(data[9], 310 / 2048);
    assert.equal(data[10], 688 / 2048);
    return data.slice(0, shadow * 12);
  };
}

function edge(points: Float32Array, top: boolean, shadow = false) {
  const a = (shadow ? 6 * 12 : 0) + (top ? 24 : 0);
  const b = a + (top ? 24 : 12);
  return [0, 1, 2].map((j) => (points[a + j]! + points[b + j]!) / 2);
}

test('the light and gust follow each plant from the soil or the hanging rail to its free tips', () => {
  for (const name of ['fern', 'leaf', 'palm', 'mallow', 'amber', 'trailing', 'copper']) {
    const draw = bed(name + '.0');
    const hanging = name === 'trailing';
    const atRest = draw(80);
    for (const points of [atRest, draw(80.5), draw(81, true)]) {
      const [x, y, z] = edge(points, hanging);
      assert.ok(Math.abs(x! - 1) < 1e-6 && Math.abs(z! + 3) < 1e-6);
      assert.equal(y, hanging ? 1.5 : 0.5);
      assert.equal(points[6]! < points[30]!, !hanging);
    }
    assert.notDeepEqual(edge(atRest, !hanging), edge(draw(81), !hanging));
    assert.deepEqual(atRest, draw(80));
  }
});

test('fallen leaves keep their pavement coordinates from both sides of a bed and fruit stays still on display', () => {
  const leaves = bed('litter.1');
  const fruit = bed('fruit.0');
  const flat = leaves(72);
  for (let i = 1; i < flat.length; i += 12) assert.equal(flat[i], 0.5);
  assert.deepEqual(flat, leaves(74, true));
  assert.deepEqual(fruit(72), fruit(74));
});

test('turning the camera turns the cutout without turning the lighting direction or changing its tint', () => {
  for (const name of ['fern', 'leaf', 'palm', 'mallow', 'amber', 'fruit', 'trailing', 'copper']) {
    const draw = bed(name + '.0');
    const front = draw(76),
      side = draw(76, true);
    assert.notDeepEqual(front.slice(0, 3), side.slice(0, 3));
    for (let i = 0; i < 6 * 12; i += 12) {
      assert.deepEqual(front.slice(i + 3, i + 9), side.slice(i + 3, i + 9));
      assert.ok(Math.abs(Math.hypot(...front.slice(i + 3, i + 6)) - 1) < 1e-6);
    }
  }
});

function plants(flora: City['flora'], tex: City['tex']) {
  const city = { flora, tex, movers: [], glows: [], people: [] } as unknown as City;
  const draw = sprites(city, 1, 1);
  return (t: number, side = false, steady = false) => {
    const view = side ? lens([10, 2, 0], -Math.PI / 2, 0, 0, 1) : lens([0, 2, 10], 0, 0, 0, 1);
    const { data, cut, solid, shadow } = draw(view, t, new Map(), '', [], 16 / 9, 0, undefined, steady);
    assert.equal(cut, solid);
    return data.slice(0, shadow * 12);
  };
}

test('a full copper crown bends above a fixed trunk and takes its exact atlas seam into the sun projection', () => {
  const draw = plants([[0, 0.53, 0, 4.604, 4.17, 'copper.0']], { 'copper.0': [813, 1314, 212, 192] });
  const first = draw(69),
    second = draw(70.6);
  assert.equal(first.length, 4 * 72);
  assert.deepEqual(first.slice(0, 72), second.slice(0, 72));
  assert.notDeepEqual(first.slice(72, 144), second.slice(72, 144));
  assert.deepEqual(draw(72, false, true), draw(74, false, true));
  for (const points of [first, second, draw(74, true)]) {
    for (const start of [0, 144]) {
      const vertex = (i: number) => points.slice(start + 12 * i, start + 12 * (i + 1));
      assert.deepEqual(vertex(4), vertex(6));
      assert.deepEqual(vertex(2), vertex(7));
      assert.ok(Number.isInteger(vertex(4)[10]! * 2048));
    }
    for (const start of [0, 72]) {
      const body = edge(points.subarray(start), true);
      const projected = edge(points.subarray(start + 144), true);
      const height = (body[1]! - projected[1]!) / courtSun[1];
      for (const i of [0, 2] as const) assert.ok(Math.abs(body[i]! - height * courtSun[i] - projected[i]!) < 1e-6);
    }
  }
});

test('rail vines keep both upper corners attached while their lower tips flex along the support', () => {
  const draw = plants([[0, 1, 0, 0.56, 1.75, 'trailing.0', 0.24]], { 'trailing.0': [750, 1510, 42, 86] });
  const first = draw(64),
    second = draw(65.3, true);
  assert.equal(first.length, 144);
  assert.deepEqual(first, draw(64, true));
  assert.deepEqual(first.slice(96, 132), second.slice(96, 132));
  assert.notDeepEqual(first.slice(0, 24), second.slice(0, 24));
  for (const points of [first, second]) {
    assert.deepEqual(points.slice(48, 60), points.slice(72, 84));
    assert.deepEqual(points.slice(24, 36), points.slice(84, 96));
    for (let i = 0; i < points.length; i += 12)
      assert.ok(Math.abs(points[i]! * Math.sin(0.24) - points[i + 2]! * Math.cos(0.24)) < 1e-6);
  }
  const original = plants(
    [
      [0, 1, 0, 0.5, 0.6, 'trailing.0'],
      [0.01, 1.1, 0.43, 0.5, 0.5, 'trailing.1'],
    ],
    { 'trailing.0': [750, 1510, 42, 86], 'trailing.1': [796, 1510, 42, 86] },
  );
  assert.deepEqual(original(64), original(64, true));
});

test('the greenhouse, dispensary and waterfront fit vines to the rails and keep low orchard growth inside the seat', () => {
  const city = { movers: [], flora: [], blocks: [], lights: [], tex: {}, glows: [] } as unknown as City;
  const mesh = new DistrictMesh(city, 2, () => [0, 0, 1, 1]);
  terracePlants(city, mesh);
  const [centreX, , centreZ] = mesh.world(5.13, 0, 33.34);
  const orchard = city.flora.filter(([x, , z]) => Math.hypot(x - centreX, z - centreZ) < 1.5);
  assert.equal(orchard.length, 10);
  for (const [x, y, z, w] of orchard) {
    assert.ok(y <= 0.87 && y >= 0.85);
    assert.ok(Math.hypot(x - centreX, z - centreZ) + w / 2 < 0.99);
  }
  promenade(city, mesh, 2, { trim: '#eeeeee', light: '#ffcc55' });
  marketFront(city, new DistrictMesh(city, 1, () => [0, 0, 1, 1], true), 'convenience');
  const vines = city.flora.filter((row) => row[5].startsWith('trailing.'));
  assert.equal(vines.length, 60);
  for (const [x, y, z, w, h, , angle] of vines) {
    assert.ok(Number.isFinite(angle));
    assert.ok(w < h && y > 0);
    const anchor = y + h;
    if (z > 30) assert.ok(Math.abs(anchor - 7.28) < 1e-6 || Math.abs(anchor - 10.58) < 1e-6);
    else if (x < -18) assert.ok(Math.abs(anchor - 0.59) < 1e-6);
    else assert.ok(Math.abs(x + shopDesk + shopDoor + 0.36 - 1.045) < 1e-6);
  }
});

test('both ends of a copper tree project onto the pavement along Sol Court’s sun as the crown moves', () => {
  const tree = bed('copper.2');
  for (const points of [tree(76), tree(76.7, true)]) {
    assert.equal(points[72 + 11], 24);
    assert.deepEqual(points.slice(9, 11), points.slice(81, 83));
    for (const top of [true, false]) {
      const body = edge(points, top);
      const cast = edge(points, top, true);
      const drop = (body[1]! - cast[1]!) / courtSun[1];
      for (const i of [0, 2] as const) assert.ok(Math.abs(body[i]! - drop * courtSun[i] - cast[i]!) < 1e-6);
    }
  }
});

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
