// A vehicle called down in the real rules, got into and driven through the shell: by keys, by a pad and by touch.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunned, needs } from '../mission/mount.ts';
import { hullGap } from '../mission/repairs.ts';
import type { Run } from '../mission/run.ts';
import { DriveCamera } from '../mission/scene/driveCamera.ts';
import type { StrikeSound } from '../platform/strikeSounds.ts';
import type { MissionInput } from '../rules/input.ts';
import { controls, hear } from './controls.ts';
import { broughtMission } from './deploymentForTests.ts';
import type { FieldRun } from './menuState.ts';
import { gearBeds, motorsHeard } from './motorTrack.ts';
import { looksBehind, seatIn, seatOf } from './seatControls.ts';
import { key, padOf, shellAt, VIEW } from './shellForTests.ts';

const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const FOUR = ['panther', 'meerkatAuto', 'meerkatCannon', 'meerkatLauncher'] as const;

/** The player beside a `which` that has come down, all that was heard on the way, and what plays it on. */
function beside(which: (typeof FOUR)[number] | 'pantherSupply') {
  const { mission, state } = broughtMission(MODULE, [which, ...FOUR.filter((id) => id !== which)].slice(0, 4));
  const heard: StrikeSound[] = [],
    worked = new Set<number>();
  const tick = (held: MissionInput = {}, times = 1, first: MissionInput = {}) => {
    for (let i = 0; i < times; i++) {
      const last = state();
      mission.tick(i ? held : { ...held, ...first });
      heard.push(...motorsHeard(state(), last, mission.events(), () => ({ far: 0, pan: 0 }), worked));
    }
    return state();
  };
  const car = () => state().vehicles?.find(({ roam }) => roam);
  const ahead = state().p.yaw;
  tick({ look: [ahead, -0.12] }, 30, { acts: [{ call: which }] });
  tick({ look: [ahead, -0.12] }, 1, { acts: ['ordnance'] });
  for (let i = 0; i < 600 && !car()?.running; i++) tick();
  for (let i = 0; i < 900 && !state().hatch; i++) {
    const [{ p }, { x, z }] = [state(), car()!];
    tick({ look: [Math.atan2(x - p.x, p.z - z), 0], z: 1 });
  }
  assert.ok(state().hatch, 'it can be got into');
  return { mission, state, tick, car, heard };
}
/** The same at its wheel, after the hold that takes. */
function driving(which: (typeof FOUR)[number]) {
  const game = beside(which);
  for (let i = 0; i < 60 && !game.state().ride; i++) game.tick({ interact: true });
  game.tick();
  const { shell } = shellAt('operation', game.state(), false);
  assert.equal(seatIn(shell.run!)?.chair, 'wheel');
  return { ...game, shell };
}

test('a vehicle comes down, is got into with a hold, and is seen only from outside', () => {
  for (const which of ['panther', 'meerkatCannon'] as const) {
    const { state, tick, car, heard } = driving(which);
    assert.ok(heard.some(({ voice }) => voice === 'called.land') && heard.some(({ voice }) => voice === 'called.jets'));
    tick({ z: -1 }, 90);
    assert.ok(Math.abs(car()!.speed) > 1, `${which} moves`);
    if (which !== 'panther') continue;
    const eye = new DriveCamera();
    for (const back of [false, true]) {
      const seat = seatIn(state())! as { orbit: number };
      const view = eye.view(state() as unknown as Run, car()!, seat, undefined, true, back);
      const { x, z, y } = car()!;
      assert.ok(Math.hypot(view.x - x, view.z - z) > 6 && view.y > y + 1, 'behind it, and over it');
    }
  }
});

