import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { ART } from '../../platform/art.ts';
import { style, attireFrom, type Ramp } from './look.ts';
import { garmentOf } from './attire.ts';
import { dressRescue, fieldWear, rescueFit } from './rescueFit.ts';
import { nativeHead, validateRig, wardrobe, type Rig } from './native.ts';
import { carryPose, layDown, pronePose, rescueCell, rescuePose } from './rescueCarry.ts';

type State = Parameters<typeof rescuePose>[0];
type Phase = NonNullable<State['rescue']>['phase'];
const p = { x: 1.2, z: 427.45, vx: 0, vz: 0, yaw: 0, bob: 0 };
const pose = (phase: Phase, age: number, player = p, t = 0) =>
  rescuePose({ step: 'search', rescue: { phase, age }, p: player, t }, 0)!;

test('Hale waits in the wake room, never in practice or an unrelated scene', () => {
  for (const step of ['wake', 'eyes', 'radio'] as const)
    assert.deepEqual(rescuePose({ step, p, t: 0 }, 0), pose('find', 0));
  for (const step of ['title', 'search', 'meeting'] as const) assert.equal(rescuePose({ step, p, t: 0 }, 0), undefined);
  assert.deepEqual(pose('find', 0), { x: 1.2, z: 427.45, cell: 136, grounded: 1 });
});

test('field pickup, travel and set-down follow the casualty, carrier and chosen landing point', () => {
  const fallen = { x: -31, z: 6 };
  const carrier = { ...p, x: 19, z: -9 };
  const drop = { x: 20, z: -8 };
  const lift = { phase: 'lift', age: 0 } as const;
  const lower = { phase: 'lower', age: 1.88 } as const;
  assert.deepEqual(carryPose(lift, carrier, fallen, 0), { ...fallen, cell: 0, grounded: 1 });
  assert.deepEqual(carryPose(lift, carrier, fallen, 0, false), pronePose(fallen));
  assert.deepEqual(carryPose({ phase: 'carry', age: 4 }, carrier, fallen, 0), { x: 19, z: -9, cell: 132, grounded: 0 });
  const halfway = carryPose({ phase: 'lower', age: 0.14 }, carrier, drop, 0)!;
  assert.deepEqual([halfway.x, halfway.z], [19.5, -8.5]);
  assert.deepEqual(carryPose(lower, carrier, drop, 0), { ...drop, cell: 0, grounded: 1 });
  assert.deepEqual(carryPose(lower, carrier, drop, 0, false), pronePose(drop));
});

test('the authored reach and lift play in both directions and line up with idle', () => {
  const lift = Array.from({ length: 126 }, (_, tick) => pose('lift', tick / 60));
  const lower = Array.from({ length: 114 }, (_, tick) => pose('lower', tick / 60));
  const frames = Array.from({ length: 32 }, (_, frame) => frame);
  for (const samples of [lift, lower.reverse()]) {
    assert.deepEqual([...new Set(samples.map(({ cell }) => cell).filter((cell) => cell < 32))], frames);
    assert.equal(samples.find(({ cell }) => cell === 11)!.grounded, 1);
    assert.equal(samples.find(({ cell }) => cell === 25)!.grounded, 0);
  }
  assert.deepEqual(lift.at(-1), pose('carry', 0));
  assert.deepEqual(pose('lower', 1.88, { ...p, x: -1.4, z: 431.2 }), { x: -1.75, z: 430, cell: 0, grounded: 1 });
});

test('carry samples distance and all eight facings, including idle after a turn', () => {
  for (let dir = 0; dir < 8; ++dir) {
    const angle = (dir * Math.PI) / 4;
    const moving = { ...p, vx: Math.sin(angle), vz: Math.cos(angle), x: 0.2, z: 429.5 };
    const distance = (36 * 1.85) / 60;
    for (let frame = 0; frame < 12; ++frame) {
      const bob = ((frame + 0.1) / 12) * 2.35 * distance;
      assert.deepEqual(pose('carry', 15, { ...moving, bob }), {
        x: moving.x,
        z: moving.z,
        cell: 32 + 8 * frame + dir,
        grounded: 0,
      });
    }
    assert.equal(pose('carry', 80, { ...p, yaw: Math.PI - angle }).cell, 128 + dir);
  }
});

