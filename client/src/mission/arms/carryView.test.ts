import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { ART } from '../../platform/art.ts';
import { rescuePose } from '../crew/rescueCarry.ts';
import { basis, project } from '../render/geometry.ts';
import type { Run } from '../run.ts';
import { rescueCamera } from '../scene/rescueCamera.ts';
import { bayCarry, releaseWeight, takeWeight } from '../recovery.ts';
import { floor, type Contacts } from './carryBody.ts';
import { carryMotion as motion, carryPlane, scoop } from './carryView.ts';

type State = Parameters<typeof rescuePose>[0];
type Phase = NonNullable<State['rescue']>['phase'];
const still = { x: 1.2, z: 427.45, yaw: 0, bob: 0, vx: 0, vz: 0 };
const deck = { x: 384, y: 300, k: 245, depth: 1.2 };
const resting: Contacts = [
  [38, 64],
  [56, 64],
];
const seated: Contacts = [
  [38, 38],
  [56, 35],
];
const state = (phase: Phase, age: number, p = still, t = 2): State => ({
  step: 'search',
  rescue: { phase, age },
  p,
  t,
});
const carryMotion = (
  scene: Pick<State, 'step' | 'rescue' | 't'> & { p: Pick<State['p'], 'vx' | 'vz' | 'bob'> },
  steady: boolean,
) => motion(scene, steady, bayCarry(scene));
const pose = (phase: Phase, age: number) => carryMotion(state(phase, age), false)!;
const stride = 2.35 * 36 * floor.unit;
const walking = (step: number) => ({ ...still, vx: -0.8, vz: 1.1, bob: (stride * (step + 0.25)) / 12 });

test('carry hands stay clear of the revive hold, blast and unrelated mission steps', () => {
  for (const phase of ['find', 'blast', 'aid', 'revive', 'loss', 'done'] as const)
    assert.equal(carryMotion(state(phase, 0), false), undefined);
  assert.equal(carryMotion({ ...state('carry', 1), step: 'wake' }, false), undefined);
  assert.equal(carryMotion({ step: 'search', p: still, t: 0 }, false), undefined);
});

test('switching views during pickup or set-down samples the same passenger frame on every tick', () => {
  for (const [phase, ticks] of [
    ['lift', 126],
    ['lower', 114],
  ] as const) {
    const seen = new Set<number>();
    for (let i = 0; i <= ticks; i++) {
      const run = state(phase, i / 60);
      const first = carryMotion(run, false)!;
      const paired = rescuePose(run, 0)!;
      // Pickup frame 31 is the idle drawing. The paired view can turn during this hold.
      assert.equal(first.slot === 44 ? 31 : first.slot, paired.cell >= 128 ? 31 : paired.cell);
      seen.add(first.slot);
      assert.deepEqual(carryMotion(run, false), first);
    }
    assert.equal(seen.size, 33);
  }
  assert.deepEqual(pose('lift', 2.1), pose('carry', 0));
  assert.deepEqual(pose('lower', 0), pose('carry', 600));
});

test('a complete loaded stride follows distance in both views and steady mode holds the resting pose', () => {
  const rest = carryMotion(state('carry', 0), true)!;
  assert.equal(rest.slot, 44);
  assert.equal(rest.breath, 0);
  for (let i = 0; i < 24; i++) {
    const run = state('carry', i * 0.03, walking(i), i * 0.2);
    const first = carryMotion(run, false)!;
    assert.equal(first.slot, 32 + (i % 12));
    for (const heading of [0, 1.3, Math.PI]) {
      const paired = rescuePose(run, heading)!;
      assert.equal(Math.floor((paired.cell - 32) / 8), first.slot - 32);
    }
    assert.deepEqual(carryMotion(run, true), rest);
    assert.deepEqual(carryMotion({ ...run, rescue: { phase: 'carry', age: 200 } }, false), first);
  }
  assert.notEqual(carryMotion(state('carry', 0, still, 0.5), false)!.breath, 0);
  assert.equal(carryMotion(state('lift', 0.3), true)!.reach, pose('lift', 0.3).reach);
});

test('open palms slide in from below, cup under the load and withdraw only after the landing', () => {
  for (const right of [false, true]) {
    function palm(phase: 'lift' | 'lower', age: number) {
      const m = pose(phase, age);
      return scoop(m, carryPlane(m, deck, 192, 108, 0, resting), resting, 108, right);
    }
    const start = palm('lift', 0),
      approach = palm('lift', 0.4),
      hold = palm('lift', takeWeight);
    assert.ok(start.y > 108 && start.reach === 0);
    assert.ok(start.y > approach.y && approach.y > hold.y && !approach.cup);
    assert.equal(hold.side, right ? -1 : 1);
    assert.ok((hold.x - approach.x) * hold.side > 0);
    assert.ok(hold.cup && hold.reach === 1 && hold.size > 0);
    assert.deepEqual(palm('lower', releaseWeight), hold);
    assert.equal(palm('lower', 1.9).reach, 0);
    for (const [phase, ticks] of [
      ['lift', 126],
      ['lower', 114],
    ] as const) {
      const sequence = Array.from({ length: ticks }, (_, i) => palm(phase, i / 60).cup);
      if (phase === 'lower') sequence.reverse();
      const turn = sequence.indexOf(true);
      assert.ok(turn > 0 && sequence.slice(turn).every(Boolean));
    }
  }
});