test('beside a Panther each key takes its own seat, and in one the same key or E gets out', () => {
  const { state, tick } = beside('panther');
  const { shell } = shellAt('operation', state(), false);
  assert.deepEqual(
    ['g', 'j', 'k', 'l'].map((name) => seatOf(shell, name)),
    ['seatGun', 'seatLeft', 'seatRight', undefined],
  );
  tick({}, 2, { acts: ['seatLeft'] });
  shell.stepped(state(), []);
  assert.equal(seatIn(state())?.chair, 'left');
  assert.deepEqual(
    ['g', 'j', 'k'].map((name) => seatOf(shell, name)),
    [undefined, 'seatLeft', undefined],
  );
  tick({}, 2, { acts: ['seatLeft'] });
  assert.equal(state().ride, undefined);
});

test('beside a damaged Panther, D-pad left takes the Repair Tool out as offered, and then the seat', () => {
  const { state, tick, car } = beside('panther');
  // Its doors reach a little further than the tool.
  for (let i = 0; i < 60 && hullGap(car()!, state().p) > 1.5; i++) tick({ z: 1 });
  for (const [hurt, held, does] of [
    [true, false, 'utility'],
    [true, true, 'seatLeft'],
    [false, false, 'seatLeft'],
  ] as const) {
    const vehicles = state().vehicles!.map((car) => (hurt && car.roam ? { ...car, hp: car.full / 2 } : car));
    const tool = { tool: true, utility: { item: { kind: 'repairTool' }, held }, vehicles };
    const { shell } = shellAt('operation', { ...state(), ...tool } as unknown as Partial<FieldRun>, false);
    controls(shell, padOf([14]));
    assert.deepEqual(shell.take().acts, [does]);
  }
});

test('a Panther with a rack has four seats and no gun, and says what is left on it', () => {
  const { state, tick, car } = beside('pantherSupply');
  assert.deepEqual([car()?.roam?.arms, car()?.roam?.supplies], ['rack', [8, 8]]);
  tick({}, 2, { acts: ['seatGun'] });
  const seat = seatIn(state())!;
  assert.deepEqual([seat.chair, gunned(seat)], ['gun', false]);
  tick({ fire: true }, 30);
  assert.equal(car()!.turret.fired, null);
  const { shell } = shellAt('operation', state(), false);
  assert.equal(seatOf(shell, 'g'), 'seatGun', 'the same key gets out');
});

test('a car has its pedals on the triggers and a tank its gun', () => {
  const [car, tank] = (['panther', 'meerkatAuto'] as const).map((which) => {
    const { shell } = driving(which);
    return controls(shell, padOf([0, 7], [0.6, 0, 0, 0]));
  });
  assert.deepEqual([car!.z, car!.fire, car!.brake, tank!.z, tank!.fire, tank!.brake], [1, false, true, 0, true, true]);
  assert.ok(car!.x > 0.3 && tank!.x > 0.3);
});

test('Q looks behind from the car and aims the gun of the tank', () => {
  for (const [which, back] of [
    ['panther', true],
    ['meerkatCannon', false],
  ] as const) {
    const { shell } = driving(which);
    hear(shell, [key('q')], VIEW);
    assert.equal(looksBehind(shell), back, which);
    assert.equal(controls(shell, null).aim, !back, which);
  }
});

test('belts are heard only as they run, and a cannon loads after it fires', () => {
  const { state, tick, car, heard } = driving('meerkatCannon');
  tick({}, 60);
  let was = car()!;
  tick();
  assert.deepEqual(gearBeds(car()!, was, 1 / 60, 1, 0), []);
  tick({ z: -1 }, 60);
  was = car()!;
  tick({ z: -1 });
  assert.equal(gearBeds(car()!, was, 1 / 60, 1, 0).filter(({ voice }) => voice === 'called.belt').length, 2);
  heard.length = 0;
  tick({ fire: true }, 30);
  assert.deepEqual(
    heard.map(({ voice }) => voice).filter((voice) => voice === 'called.breech' || voice === 'called.shut'),
    ['called.breech', 'called.shut'],
  );
  assert.deepEqual(needs(state()), { mend: false, recover: false });
  const bent = { ...car()!, roam: { ...car()!.roam!, sides: [0.4, 0, 0, 0] as const }, speed: 0 };
  assert.equal(needs({ ...state(), vehicles: [bent] }).mend, true);
});
