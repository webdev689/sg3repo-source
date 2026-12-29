import assert from 'node:assert/strict';
import { test } from 'node:test';
import { controls, hear } from './controls.ts';
import { key, padOf, painted, pointer, runAt, shellAt, VIEW } from './shellForTests.ts';
import { spot, touchButtons } from '../mission/scene/touch.ts';
import { fieldStrip } from '../mission/scene/gear.ts';
import { edges, screenOf } from '../mission/scene/screen.ts';
import { unitOrigin } from '../mission/wrist.ts';
import { withGear } from '../mission/mount.ts';
import { looksBehind } from './seatControls.ts';
import type { FieldRun } from './menuState.ts';
import type { Chair, VehicleState } from '../rules/vehicles.ts';

function driver() {
  return shellAt(
    'operation',
    {
      conquest: {
        exit: { phase: 'locked' },
        posts: [
          { x: 1, z: 2 },
          { x: 10, z: 20 },
        ],
        friends: [],
        armies: [],
        armour: { crews: [], falls: [] },
        use: { does: 'leave', seconds: 0.4, held: 0 },
      },
      ride: { id: 50, boom: [1, 0, 1, 0] },
    } as unknown as Partial<FieldRun>,
    false,
  ).shell;
}

test('a fresh V or D-pad right press changes only the local vehicle camera, including the chase', () => {
  const chase = shellAt('chase', { pursuit: { ride: 1, raiders: [] } } as unknown as Partial<FieldRun>).shell;
  const ride = { id: 51, chair: 'wheel', stuck: 0, tilt: [-1, 1], orbit: 0 } as const;
  const seated = (chair: Chair) => shellAt('operation', { ride: { ...ride, chair } }).shell;
  for (const shell of [driver(), chase, seated('wheel'), seated('gun'), seated('left'), seated('right')]) {
    assert.equal(shell.vehicleThirdPerson, false);
    hear(shell, [key('V'), key('v', true, true), key('v', false)], VIEW);
    assert.equal(shell.vehicleThirdPerson, true);
    controls(shell, padOf([15]));
    controls(shell, padOf([15]));
    assert.equal(shell.vehicleThirdPerson, false);
    controls(shell, padOf());
    controls(shell, padOf([15]));
    assert.equal(shell.vehicleThirdPerson, true);
    assert.deepEqual(shell.take(), {});
    painted(shell);
    assert.ok(touchButtons().some(([name]) => name === 'VIEW'));
  }
});

test('the Codex, pause and films cannot switch the camera, and V still sets the Lobber fuse on foot', () => {
  const shell = driver();
  hear(shell, [key('m'), key('v'), key('v', false)], VIEW);
  controls(shell, padOf([15]));
  assert.ok(shell.wrist.active);
  assert.equal(shell.vehicleThirdPerson, false);
  for (const state of [
    shellAt('operation', { ride: shell.run!.ride!, paused: true }).shell,
    shellAt('depart', { pursuit: { ride: 1, raiders: [] } } as unknown as Partial<FieldRun>).shell,
  ]) {
    hear(state, [key('v')], VIEW);
    controls(state, padOf([15]));
    assert.equal(state.vehicleThirdPerson, false);
  }
  const soldier = shellAt('operation', { gun: 'Lobber' }).shell;
  soldier.action('vehicleView');
  assert.deepEqual(soldier.take(), {});
  hear(soldier, [key('v')], VIEW);
  assert.deepEqual(soldier.take().acts, ['fuse']);
  assert.equal(soldier.vehicleThirdPerson, false);
});

test('the driver can steer, brake, slide, aim and fire at the same time', () => {
  const shell = driver();
  hear(shell, [key('a'), key('s'), key(' '), key('Shift'), key('j'), key('q')], VIEW);
  const keys = controls(shell, null);
  assert.deepEqual([keys.x, keys.z, keys.brake, keys.sprint, keys.fire, keys.aim], [-1, -1, true, true, true, true]);
  assert.ok(!shell.orbitalsOpen);
  const pad = driver();
  const held = controls(pad, padOf([0, 2, 6, 7], [1, -1, -0.7, 0.2]));
  assert.deepEqual([held.x, held.z, held.brake, held.sprint, held.fire, held.aim], [1, 1, true, true, true, true]);
  assert.ok(held.turn < 0 && held.tilt < 0);
  assert.ok(!held.interact);
  assert.ok(controls(pad, padOf([3])).interact);
  assert.ok(!controls(pad, padOf([])).interact);
});

test('the left thumb drives without sliding until the slide control is pressed', () => {
  const shell = driver();
  painted(shell);
  const labels = touchButtons().map((button) => button[4]);
  for (const k of ['brake', 'slide', 'e', 'fire', 'aim']) assert.ok(labels.includes(k), k);
  hear(shell, [pointer('down', 'touch', 60, 310, 0, 1), pointer('move', 'touch', 94, 240, 0, 1)], VIEW);
  const moving = controls(shell, null);
  assert.deepEqual([moving.x, moving.z, moving.sprint], [1, 1, false]);
  hear(shell, [pointer('down', 'touch', 639, 357, 0, 2)], VIEW);
  assert.ok(controls(shell, null).sprint);
});

