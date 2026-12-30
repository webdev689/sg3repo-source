// A vehicle called down in the real rules, got into and driven through the shell: by keys, by a pad and by touch.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { mastiffs } from '../../../shared/crew/hangar.ts';
import { firstPersonGun, gunned, MASTIFF_STRIDE, mastiffStep, needsRecovery } from '../mission/mount.ts';
import { hullGap } from '../mission/repairs.ts';
import { mastiffArmFor, PIECE } from '../mission/ordnance/clock.ts';
import { Brush, STYLE } from '../mission/ordnance/kit.ts';
import { Ruts } from '../mission/ordnance/ruts.ts';
import { Cards, type StrikeLayer } from '../mission/render/strikeLayer.ts';
import { DUST_FLOATS } from '../mission/render/strikeShader.ts';
import type { Run } from '../mission/run.ts';
import { nameOf } from '../mission/scene/calledVehicles.ts';
import { rideCamera } from '../mission/scene/rideCamera.ts';
import { screenOf } from '../mission/scene/screen.ts';
import { spot, touchButtons } from '../mission/scene/touch.ts';
import { DriveCamera } from '../mission/scene/driveCamera.ts';
import { mastiffFoot } from '../mission/vehicles/mastiffRig.ts';
import type { StrikeSound } from '../platform/strikeSounds.ts';
import type { MissionInput } from '../rules/input.ts';
import type { MissionState } from '../rules/mission.ts';
import type { RoamState } from '../rules/vehicles.ts';
import { controls, hear } from './controls.ts';
import { broughtMission } from './deploymentForTests.ts';
import { motorOf } from './heldTrack.ts';
import type { FieldRun } from './menuState.ts';
import { gearBeds, motorsHeard } from './motorTrack.ts';
import { looksBehind, seatIn, seatOf } from './seatControls.ts';
import { key, padOf, painted, pointer, shellAt, VIEW } from './shellForTests.ts';

const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const FOUR = ['panther', 'meerkatAuto', 'meerkatCannon', 'meerkatLauncher'] as const;
type Armed = (typeof FOUR)[number] | (typeof mastiffs)[number]['id'];