test('Hale remains at the mark. His breathing stops before the loss and never restarts', () => {
  for (const phase of ['blast', 'aid', 'revive', 'loss', 'done'] as const) {
    const frames = new Set<number>();
    for (let t = 0; t < 10; t += 0.1) {
      const { x, z, cell } = pose(phase, t, p, t);
      assert.deepEqual([x, z], [-1.75, 430]);
      frames.add(cell);
    }
    assert.deepEqual([...frames], phase === 'blast' ? [136, 137] : [136]);
  }
  assert.equal(pose('revive', 2.5, p, 0.5).cell, 136);
});

// A staged release also checks the real two-plane atlas and all six skin ramps.
const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  test('the staged carry uses the same player appearance at the pickup and carry handoff', () => {
    const [path, digest, size] = ART['mission/crew/carry'];
    const image = readFileSync(join(stage, path));
    assert.equal(image.length, size);
    assert.equal(createHash('sha256').update(image).digest('hex'), digest);
    const bytes = inflateSync(image.subarray(41, 41 + image.readUInt32BE(33)));
    const pitch = 768 * 4;
    const atlas = new Uint8Array(pitch * 2800);
    for (let row = 0; row < 2800; row++) {
      const offset = row * (pitch + 1);
      assert.equal(bytes[offset], 0);
      atlas.set(bytes.subarray(offset + 1, offset + pitch + 1), row * pitch);
    }
    const sheet = new Uint32Array(atlas.buffer);
    const rig = validateRig(JSON.parse(readFileSync(join(stage, ART['mission/crew/rig'][0]), 'utf8')) as Rig);
    const skins = JSON.parse(readFileSync(join(stage, ART['mission/crew/skin'][0]), 'utf8')) as Ramp[];
    function frame(cell: number, skin: number) {
      const pixels = new Uint32Array(96 * 80);
      const head = nativeHead(rig, wardrobe(style({ skin })), cell < 32 ? 0 : cell % 8);
      rescueCell(sheet, cell, pixels, head, skins[skin]!);
      return pixels;
    }
    for (let skin = 0; skin < 6; ++skin) {
      assert.deepEqual(frame(31, skin), frame(128, skin));
      assert.deepEqual(frame(136, skin), frame(136, 0));
      for (let dir = 0; dir < 8; dir++) assert.notDeepEqual(frame(128 + dir, skin), frame(128 + dir, (skin + 1) % 6));
    }
    const rest = frame(136, 0),
      breath = frame(137, 0);
    assert.notDeepEqual(rest, breath);
    for (let i = 0; i < rest.length; ++i)
      if (rest[i] !== breath[i]) assert.ok(i % 96 >= 31 && i % 96 <= 46 && Math.floor(i / 96) < 67);
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });

test('whoever lies on the ground keeps the light off it with the body that is drawn there', () => {
  const body = {} as Parameters<typeof layDown>[1];
  for (const slope of [undefined, () => 0.4]) {
    const calls: Record<string, unknown[]> = {};
    const g = { cam: { x: 0, y: 1.6, z: 3, yaw: 0.4, pitch: -0.3 } } as unknown as Parameters<typeof layDown>[0];
    for (const name of ['contact', 'cast', 'tile'] as const)
      g[name] = (...sent: unknown[]) => void ((calls[name] = sent), assert.ok(Object.keys(calls).length <= 3));
    layDown(g, body, 1.2, 427, 0.03, slope);
    assert.deepEqual(calls['cast']!.slice(0, 4), [body, 1.2, 0.03, 427]);
    assert.equal(calls['tile']![0], body, 'and nothing else is laid under them');
    // The shadow is as wide as the picture is.
    const [left, right] = (calls['tile'] as [unknown, ...number[][]]).slice(1, 3) as number[][];
    const wide = Math.hypot(right![0]! - left![0]!, right![2]! - left![2]!);
    assert.ok(Math.abs(wide - (calls['cast']![4] as number)) < 1e-9);
    assert.equal(calls['contact']!.at(-1), slope);
  }
});

