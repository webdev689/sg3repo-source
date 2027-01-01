import assert from 'node:assert/strict';
import { test } from 'node:test';
import { courtHeight, courtSeats, seatedAt } from '../gpu/courtAnnex.ts';
import type { City } from '../gpu/raumData.ts';
import type { Aboard } from '../mission/keel/keel.ts';
import { deckClearance } from '../mission/scene/cameraClearance.ts';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import type { Platform } from '../platform/platform.ts';
import type { HomeFrame } from './homeInput.ts';
import { HomeRoute } from './homeRoute.ts';
import { CommanderView } from './commanderView.ts';
import { CommanderLens, courtClearance, type Clearance } from './commanderLens.ts';
import { basis, project } from '../mission/render/geometry.ts';
import { fileOf, key, shellAt, VIEW } from './shellForTests.ts';

const profile = fileOf({ save: 'orbit', cleared: true });
const eye = { x: 0, y: 1.65, z: -6.15, yaw: 0, pitch: -0.13 };
const open = [1.54, 1.54] as const;
const crew: Aboard = () => ({ figures: [], gaps: open });

test('the same view follows the commander between the deck and the first and later Court visits', async () => {
  for (const step of ['orbit', 'meeting'] as const) {
    const { shell } = shellAt(step, { age: 18, paused: step === 'meeting', profile }, false);
    const page = { view: VIEW, pad: null, lock() {}, menus() {}, sound: { score() {} } } as unknown as Platform;
    const home = new HomeRoute(page, () => Promise.resolve({ draw() {}, canBoard: () => false }));
    assert.equal(home.commander.third, true);
    if (step === 'orbit') {
      home.deckInput(shell, REF_SCREEN, 0, [key('v')]);
      assert.equal(home.commander.third, false);
    }
    home.enter(shell);
    await Promise.resolve();
    home.step(shell, 1.5, [key('v')]);
    home.step(shell, 57, []);
    assert.equal(home.commander.third, step === 'meeting');
    home.step(shell, 0, [key('v')]);
    assert.equal(home.commander.third, step === 'orbit');
    home.step(shell, 0, [key('v', false), key('Tab')]);
    home.step(shell, 0, [key('v')]);
    assert.equal(home.commander.third, step === 'orbit', 'directory owns input');
    home.stop(shell);
    assert.equal(home.commander.third, step === 'orbit');
  }
});

test('a tight pressure seal clips the full path, including a shoulder outside a partial opening', () => {
  const end = { x: 0.54, y: 2.36, z: -3.2 };
  assert.equal(deckClearance(eye, end, [], open), 1);
  assert.ok(deckClearance(eye, end, [], [0, 0]) < 0.3);
  assert.ok(deckClearance(eye, end, [], [0.24, 1.54]) < 0.3);
  assert.equal(deckClearance(eye, end, [], [0.55, 0]), 1);
  assert.ok(deckClearance({ ...eye, z: 4 }, { ...end, z: 7 }, [], [1.54, 0]) < 0.3);
});

test('a turned counter between clear endpoints stops the camera before its near edge', () => {
  const from = { x: 0, y: 1.39, z: 20 };
  const to = { ...from, y: 2.1, z: 23 };
  const obstacle = { x: 0, z: 21.9, w: 2, d: 0.05, c: Math.SQRT1_2, s: Math.SQRT1_2 };
  const room = courtClearance(from, to, [obstacle], [], false);
  const expected = (1.9 - (obstacle.d / 2 + 0.22) * Math.SQRT2) / 3;
  assert.ok(Math.abs(room - expected) < 1e-8);
  assert.equal(courtClearance(from, to, [], [], false), 1);
});

test('first person uses the original moving eye, seat and crew without a second body', () => {
  const view = new CommanderView();
  view.toggle();
  const { shell } = shellAt('orbit', { profile });
  assert.deepEqual(view.deck(shell.run!, eye, open, crew, false), { aboard: crew });
  const frame = { time: 70, steady: false, look: profile.look } as HomeFrame;
  const player = { ...eye, bob: Math.PI / 2, z: 20 };
  const road = view.court(player, frame, undefined, undefined, 0, {} as City, [], 16 / 9);
  assert.deepEqual(road.cam.eye, [0, 1.65 + 0.027, 20]);
  assert.equal(road.figure, undefined);
  const seat = courtSeats[0]!;
  const { x, z } = seatedAt(seat);
  const sat = view.court({ ...player, bob: 0 }, frame, seat, undefined, 0, {} as City, [], 16 / 9);
  assert.deepEqual(sat.cam.eye, [x, courtHeight(x, z) + 1.16, z]);
  assert.equal(sat.yaw, seat.yaw);
});