test('the running gear is shared with the rig without creating a second vehicle or usable door', () => {
  const car = { id: 50 } as VehicleState;
  const gear = { contact: 0.7, arms: 'cannon' };
  const fight = { armour: { crews: [{ id: 50, gear }] } } as unknown as FieldRun['conquest'];
  assert.equal(withGear(car, fight).roam, gear);
  assert.equal(car.roam, undefined);
  assert.equal(withGear(car, undefined), car);
  const other = { ...car, id: 22 };
  assert.equal(withGear(other, fight), other);
});

test('the army walker keeps its pilot controls, independent from the motor pool vehicles', () => {
  const ride = { id: 51, chair: 'wheel', stuck: 0, boom: [7, 0, 4, 0], tilt: [-1, 1], rounds: [120, 240] };
  const car = { id: 51, frame: 'mastiff', roam: { arms: 'machine', sides: [0, 0, 0, 0] } };
  const base = driver().run!;
  const conquest = {
    ...base.conquest,
    armour: { crews: [{ id: 51, pad: 0, side: 'ours' }], falls: [] },
    use: null,
  };
  const pilot = () =>
    shellAt('operation', { ...base, conquest, ride, vehicles: [car] } as unknown as Partial<FieldRun>, false).shell;
  const shell = pilot();
  painted(shell);
  const labels = touchButtons().map((button) => button[0]);
  for (const key of ['BOOST', 'BRACE', 'RUN', 'FIRE', 'AIM', 'OUT']) assert.ok(labels.includes(key));
  assert.ok(!labels.includes('BRAKE') && !labels.includes('SLIDE'));
  hear(shell, [key(' '), key('j'), key('q')], VIEW);
  assert.deepEqual(shell.take().acts, ['jump']);
  const keys = controls(shell, null);
  assert.deepEqual([keys.brake, keys.fire, keys.aim], [false, true, true]);
  hear(shell, [key('c')], VIEW);
  assert.ok(controls(shell, null).brake);
  const pad = pilot();
  const thrust = controls(pad, padOf([0, 7, 10], [-1, -1]));
  assert.deepEqual(pad.take().acts, ['jump']);
  assert.deepEqual([thrust.x, thrust.z, thrust.sprint, thrust.brake, thrust.fire], [-1, 1, true, false, true]);
  assert.ok(controls(pad, padOf([1])).brake);
});

test('View owns the sticks and triggers until the Codex closes, then needs a fresh trigger', () => {
  const shell = driver();
  const run = shell.run!;
  const { wrist } = shell;
  const neutral = { x: 0, z: 0, turn: 0, tilt: 0, sprint: false, aim: false, fire: false };
  assert.deepEqual(controls(shell, padOf([8, 7, 3])), neutral);
  wrist.advance(0.1, run, true, true);
  assert.ok(wrist.raised && !shell.paused);
  assert.deepEqual(controls(shell, padOf([13, 7], [1, 1, 1, 1])), neutral);
  assert.equal(wrist.tracked(run), 1);
  assert.deepEqual(controls(shell, padOf([0, 3, 6, 7, 11])), neutral);
  assert.ok(wrist.zoom);
  assert.deepEqual(controls(shell, padOf([1, 7])), neutral);
  wrist.advance(0.1, run, true, true);
  assert.ok(!wrist.active && !shell.paused);
  assert.equal(wrist.tracked(run), 1);
  assert.deepEqual(shell.take(), {});
  assert.equal(controls(shell, padOf([7])).fire, false);
  controls(shell, padOf());
  assert.equal(controls(shell, padOf([7])).fire, true);
});

test('the mounted strip opens the live chart and its touch targets follow the safe area', () => {
  const shell = driver();
  const run = shell.run!;
  shell.touchMode = true;
  for (const [width, height] of [
    [844, 390],
    [1024, 768],
    [1920, 1080],
    [2560, 1080],
  ] as const) {
    const view = { width, height, ratio: 1, safe: [0, 24, 12, 16] as const };
    const screen = screenOf(view);
    const bounds = edges(screen);
    painted(shell, screen);
    const strip = fieldStrip(run, run.profile, bounds, 'touch');
    assert.deepEqual(
      strip.cells.map((cell) => cell.label),
      ['CODEX'],
    );
    const tap = (x: number, y: number) => {
      const point = [(x * width) / screen.width, (y * height) / screen.height] as const;
      hear(shell, [pointer('down', 'touch', ...point), pointer('up', 'touch', ...point)], view);
      shell.wrist.advance(0.1, run, true, true);
    };
    for (const button of touchButtons()) {
      const [x, y] = spot(button);
      assert.ok(y + button[3] + 4 <= strip.y - 4 || x + button[3] + 4 <= strip.x);
    }
    const buttons = touchButtons();
    const camera = buttons.find(([name]) => name === 'VIEW')!;
    const [x, y] = spot(camera);
    for (const other of buttons) {
      if (other === camera) continue;
      const [otherX, otherY] = spot(other);
      assert.ok(Math.hypot(x - otherX, y - otherY) > camera[3] + other[3] + 8);
    }
    tap(x, y);
    assert.equal(shell.vehicleThirdPerson, true);
    tap(x, y);
    assert.equal(shell.vehicleThirdPerson, false);
    tap(strip.x + (strip.width * strip.scale) / 2, strip.y + strip.height / 2);
    assert.ok(shell.wrist.active);
    const [left, top] = unitOrigin(bounds);
    tap(left + 401, top + 39);
    assert.ok(shell.wrist.zoom);
    tap(left + 698, top + 39);
    assert.ok(!shell.wrist.active && !shell.touches.size);
    assert.deepEqual(shell.take(), {});
    shell.wrist.reset();
  }
});