test('in first person the deck and hands exchange Hale once in each direction', () => {
  const deck = (phase: Phase, age: number) => rescuePose({ step: 'search', rescue: { phase, age }, p, t: 0 }, 0, false);
  assert.deepEqual(deck('lift', 0.75), pose('find', 0));
  assert.equal(deck('lift', 0.76), undefined);
  assert.equal(deck('carry', 0.88), undefined);
  assert.equal(deck('lower', 1.16), undefined);
  assert.deepEqual(deck('lower', 1.17), pose('aid', 0));
  assert.deepEqual(deck('revive', 1.2), pose('aid', 0));
});

test('the pair keeps each soldier behind the nearer hands and lets shorter hair reveal the sleeve', () => {
  const face = 18 * 96 + 48;
  const known = (ink: number) => ({
    head: (dir: number) => {
      assert.equal(dir, ink === 8 ? 7 : 2);
      const h = new Uint32Array(96 * 80);
      h[face] = ink;
      return h;
    },
    garment: garmentOf(attireFrom)!,
    skin: [9],
    boots: [1],
  });
  const carrier = (2 << 12) | face;
  const casualty = (1 << 15) | (7 << 12) | face;
  const map = new Uint32Array([
    2,
    16,
    0,
    carrier,
    1,
    casualty,
    2 | (10 << 16),
    0,
    2,
    casualty + 1,
    3,
    carrier,
    3,
    casualty,
    4,
    carrier + 1,
  ]);
  const pixels = new Uint32Array(5);
  dressRescue(map, 0, pixels, known(4), known(8));
  assert.deepEqual([...pixels], [4, 8, 9, 8, 0]);
  assert.throws(() => rescueFit(map.buffer), /Incomplete/);
});

if (stage) {
  test('the staged field rescue keeps both native heads and uniforms through every pose', () => {
    const [path, digest, size] = ART['mission/crew/rescue-fit'];
    const image = readFileSync(join(stage, path));
    assert.equal(image.length, size);
    assert.equal(createHash('sha256').update(image).digest('hex'), digest);
    const map = rescueFit(Uint8Array.from(inflateSync(image)).buffer);
    const rig = validateRig(JSON.parse(readFileSync(join(stage, ART['mission/crew/rig'][0]), 'utf8')) as Rig);
    const member = (outfit: number, hair = 1, beard = 1, headset = 0, skin = 2) =>
      fieldWear(rig, wardrobe(style({ outfit: attireFrom + outfit, hair, beard, headset, skin })));
    const carrier = member(2),
      patient = member(1);
    const paint = (cell: number, by = carrier, other = patient) => {
      const pixels = new Uint32Array(cell < 136 ? 96 * 80 : 288 * 213);
      dressRescue(map, cell, pixels, by, other);
      return pixels;
    };
    // Identical skin. Hair and uniform alone must change what is drawn.
    const curls = member(1, 3),
      hat = member(1, 1, 1, 2),
      coat = member(3),
      bald = member(2, 0);
    for (let cell = 0; cell < 138; ++cell) {
      const ref = paint(cell);
      const diff = (other: Uint32Array) => ref.some((v, i) => v !== other[i]);
      assert.ok(diff(paint(cell, carrier, coat)), 'patient clothing ' + cell);
      if (cell >= 136) assert.deepEqual(paint(cell, bald), ref, 'carrier is out of the ground picture');
      else {
        assert.ok(diff(paint(cell, member(0))), 'carrier clothing ' + cell);
        assert.ok(diff(paint(cell, bald)), 'carrier hair ' + cell);
      }
      assert.ok(diff(paint(cell, carrier, curls)), 'patient hair ' + cell);
      assert.ok(diff(paint(cell, carrier, hat)), 'patient hat ' + cell);
    }
    for (const cell of [0, 16, 31, 32, 36, 128, 132, 136, 137]) {
      assert.notDeepEqual(paint(cell), paint(cell, carrier, member(1, 1, 5)), 'beard ' + cell);
      assert.notDeepEqual(paint(cell), paint(cell, carrier, member(1, 1, 1, 0, 5)), 'skin ' + cell);
    }
    assert.deepEqual(paint(31), paint(128));
    assert.notDeepEqual(paint(136), paint(137));
  });
} else test('the staged field rescue poses', { skip: 'needs STARGRIM_REFERENCE' });