test('scripted shots, practice, missions and missing deck state keep their own camera', () => {
  const view = new CommanderView();
  const { shell } = shellAt('orbit', { profile });
  const run = shell.run!;
  for (const other of [
    { ...run, step: 'search' as const },
    { ...run, step: 'boarding' as const },
    { ...run, step: 'meeting' as const },
    { ...run, dead: true },
    { ...run, profile: fileOf({ cleared: true, practice: true }) },
  ])
    assert.deepEqual(view.deck(other, eye, open, crew, false), { aboard: crew });
  assert.deepEqual(view.deck(run, eye, open, undefined, false), { aboard: undefined });
  assert.equal(view.third, true);
});

test('a seated orbit clears its bench but stops at the next counter, a rail and rising ground', () => {
  const from = { x: 0, y: 1.02, z: 20 };
  const to = { x: 0, y: 1.18, z: 23 };
  const bench = { x: 0, z: 20, w: 2.38, d: 0.72, c: 1, s: 0 };
  const bar = { ...bench, z: 22, d: 0.08 };
  assert.equal(courtClearance(from, to, [bench], [], true), 1);
  const near = courtClearance(from, to, [bench, bar], [], true);
  assert.ok(Math.abs(near * 3 - 1.74) < 1e-6);
  const moved = courtClearance(from, to, [bench, { ...bar, z: 22.01 }], [], true);
  assert.ok(Math.abs((moved - near) * 3 - 0.01) < 1e-6);
  // The south rail remains on either side of the open Union Avenue approach.
  assert.equal(courtClearance({ ...from, z: 24 }, { ...to, z: 27 }, [], [], true), 1);
  const rail = courtClearance({ ...from, x: 6, z: 24 }, { ...to, x: 6, z: 27 }, [], [], true);
  assert.ok(Math.abs(24 + 3 * rail - 25.11) < 0.001);
  assert.ok(courtClearance({ x: 9.5, z: -76, y: 1 }, { x: 12.5, z: -76, y: 0.5 }, [], [], true) < 0.6);
});

test('the lens stays above the backrest at every seat through the entire look range', () => {
  for (const seat of courtSeats) {
    const { x, z } = seatedAt(seat);
    const ground = courtHeight(x, z);
    for (const turn of [-Math.PI, -1.46, 0, 1.46, Math.PI]) {
      for (const pitch of [-1.32, 0, 1.37]) {
        const player = { ...eye, x, z, pitch, yaw: seat.yaw + turn };
        const lens = new CommanderLens();
        const camera = lens.place(player, ground, true, (a, b) => courtClearance(a, b, [], [], true), 0, true, true);
        assert.ok(camera && camera.y >= ground + 1);
        assert.ok(camera.y - courtHeight(camera.x, camera.z) >= 0.22);
      }
    }
  }
});

test('cover retracts immediately and needs a clear margin before returning to third person', () => {
  const lens = new CommanderLens();
  const shot = (metres: number, steady = true) =>
    lens.place({ ...eye, pitch: 0 }, 0, false, (a, b) => Math.min(1, metres / (b.z - a.z)), 0.01, steady, false);
  assert.ok(shot(2.5));
  assert.equal(shot(0.99, false), undefined);
  assert.equal(shot(1.12), undefined);
  assert.ok(shot(1.25));
  assert.ok(shot(1.12));
  const free = shot(3, false)!;
  assert.ok(Math.abs(free.z - eye.z - 1.195) < 0.001);
});

test('a grazing view at a pressure jamb keeps all four corners of the turning card in frame', () => {
  for (const yaw of [0, 1.396, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    for (const pitch of [-1.32, -0.13, 0, 0.8, 1.37]) {
      const lens = new CommanderLens();
      const clear: Clearance = (a, b) => deckClearance(a, b, [], open);
      const camera = lens.place({ ...eye, yaw, pitch }, 0, false, clear, 0, true, true);
      assert.ok(camera);
      const radius = Math.hypot(camera.x - eye.x, camera.z - eye.z);
      for (const w of [-0.735, 0.735]) {
        const x = eye.x + (w * (camera.z - eye.z)) / radius,
          z = eye.z - (w * (camera.x - eye.x)) / radius;
        for (const y of [0, 1.96]) {
          const point = project(camera, basis(camera), x, y, z, 768, 432);
          assert.ok(point.depth > 0.09 && point.x > 0 && point.x < 768 && point.y > 0 && point.y < 432);
        }
      }
    }
  }
});