test('the passenger meets the projected floor tile at both exchanges, including tall and wide displays', () => {
  for (const [phase, age] of [
    ['lift', takeWeight],
    ['lower', releaseWeight],
  ] as const) {
    const m = pose(phase, age);
    assert.equal(m.pass, 0);
    const before = rescuePose(state(phase, age - 1 / 60), 0, false);
    const after = rescuePose(state(phase, age + 1 / 60), 0, false);
    assert.equal(!!before, phase === 'lift');
    assert.equal(!!after, phase === 'lower');
    for (const [w, h] of [
      [192, 108],
      [192, 174],
      [288, 108],
    ] as const)
      for (const k of [170, 245, 391]) {
        const projected = { k, x: w * 2 + 7, y: h * 2 + 91, depth: 1.2 };
        const plane = carryPlane(m, projected, w, h, -0.62, resting);
        assert.equal(plane.bank, 0);
        for (const [x, y] of resting) {
          assert.ok(
            Math.abs(4 * (plane.x + plane.scale * x) - projected.x - (x - floor.centre) * k * floor.unit) < 1e-7,
          );
          assert.ok(Math.abs(4 * (plane.y + plane.scale * y) - projected.y - (y - floor.foot) * k * floor.unit) < 1e-7);
        }
      }
  }
  const held = pose('carry', 1);
  const view = carryPlane(held, deck, 192, 108, 0, seated);
  const away = carryPlane(held, { x: -250, y: 70, k: 30, depth: 10 }, 192, 108, 0, seated);
  assert.ok(Math.abs(view.x - away.x) + Math.abs(view.y - away.y) + Math.abs(view.scale - away.scale) < 1e-7);
});

test('the camera projects a continuous pull to more than 2.5 times contact scale, then reverses it', () => {
  // A curled body gets shorter. Measure the scale of a fixed feature, not
  // the distance between the boots and the head or the cropped sprite width.
  for (const [w, h] of [
    [192, 108],
    [192, 174],
    [288, 108],
  ] as const) {
    for (const steady of [false, true]) {
      const scale = (phase: 'lift' | 'lower', age: number) => {
        const lift = phase === 'lift';
        const p = { ...still, y: 1.61, pitch: 0, ...(lift ? {} : { x: -1.4, z: 431.2 }) };
        const scene = state(phase, age, p);
        const cam = rescueCamera(scene as Run, steady)!;
        const point = project(
          cam,
          basis(cam),
          lift ? 1.2 : -1.75,
          lift ? 0.012 : 0.045,
          lift ? 427.45 : 430,
          w * 4,
          h * 4,
        );
        return carryPlane(carryMotion(scene, steady)!, point, w, h, p.pitch, seated).scale;
      };
      const chest = scale('lift', 2.1);
      const ground = scale('lift', takeWeight);
      assert.ok(chest > 2.5 * ground);
      assert.ok(chest > 2.5 * scale('lower', releaseWeight));
      assert.ok(Math.abs(chest - scale('lower', 0)) < 1e-6);
      for (const phase of ['lift', 'lower'] as const) {
        const start = phase === 'lift' ? takeWeight : releaseWeight;
        const end = phase === 'lift' ? 2.1 : 0;
        let previous = scale(phase, start);
        for (let i = 1; i <= 90; i++) {
          const current = scale(phase, start + ((end - start) * i) / 90);
          assert.ok(current >= previous - 1e-5 && current < previous * 1.06, phase + ' tick ' + i);
          previous = current;
        }
      }
    }
  }
});

test('the lift folds both forearms inward and carries the wrists below the lens', () => {
  const reach = pose('lift', takeWeight);
  const held = pose('carry', 0);
  for (const [w, h] of [
    [192, 108],
    [192, 174],
    [288, 108],
    [120, 108],
  ] as const) {
    const view = carryPlane(held, deck, w, h, 0, seated);
    const near = carryPlane(reach, deck, w, h, 0, resting);
    assert.ok(held.fold === 1 && reach.fold === 0);
    assert.ok(view.scale >= 5.75 * Math.min(w / 192, h / 108));
    assert.ok(view.y + seated[0][1] * view.scale > h + 28 * view.zoom);
    for (const right of [false, true]) {
      const hand = scoop(held, view, seated, h, right);
      const extended = scoop(reach, near, resting, h, right);
      const anchor = view.x + view.scale * seated[right ? 1 : 0][0];
      assert.ok(hand.side * (hand.x - anchor) > 5 * view.zoom);
      assert.ok(hand.side * (hand.angle + view.bank - extended.angle) > 0.25);
    }
  }
});