/** The player beside a `which` that has come down, all that was heard on the way, and what plays it on. */
function beside(which: Armed | 'pantherSupply') {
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
  const car = () => state().vehicles?.find(({ side, roam }) => side === null && roam);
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
function driving(which: Armed) {
  const game = beside(which);
  for (let i = 0; i < 60 && !game.state().ride; i++) game.tick({ interact: true });
  game.tick();
  const { shell } = shellAt('operation', game.state(), false);
  assert.equal(seatIn(shell.run!)?.chair, 'wheel');
  return { ...game, shell };
}

test('a driver can still look back at the Panther from the chase camera', () => {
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

test('the Codex stays local in each called vehicle, including every Panther seat', () => {
  for (const which of [...FOUR, ...mastiffs.map(({ id }) => id), 'pantherSupply'] as const) {
    const { state, tick, car } = beside(which);
    const seats = which.startsWith('panther') ? (['seatGun', 'seatLeft', 'seatRight'] as const) : [];
    for (const command of [...seats, null]) {
      if (command) tick({}, 2, { acts: [command] });
      else for (let i = 0; i < 60 && !state().ride; i++) tick({ interact: true });
      const run = tick();
      assert.ok(run.ride, which);
      const { shell } = shellAt('operation', run, false);
      const { wrist } = shell;
      hear(shell, [key('w'), key('m')], VIEW);
      wrist.advance(0.1, run, true, false);
      assert.ok(wrist.progress > 0 && wrist.progress < 1);
      wrist.advance(0.1, run, true, false);
      assert.equal(wrist.progress, 1);
      hear(shell, [key('e'), key('j'), key('g'), key('q'), key('r'), key('t')], VIEW);
      assert.ok(wrist.zoom && !shell.quick.active && !shell.orders.active);
      const input = { ...controls(shell, null), ...shell.take() };
      assert.deepEqual(input, { x: 0, z: 0, turn: 0, tilt: 0, sprint: false, aim: false, fire: false });
      const current = tick(input, 5);
      assert.ok(current.t > run.t && current.ride?.id === run.ride.id);
      assert.equal(car()?.turret.fired, null);
      if (command) {
        const out = tick({}, 2, { acts: [command] });
        assert.equal(out.ride, undefined);
        wrist.advance(0.01, out, true, false);
        assert.ok(!wrist.active && !wrist.zoom);
      } else {
        hear(shell, [key('escape')], VIEW);
        wrist.advance(0.1, current, true, false);
        wrist.advance(0.1, current, true, false);
        assert.ok(!wrist.active && !shell.paused);
        hear(shell, [key('w')], VIEW);
        assert.equal(controls(shell, null).z, 1);
      }
    }
  }
});

test('a car has its pedals on the triggers and a tank its gun', () => {
  const [car, tank] = (['panther', 'meerkatAuto'] as const).map((which) => {
    const { shell } = driving(which);
    hear(shell, [key(' ')], VIEW);
    assert.equal(controls(shell, null).brake, true);
    assert.equal(shell.take().acts, undefined);
    hear(shell, [key(' ', false)], VIEW);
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
  assert.equal(needsRecovery(state()), false);
  const bent = { ...car()!, roam: { ...car()!.roam!, sides: [0.4, 0, 0, 0] as const }, speed: 0 };
  const damaged = { ...state(), vehicles: [bent] };
  assert.equal(needsRecovery(damaged), false);
  assert.equal(needsRecovery({ ...damaged, vehicles: [{ ...bent, roam: { ...bent.roam, tipped: true } }] }), true);
});

/** The room places the pilot on the gun's sight line, before and during zoom. */
function mastiffSight(state: MissionState) {
  const seat = state.ride!;
  assert.ok(firstPersonGun(seat));
  const hull = state.vehicles!.find((car) => car.id === seat.id)!;
  const eye = rideCamera(state as unknown as Run, seat, true, () => 0);
  assert.equal(eye.gunner, hull.id);
  assert.ok(seat.boom[2] > 0);
  assert.deepEqual([eye.x, eye.y, eye.z], [hull.x, hull.y + seat.boom[2], hull.z]);
  return eye;
}

test('each new Mastiff drops with its chosen gun, stock and reload cycle', () => {
  for (const [which, arms, name, rounds] of [
    ['mastiffAuto', 'repeater', 'Mastiff Autocannon', 120],
    ['mastiffCannon', 'siege', 'Mastiff Siege Gun', 20],
    ['mastiffLauncher', 'salvo', 'Mastiff Grenadier', 36],
  ] as const) {
    const { state, tick, car, heard } = driving(which);
    const slot = state().brought![0]!.slot;
    assert.equal(slot, PIECE[which]);
    assert.equal(mastiffArmFor(slot), arms);
    assert.equal(car()!.frame, 'mastiff');
    assert.equal(car()!.roam!.arms, arms);
    assert.equal(nameOf(arms), name);
    mastiffSight(state());
    const ready = seatIn(state())!;
    assert.ok(gunned(ready));
    assert.deepEqual(ready.rounds, [rounds, rounds]);
    tick({ brake: true }, 18);
    assert.ok(car()!.roam!.braced);
    heard.length = 0;
    const shot = seatIn(tick({ brake: true, fire: true }, 5))!;
    assert.ok(gunned(shot));
    assert.deepEqual(shot.rounds, [rounds - 1, rounds]);
    assert.ok(state().rounds?.some((round) => round.arms === arms && round.car === shot.id));
    const reload = heard.filter(({ voice }) => voice === 'called.breech' || voice === 'called.shut');
    if (arms === 'siege') {
      assert.deepEqual(
        reload.map(({ voice }) => voice),
        ['called.breech', 'called.shut'],
      );
      assert.ok(reload[0]!.after! > 0.44 && reload[1]!.after! > 1.95 && reload[1]!.after! < 2.4);
    } else {
      assert.deepEqual(reload, []);
      assert.ok(car()!.turret.heat > 0);
    }
  }
});

test('a Mastiff has one seat, a cockpit sight and its own machine gun on all three controls', () => {
  const { state, tick, car } = beside('mastiff');
  assert.equal(car()?.frame, 'mastiff');
  assert.equal(nameOf(car()!.roam!.arms), 'Mastiff');
  const { shell } = shellAt('operation', state(), false);
  painted(shell);
  assert.deepEqual(
    ['g', 'j', 'k'].map((name) => seatOf(shell, name)),
    [undefined, undefined, undefined],
  );
  for (let i = 0; i < 60 && !state().ride; i++) tick({ interact: true });
  tick({}, 18);
  const seat = seatIn(state())!;
  assert.ok(gunned(seat) && seat.chair === 'wheel');
  assert.deepEqual(seat.rounds, [240, 240]);
  const wide = mastiffSight(state());
  shell.stepped(state(), []);
  hear(shell, [key('d'), key('shift'), key('j')], VIEW);
  const keys = controls(shell, null);
  assert.deepEqual([keys.x, keys.sprint, keys.fire], [1, true, true]);
  hear(shell, [key('d', false), key('shift', false), key('j', false)], VIEW);
  const pad = controls(shell, padOf([1, 6, 7], [-1, 0, 0, 0]));
  assert.deepEqual([pad.x, pad.aim, pad.fire, pad.brake], [-1, true, true, true]);
  tick({ brake: true, aim: true, fire: true }, 30);
  assert.ok(car()!.roam!.braced);
  const close = mastiffSight(state());
  assert.ok(close.fov! < wide.fov! && close.roll === 0);
  const shot = seatIn(state())!;
  assert.ok(gunned(shot) && shot.falls);
  assert.deepEqual(shot.rounds, [234, 240]);
  shell.stepped(state(), []);
  for (const [width, height] of [
    [844, 390],
    [1024, 768],
    [1920, 1080],
    [2560, 1080],
  ] as const) {
    const screen = screenOf({ width, height, ratio: 1, safe: [0, 16, 6, 16] });
    painted(shell, screen);
    const buttons = touchButtons();
    assert.deepEqual(
      buttons.map(([name]) => name),
      ['II', 'VIEW', 'OUT', 'FIRE', 'AIM', 'BRACE', 'RUN', 'BOOST'],
    );
    for (const button of buttons) {
      const [x, y] = spot(button);
      const radius = button[3];
      assert.ok(x + radius <= screen.width - screen.safe[1] && y + radius <= screen.height - screen.safe[2]);
    }
  }
  painted(shell);
  const tap = (name: string, id: number) =>
    pointer('down', 'touch', ...spot(touchButtons().find(([label]) => label === name)!), 0, id);
  hear(shell, [tap('BRACE', 1), tap('FIRE', 2)], VIEW);
  const fingers = controls(shell, null);
  assert.ok(fingers.brake && fingers.fire);
});

test('the Mastiff boosts once per press and can sprint or brace independently on all three controls', () => {
  const { shell, tick, car, heard } = driving('mastiff');
  hear(shell, [key('shift'), key(' '), key(' ', true, true)], VIEW);
  const running = controls(shell, null);
  assert.ok(running.sprint && !running.brake);
  const boost = shell.take();
  assert.deepEqual(boost.acts, ['jump']);
  hear(shell, [key(' ', true, true), key(' ', false), key('shift', false), key('c')], VIEW);
  assert.ok(controls(shell, null).brake);
  assert.equal(shell.take().acts, undefined);
  hear(shell, [key('c', false)], VIEW);
  const pad = padOf([0, 2]);
  const away = controls(shell, pad);
  assert.ok(away.sprint && !away.brake);
  assert.deepEqual(shell.take().acts, ['jump']);
  controls(shell, pad);
  assert.equal(shell.take().acts, undefined);
  assert.ok(controls(shell, padOf([1])).brake);
  assert.ok(controls(shell, padOf([10])).sprint);
  painted(shell);
  const tap = (name: string, id: number) =>
    pointer('down', 'touch', ...spot(touchButtons().find(([label]) => label === name)!), 0, id);
  hear(shell, [tap('BOOST', 1), tap('RUN', 2), tap('FIRE', 3)], VIEW);
  const held = controls(shell, null);
  assert.ok(held.sprint && held.fire && !held.brake);
  assert.deepEqual(shell.take().acts, ['jump']);
  controls(shell, null);
  assert.equal(shell.take().acts, undefined);

  const voices = () => heard.map(({ voice }) => voice);
  assert.deepEqual(voices(), ['called.jets', 'called.land'], 'the delivery has its own single impact');
  heard.length = 0;
  tick(boost);
  assert.ok(car()!.roam!.windup);
  assert.deepEqual(voices(), ['mastiff.preload']);
  tick({}, 6);
  assert.ok(car()!.roam!.jet! > 4.9 && car()!.roam!.vy! > 10);
  assert.deepEqual(voices(), ['mastiff.preload', 'mastiff.jet']);
  for (let i = 0; i < 130 && !car()!.roam!.impact; i++) tick();
  assert.ok(car()!.roam!.impact! > 0 && car()!.roam!.jet! > 0);
  tick({}, 31);
  assert.equal(car()!.roam!.impact, 0);
  assert.deepEqual(voices(), [
    'mastiff.preload',
    'mastiff.jet',
    'mastiff.brake',
    'mastiff.touch',
    'mastiff.lock',
    'mastiff.vent',
  ]);
  assert.ok(heard[4]!.after! > 0 && heard[5]!.after! > heard[4]!.after!, 'the knees lock and vent after contact');
});

test('the Mastiff has two footfalls per stride and an idling turbine when braced', () => {
  const { state, car, tick, heard } = driving('mastiff');
  const start = car()!;
  heard.length = 0;
  tick({ x: -1, sprint: true }, 20);
  const moving = car()!;
  assert.ok(Math.abs(moving.slip) > 2);
  const striding = motorOf(moving, state().p, true, start, 20 / 60);
  assert.ok(striding.some(({ id }) => id === 'legs' + moving.id));
  assert.ok(striding.some(({ voice }) => voice === 'mastiff.drive'));
  // The beacon landed in a narrow lane. Back along the approach to cover more than a stride.
  tick({ z: -1, sprint: true }, 65);
  const travelled = car()!;
  const impacts = heard.filter(({ voice }) => voice === 'mastiff.step');
  assert.ok(impacts.length >= 2);
  assert.equal(impacts.length, Math.floor(mastiffStep(travelled)) - Math.floor(mastiffStep(start)));
  assert.notEqual(impacts[0]!.rate, impacts[1]!.rate);
  tick({ brake: true }, 40);
  heard.length = 0;
  const still = car()!;
  tick({ brake: true }, 40);
  assert.equal(mastiffStep(car()!), mastiffStep(still));
  assert.ok(!heard.some(({ voice }) => voice === 'mastiff.step'));
  assert.ok(!motorOf(car()!, state().p, true, still, 40 / 60).some(({ id }) => id.startsWith('legs')));
});

test('a Mastiff plants separate cleated soles in loose soil at the exact rig positions and leaves no rolling tracks', () => {
  const { car } = driving('mastiff');
  const pilot = car()!;
  const dust = new Cards(DUST_FLOATS, 128);
  const shards = new Cards(DUST_FLOATS, 128);
  const view = { eye: [0, 3, 10], ahead: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0], pixel: 0.001 };
  const ruts = new Ruts(new Brush({ dust, shards, view } as unknown as StrikeLayer), () => 0);
  const bot = {
    ...pilot,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    speed: 6,
    braking: 0,
    roam: { ...pilot.roam!, contact: 1, rough: 0.7, braced: false },
  };
  let time = 0;
  const step = (part: number, change: Partial<RoamState> = {}) => {
    const along = MASTIFF_STRIDE * part;
    const actor = { ...bot, z: -along, left: along, right: along, roam: { ...bot.roam, ...change } };
    ruts.drive([actor], (time += 1 / 60), 1 / 60);
    return actor;
  };
  const pads = () => {
    dust.count = shards.count = 0;
    ruts.draw(time);
    const marks = [];
    for (let i = 0; i < dust.count; i++) {
      const j = i * DUST_FLOATS;
      if (dust.data[j + 13] === STYLE.belt) marks.push([dust.data[j]!, dust.data[j + 2]!] as const);
    }
    return marks;
  };
  step(0.49);
  assert.equal(pads().length, 0);
  for (const [part, side] of [
    [0.5, 1],
    [1, -1],
  ] as const) {
    const planted = step(part);
    const [x, z] = mastiffFoot(planted, side);
    const marks = pads();
    assert.equal(marks.length, part * 4);
    for (const [east, south] of marks.slice(-2)) {
      assert.ok(Math.abs(x - east) < 0.001 && Math.abs(z - south) < 0.55);
    }
    assert.ok(shards.count > 0);
    step(part);
    assert.equal(pads().length, marks.length);
  }
  const crouch = step(1.5, { windup: 0.5 });
  const flight = step(2, { jet: 4.8, contact: 0 });
  assert.equal(pads().length, 4);
  for (const actor of [crouch, flight]) {
    const sounds = motorsHeard(
      { t: time, vehicles: [actor] },
      { t: 0, vehicles: [bot] },
      [],
      () => ({ far: 7, pan: 0.4 }),
      new Set(),
    );
    assert.equal(sounds.length, 1);
    assert.equal(sounds[0]!.voice, actor === crouch ? 'mastiff.preload' : 'mastiff.jet');
    assert.equal(sounds[0]!.pan, 0.4);
    assert.ok(!gearBeds(actor, bot, 1 / 60, 1, 0).some(({ id }) => id.startsWith('legs')));
  }
  const touchdown = step(2.5, { jet: 3.6, impact: 0.6, settle: 1 });
  const soles = pads().slice(4);
  assert.equal(soles.length, 4, 'a simultaneous step and touchdown plant exactly two cleated soles');
  for (const side of [-1, 1]) {
    const [x, z] = mastiffFoot(touchdown, side);
    assert.equal(soles.filter(([east, south]) => Math.abs(x - east) < 0.001 && Math.abs(z - south) < 0.55).length, 2);
  }
  step(2.5, { jet: 3.6, impact: 0.6, settle: 1 });
  const settling = step(3, { jet: 3.5, impact: 0.48, settle: 0.8 });
  assert.equal(pads().length, 8, 'the settling legs leave no extra marks');
  const steps = motorsHeard(
    { vehicles: [settling], t: time },
    { vehicles: [touchdown], t: 0 },
    [],
    () => ({ far: 0, pan: 0 }),
    new Set(),
  );
  assert.deepEqual(steps, [], 'or sounds');
  assert.ok(!gearBeds(settling, bot, 1, 1, 0).some(({ id }) => id.startsWith('legs')), 'and the pistons rest');
  step(3.5, { jet: 3.1 });
  assert.equal(pads().length, 10, 'normal steps resume as the jets recharge');
  ruts.reset();
  assert.equal(pads().length, 0);
});

test('only the pilot hears the Mastiff reserve and spent warnings, once per crossing', () => {
  const { state, car } = driving('mastiff');
  const run = state(),
    ride = run.ride;
  assert.ok(ride && gunned(ride));
  const left = (rounds: number) => ({ ...run, ride: { ...ride, rounds: [rounds, 240] as const } });
  const cues = (was: number, now: number) =>
    motorsHeard(left(now), left(was), [], () => ({ far: 10, pan: 1 }), new Set());
  assert.deepEqual(
    cues(49, 48).map((cue) => [cue.voice, cue.far, cue.pan]),
    [['mastiff.low', 0, 0]],
  );
  assert.deepEqual(cues(48, 47), []);
  assert.deepEqual(
    cues(1, 0).map((cue) => cue.voice),
    ['mastiff.empty'],
  );
  assert.deepEqual(cues(0, 0), []);
  const outside = { t: run.t, vehicles: [car()!] };
  assert.deepEqual(
    motorsHeard(left(0), outside, [], () => ({ far: 0, pan: 0 }), new Set()),
    [],
  );
});