test('the scripted chase keeps its turret, and damage or a replacement seat releases the Codex', () => {
  const { shell } = shellAt('chase', { pursuit: { ride: 1, raiders: [] } } as unknown as Partial<FieldRun>);
  hear(shell, [key('m')], VIEW);
  controls(shell, padOf([8]));
  assert.equal(shell.wrist.active, false);
  const mounted = driver(),
    run = mounted.run!;
  for (const changed of [
    { ...run, hurt: 1 },
    { ...run, ride: { ...run.ride!, id: 51 } },
  ]) {
    hear(mounted, [key('m')], VIEW);
    assert.equal(mounted.wrist.raised, true);
    mounted.wrist.advance(0.1, changed, true, false);
    assert.equal(mounted.wrist.active, false);
  }
});

test('a closed map releases pedals, repair and camera buttons individually, even after a keyboard close', () => {
  const ride = { id: 51, chair: 'wheel', stuck: 0, tilt: [-1, 1], orbit: 0 } as const;
  const { shell } = shellAt('operation', { ride });
  const run = shell.run!;
  controls(shell, padOf([8]));
  shell.wrist.advance(0.1, run, true, true);
  controls(shell, padOf([0, 2, 4, 5, 6]));
  hear(shell, [key('m')], VIEW);
  shell.wrist.advance(0.1, run, true, true);
  const closed = controls(shell, padOf([0, 2, 4, 5, 6]));
  assert.deepEqual(
    [closed.z, closed.brake, closed.sprint, closed.mend, looksBehind(shell)],
    [0, false, false, false, false],
  );
  controls(shell, padOf([0, 2, 4, 5]));
  const reverse = controls(shell, padOf([0, 2, 4, 5, 6]));
  assert.deepEqual(
    [reverse.z, reverse.brake, reverse.sprint, reverse.mend, looksBehind(shell)],
    [-1, false, false, false, false],
  );
  controls(shell, padOf());
  const pressed = controls(shell, padOf([0, 2, 4, 5]));
  assert.ok(pressed.brake && pressed.sprint && pressed.mend && looksBehind(shell));
});

test('the Codex consumes a held close button and keyboard repeat, and exits at the ejection tick', () => {
  const ride = { id: 51, chair: 'wheel', stuck: 0, boom: [7, 0, 4, 0], tilt: [-1, 1] };
  const { shell } = shellAt('operation', {
    ride,
    vehicles: [{ id: 51, frame: 'mastiff' }],
  } as unknown as Partial<FieldRun>);
  const run = shell.run!;
  controls(shell, padOf([8]));
  shell.wrist.advance(0.1, run, true, true);
  controls(shell, padOf([1, 6, 7]));
  shell.wrist.advance(0.1, run, true, true);
  hear(shell, [key('q', true, true), key('x', true, true)], VIEW);
  const closed = controls(shell, padOf([1, 6, 7]));
  assert.deepEqual([closed.brake, closed.aim, closed.fire, closed.mend], [false, false, false, false]);
  controls(shell, padOf());
  assert.ok(controls(shell, padOf([1])).brake);
  hear(shell, [key('m')], VIEW);
  shell.wrist.advance(0.1, run, true, true);
  assert.ok(shell.wrist.active);
  shell.stepped(runAt('operation'), []);
  assert.ok(!shell.wrist.active && !shell.wrist.zoom);
  assert.deepEqual(shell.take(), {});
});

test('a frozen or hit vehicle snapshot cannot leave the map over the next frame', () => {
  for (const change of [{ dead: true }, { paused: true }, { hurt: 1 }]) {
    const shell = driver();
    shell.wristKey('m');
    shell.wrist.advance(0.1, shell.run!, true, true);
    assert.equal(shell.wrist.progress, 1);
    shell.stepped({ ...shell.run!, ...change }, []);
    assert.equal(shell.wrist.active, false);
  }
});