// Read only the release builder's unfiltered, single-IDAT RGBA8 pages.
const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  const source = (name: 'mission/arms/palms' | 'mission/crew/cradle' | 'mission/crew/wrists') => {
    const [path, digest, size] = ART[name];
    const data = readFileSync(join(stage, path));
    assert.equal(data.length, size);
    assert.equal(createHash('sha256').update(data).digest('hex'), digest);
    return data;
  };
  function pixels(image: Buffer, w: number, h: number) {
    assert.equal(image.readUInt32BE(16), w);
    assert.equal(image.readUInt32BE(20), h);
    const rows = inflateSync(image.subarray(41, 41 + image.readUInt32BE(33)));
    const pitch = w * 4 + 1;
    assert.equal(rows.length, h * pitch);
    for (let y = 0; y < h; y++) assert.equal(rows[y * pitch], 0);
    return (x: number, y: number) => rows.readUInt32BE(y * pitch + 1 + 4 * x);
  }

  const closeup = pixels(source('mission/crew/cradle'), 2304, 1440);
  const native = (x: number, y: number) => closeup(3 * x + 1, 3 * y + 1);
  test('every centre sample at chest distance matches the original passenger-only rescue frames', () => {
    const original = Buffer.alloc(768 * 480 * 4);
    for (let y = 0; y < 480; y++) for (let x = 0; x < 768; x++) original.writeUInt32BE(native(x, y), 4 * (y * 768 + x));
    assert.equal(
      createHash('sha256').update(original).digest('hex'),
      '485ea3f2acd98a31c9e4aa0aff0acdfa48068ab5d46a04a8c2312e9530e20c21',
    );
  });

  test('each native palm and forearm registers at the same pivot for all six skin tones and steel', () => {
    const pixel = pixels(source('mission/arms/palms'), 256, 756);
    const shapes: string[] = [];
    for (const col of [0, 1]) {
      const colors = new Set<string>();
      for (let tone = 0; tone < 7; tone++) {
        const at = (x: number, y: number) => pixel(x + 128 * col, y + 108 * tone);
        assert.equal(at(96, 20) & 255, 255);
        const alpha = Buffer.alloc(128 * 108),
          palette = new Set<number>();
        for (let y = 0; y < 108; y++)
          for (let x = 0; x < 128; x++) {
            const rgba = at(x, y);
            alpha[y * 128 + x] = rgba & 255;
            if (rgba) palette.add(rgba);
          }
        assert.ok(alpha.subarray(107 * 128).some(Boolean));
        assert.ok(palette.size > 8);
        colors.add([...palette].sort().join());
        const mask = createHash('sha256').update(alpha).digest('hex');
        if (!tone) shapes.push(mask);
        assert.equal(mask, shapes[col]);
      }
      assert.equal(colors.size, 7);
    }
    assert.notEqual(shapes[0], shapes[1]);
  });

  test('both projected wrists stay on the passenger throughout pickup, twelve steps and rest', () => {
    const contacts = JSON.parse(source('mission/crew/wrists').toString()) as Contacts[];
    const pixel = native;
    assert.equal(contacts.length, 45);
    assert.deepEqual(contacts[31], contacts[44]);
    for (const [slot, pair] of contacts.entries()) {
      assert.equal(pair.length, 2);
      assert.ok(pair[0][0] < pair[1][0]);
      for (const [u, v] of pair) {
        assert.ok(u > 0 && u < 96 && v > 0 && v < 80);
        // A supporting wrist can sit just under the silhouette. Its palm must overlap it.
        let touches = 0;
        for (let y = Math.floor(v) - 3; y <= Math.ceil(v) + 3; y++)
          for (let x = Math.floor(u) - 3; x <= Math.ceil(u) + 3; x++) {
            if (pixel(96 * (slot % 8) + x, 80 * Math.floor(slot / 8) + y) & 255) touches++;
          }
        assert.ok(touches > 0, 'detached wrist at slot ' + slot);
      }
    }
  });

  test('the full-sized passenger leaves the top half clear across all steps and aspect ratios', () => {
    const contacts = JSON.parse(source('mission/crew/wrists').toString()) as Contacts[];
    const steps = Array.from({ length: 12 }, (_, i) => carryMotion(state('carry', 1, walking(i)), false)!);
    for (const m of [pose('carry', 1), ...steps]) {
      // Project the actual alpha mask. Checking the wrist position alone
      // misses the shoulder rising through the centre during a stride.
      const left = 288 * (m.slot % 8),
        top = 240 * Math.floor(m.slot / 8);
      for (const [w, h] of [
        [192, 108],
        [240, 108],
        [288, 108],
        [192, 145],
      ] as const)
        for (const sign of [-1, 1]) {
          const view = carryPlane({ ...m, breath: sign }, deck, w, h, sign, contacts[m.slot]!);
          const cos = Math.cos(view.bank),
            sin = Math.sin(view.bank);
          const cx = view.x + 46.5 * view.scale,
            cy = view.y + 38 * view.scale;
          let highest: number = h,
            count = 0;
          for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
              const dx = (x + 0.5 - cx) / view.scale,
                dy = (y + 0.5 - cy) / view.scale;
              const u = Math.floor(3 * (46.5 + dx * cos + dy * sin)),
                v = Math.floor(3 * (38 + dy * cos - dx * sin));
              if (u < 0 || v < 0 || u >= 288 || v >= 240 || !(closeup(left + u, top + v) & 255)) continue;
              highest = Math.min(highest, y);
              count++;
            }
          assert.ok(highest >= h / 2, 'shoulder at ' + highest + ' in slot ' + m.slot);
          assert.ok(
            count > w * 108 * 0.21 && count < w * 108 * 0.38,
            'visible area at ' + w + ' by ' + h + ' slot ' + m.slot + ' = ' + count / (w * 108),
          );
        }
    }
  });

  test('both forearms are visible during the scoop and maintain contact after settling below the lens', () => {
    const contacts = JSON.parse(source('mission/crew/wrists').toString()) as Contacts[];
    const palm = pixels(source('mission/arms/palms'), 256, 756);
    const lift = Array.from({ length: 81 }, (_, i) => pose('lift', takeWeight + i / 60));
    const steps = Array.from({ length: 12 }, (_, i) => carryMotion(state('carry', 1, walking(i)), false)!);
    for (const m of [...lift, ...steps]) {
      const pair = contacts[m.slot]!;
      const view = carryPlane(m, deck, 192, 108, 0, pair);
      for (const right of [false, true]) {
        const hand = scoop(m, view, pair, 108, right);
        assert.ok(hand.cup);
        const cos = Math.cos(hand.angle),
          sin = Math.sin(hand.angle);
        const cx = view.x + 46.5 * view.scale,
          cy = view.y + 38 * view.scale;
        let covered = 0,
          visible = 0;
        // Follow actual skin pixels through the wrist pivot, depth mask and shared bank.
        for (let y = 0; y < 108; y += 2)
          for (let x = 0; x < 128; x += 2) {
            if (!(palm(128 + x, y) & 255)) continue;
            const dx = (x - 96) * hand.side * hand.size;
            const dy = (y - 20) * hand.size;
            const px = Math.round(hand.x) + dx * cos - dy * sin;
            const py = Math.round(hand.y) + dx * sin + dy * cos;
            if (m.fold > 0 && py < hand.cutoff) continue;
            const u = Math.floor((3 * (px - view.x)) / view.scale);
            const v = Math.floor((3 * (py - view.y)) / view.scale);
            if (
              u >= 0 &&
              u < 288 &&
              v >= 0 &&
              v < 240 &&
              closeup(288 * (m.slot % 8) + u, 240 * Math.floor(m.slot / 8) + v) & 255
            ) {
              covered++;
              continue;
            }
            const sx = cx + (px - cx) * Math.cos(view.bank) - (py - cy) * Math.sin(view.bank);
            const sy = cy + (py - cy) * Math.cos(view.bank) + (px - cx) * Math.sin(view.bank);
            if (sx >= 0 && sx < 192 && sy >= 0 && sy < 108 && y > 20) visible++;
          }
        if (m.settle === 1) assert.equal(visible, 0);
        assert.ok(
          covered > 4 && (m.settle > 0 || visible > 4),
          'support at slot ' + m.slot + ' right ' + right + ' covered ' + covered + ' visible ' + visible,
        );
      }
    }
  });
}

test('field carries use the original cradle and stride clock independently of the search scene', () => {
  const p = { ...walking(7), x: 14, z: -2 };
  const field = { p, t: 9 };
  for (const phase of ['lift', 'carry', 'lower'] as const) {
    const age = phase === 'lift' ? 1.42 : 0.4;
    const sample = motion(field, false, { phase, age });
    assert.ok(sample);
    assert.deepEqual(sample, carryMotion(state(phase, age, p, field.t), false));
  }
  assert.equal(motion(field, false, undefined), undefined);
});
