import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { Arms, Chair, RoundState, ShellState, VehicleState } from '../../rules/vehicles.ts';
import { SCALE } from '../field/meerkatGauge.ts';
import type { Camera, Model, Point } from '../render/g.ts';
import type { Run } from '../run.ts';
import type { Frame } from './frame.ts';

// Stand in for the fetched meshes only. Observe which pieces reach the renderer from both live scene passes.
registerHooks({
  resolve(specifier, context, next) {
    const code = (source: string) => ({
      url: 'data:text/javascript,' + encodeURIComponent(source),
      shortCircuit: true,
    });
    if (specifier.endsWith('/motorPool.ts'))
      return code(
        'const make = p => new Proxy({}, { get: (_,part) => ({part:p+part,texture:{},vertices:new Float32Array(24)}) });' +
          'export const motors={panther:make(""),meerkat:make("")}, distantMotors={panther:make("far/"),meerkat:make("far/")};' +
          'export const loadMotors=async()=>{};',
      );
    if (specifier.endsWith('/cabin.ts'))
      return code(
        'export const cabinReady=()=>true, loadCabin=async()=>{},loadWheel=async()=>{};' +
          'export const insideOf=(g,c,t,chair,hand)=>({shell:{part:"cabin/"+(chair??"outside")+"/"+c.roam.crew+"/"+!!hand},fill(){}});',
      );
    if (specifier.endsWith('/vehicleOpticsCase.ts'))
      return code('export const opticsReady=()=>true,warmOptics=()=>{},clearsBrow=()=>true;');
    return next(specifier, context);
  },
});
class Canvas {
  readonly getContext = () => ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(4 * w * h) }),
    putImageData: () => {},
    fillRect: () => {},
  });
}
globalThis.OffscreenCanvas = Canvas as unknown as typeof OffscreenCanvas;
const { setFrame } = await import('./frame.ts');
const { REF_SCREEN } = await import('./screen.ts');
const { drawCalled } = await import('./calledVehicles.ts');
const { drawArmour } = await import('./conquestArmour.ts');
const { rideCamera } = await import('./rideCamera.ts');
const { falling } = await import('../vehicles/rounds.ts');

function draw(
  arms: Arms,
  changes: {
    off?: number;
    time?: number;
    drop?: boolean;
    called?: boolean;
    foe?: boolean;
    chair?: Chair;
    gun?: boolean;
    shot?: boolean;
    dead?: boolean;
    supplies?: readonly [number, number];
    legacy?: boolean;
    outside?: boolean;
    rounds?: RoundState[];
    shells?: ShellState[];
    close?: number;
    look?: readonly [number, number];
    attitude?: readonly [number, number, number];
    age?: number;
  } = {},
) {
  const { off = 15, time = 10, drop, called, foe, chair, gun, shot, dead, supplies, legacy } = changes;
  const frame =
    arms === 'roof' || arms === 'rack'
      ? 'panther'
      : arms === 'cannon' || arms === 'auto' || arms === 'launcher'
        ? 'meerkat'
        : 'mastiff';
  const walker = frame === 'mastiff';
  const side = foe ? 'theirs' : 'ours';
  const spot: Point = [0, 0, -off];
  const kit = { ...(!legacy && { arms }), ...(supplies && { supplies }) };
  const raw = falling({ frame, side: foe ? 'Crimson' : 'Jovian', ...kit }, spot, 0, 0);
  const gear = {
    arms,
    crew: 15,
    sides: [0, 0, 0, 0],
    grade: [0, 0],
    contact: 1,
    dirt: 0,
    springs: Array(10).fill(0),
    ...(supplies && { supplies }),
  };
  const carried = walker || called;
  const hull = {
    ...raw,
    id: 7,
    yaw: changes.attitude?.[0] ?? 0,
    pitch: changes.attitude?.[1] ?? 0,
    roll: changes.attitude?.[2] ?? 0,
    running: !dead,
    wrecked: dead ? time - 2 : null,
    turret: { ...raw.turret, fired: shot ? time - (changes.age ?? 0.04) : null },
    ...(carried && { roam: gear }),
  } as VehicleState;
  const crew = {
    id: 7,
    side,
    pad: null,
    duty: 'hold',
    charge: 0,
    tracer: [0, 1, -110],
    ...(!carried && !legacy && { gear }),
  };
  const falls = drop ? [{ frame, side, x: 0, z: -off, yaw: 0, at: time - 1.8, ...kit }] : [];
  const conquest = {
    ours: 'Jovian',
    theirs: 'Crimson',
    armour: { crews: [crew], shells: changes.shells ?? [], falls },
  };
  const ride = gun
    ? {
        id: 7,
        boom: [0, 0, frame === 'panther' ? 2.679 : walker ? 4.04 : 3.56, 0],
        close: changes.close ?? 0,
        target: [0, 2, -80],
      }
    : chair
      ? { id: 7, chair, orbit: 0 }
      : undefined;
  const run = {
    craters: [],
    t: time,
    vehicles: drop ? [] : [hull],
    rounds: changes.rounds,
    p: { x: 0, y: 1.6, z: 0, yaw: changes.look?.[0] ?? 0, pitch: changes.look?.[1] ?? 0 },
    soldier: { bionicArm: true },
    conquest,
    ride,
    shake: 0,
    recoil: 0,
  } as unknown as Run;
  const streaks: { tail: Point; head: Point; radius: number }[] = [];
  const flash: Point[] = [];
  const models: string[] = [],
    traces: string[] = [],
    racks: number[] = [];
  const deck: Point[] = [];
  let marks = 0,
    shadows = 0;
  const pen = {
    cam: { x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0, fov: 1 } as Camera,
    project: () => ({ k: 550 / off }),
    contact: () => shadows++,
    quad: () => shadows++,
    rod: (tail: Point, head: Point, radius: number, c: string) => {
      if (c === '#221d1b') return;
      traces.push(c);
      streaks.push({ tail, head, radius });
    },
    glow: (x: number, y: number, z: number, _radius: number, c: string) => {
      if (c === '#ffb863' || c === '#fff1c9') flash.push([x, y, z]);
    },
    model: (mesh: Model & { part?: string }, x: Point, y: Point, z: Point, base: Point) => {
      if (mesh.part === 'hull' || mesh.part?.startsWith('cabin/outside/')) deck.push(x, y, z, base);
      models.push(mesh.part ?? 'mesh');
      if (!mesh.part && arms === 'rack') racks.push(mesh.vertices.length);
    },
  };
  const g = new Proxy(pen, { get: (own, key) => own[key as keyof typeof own] ?? (() => undefined) });
  setFrame({
    g,
    run,
    prefs: { steady: true },
    profile: { steel: true, drill: true },
    screen: REF_SCREEN,
    vehicleThirdPerson: changes.outside,
    field: { height: () => 0, solids: [] },
  } as unknown as Frame);
  if (run.ride) pen.cam = rideCamera(run, run.ride, true, () => 0);
  const army = drawArmour(
    () => marks++,
    () => true,
  );
  drawCalled(army?.tip);
  return { models, marks, shadows, traces, racks, cam: pen.cam, streaks, flash, deck };
}

test('army drops and ground crews use the same nine fittings, with one hull per vehicle', () => {
  for (const arms of ['roof', 'rack', 'auto', 'cannon', 'launcher', 'machine', 'repeater', 'siege', 'salvo'] as const) {
    const ground = draw(arms),
      air = draw(arms, { drop: true });
    assert.equal(ground.marks, 1);
    assert.equal(air.marks, 0);
    assert.ok(ground.shadows > 0, arms);
    if (arms === 'rack') assert.deepEqual(air.racks, ground.racks);
    else if (arms === 'roof' || arms === 'auto' || arms === 'cannon' || arms === 'launcher') {
      const gun = arms === 'roof' ? 'barrel' : arms + 'Gun';
      for (const shot of [ground, air]) assert.equal(shot.models.filter((m) => m === gun).length, 1, arms);
    } else {
      assert.ok(ground.models.length > 9);
      assert.equal(ground.models.length, air.models.length);
    }
  }
});

test('army and called Roof fire exactly one tracer in the right colour, ballistic weapons and racks none', () => {
  for (const called of [false, true])
    for (const foe of [false, true]) {
      const shot = draw('roof', { shot: true, called, foe });
      assert.deepEqual(shot.traces, foe ? ['#ff8238', '#fff0c0'] : ['#ffd27a', '#ffffff']);
      assert.equal(shot.marks, foe ? 0 : 1);
    }
  for (const arms of ['rack', 'machine', 'repeater', 'siege', 'salvo', 'auto', 'launcher', 'cannon'] as const)
    assert.deepEqual(draw(arms, { shot: true, foe: true }).traces, [], arms);
});

test('a takeover hides the local seat and the gunner sees no duplicate Panther or seated head', () => {
  for (const chair of ['wheel', 'gun', 'left', 'right'] as const) {
    const { models, cam } = draw('rack', { chair, called: chair === 'wheel' });
    assert.equal(cam.cabin, 7);
    assert.ok(models.includes('cabin/' + chair + '/15/' + (chair === 'wheel')), models.join());
    assert.ok(!models.includes('barrel'));
  }
  for (const called of [true, false]) {
    const roof = draw('roof', { gun: true, called, shot: true });
    assert.equal(roof.cam.gunner, 7);
    assert.deepEqual(roof.models, ['hull', 'mesh', 'mesh', 'barrel', 'mesh']);
    assert.deepEqual(roof.traces, ['#ffd27a', '#ffffff']);
    for (const arms of ['auto', 'cannon', 'launcher'] as const) {
      const tank = draw(arms, { gun: true, called, shot: true });
      // A single deck behind the matching mantlet, tube and procedural sleeve.
      assert.deepEqual(tank.models, [arms + 'Mount', arms + 'Gun', 'mesh', 'hull', 'mesh', 'mesh']);
    }
  }
});

test('the roof sight and periscope keep the exterior hull scale and bearing through traverse, bank and zoom', () => {
  for (const arms of ['roof', 'cannon', 'launcher', 'auto'] as const) {
    for (const called of [true, false]) {
      const attitude = [1.25, -0.08, 0.09] as const;
      const wide = draw(arms, { called, attitude, gun: true, outside: true });
      const scale = arms === 'roof' ? 1 : SCALE;
      assert.equal(wide.deck.length, 4);
      for (const axis of wide.deck.slice(0, 3)) assert.ok(Math.abs(Math.hypot(...axis) - scale) < 1e-9);
      assert.deepEqual(wide.deck[3], [0, 0, -15]);
      for (const close of [0, 0.5, 1])
        for (const yaw of [0, 1.25, 2.8, -1.8]) {
          const sight = draw(arms, { called, attitude, gun: true, close, look: [yaw, 0] });
          assert.deepEqual(sight.deck, wide.deck);
          assert.deepEqual([sight.cam.x, sight.cam.y, sight.cam.z], [0, arms === 'roof' ? 2.679 : 3.56, -15]);
        }
    }
  }
});

test('old defaults, field LOD, wrecks and the physical rack survive a handover', () => {
  assert.ok(draw('launcher', { legacy: true }).models.includes('cannonGun'));
  assert.ok(draw('auto', { off: 130, foe: true }).models.includes('far/autoGun'));
  assert.ok(draw('launcher', { dead: true }).models.includes('launcherGun'));
  const bare = draw('rack').racks[0]!;
  const full = draw('rack', { supplies: [6, 6] }).racks[0]!;
  assert.ok(full > bare);
  assert.deepEqual(draw('rack', { supplies: [6, 6], called: true }).racks, [full]);
  assert.deepEqual(draw('rack', { supplies: [6, 6], drop: true }).racks, [full]);
  assert.deepEqual(draw('rack', { supplies: [6, 6], dead: true }).racks, [full]);
});

test('leaving the cabin and gun stations for third person restores exactly one occupied hull', () => {
  for (const chair of ['wheel', 'gun', 'left', 'right'] as const) {
    const { models, cam } = draw('rack', { chair, outside: true });
    assert.equal(cam.cabin, undefined);
    assert.ok(models.includes('cabin/outside/15/false'), models.join());
    assert.ok(!models.includes('barrel'));
  }
  const roof = draw('roof', { gun: true, outside: true });
  assert.equal(roof.cam.gunner, undefined);
  assert.equal(roof.models.filter((name) => name === 'barrel').length, 1);
  for (const arms of ['auto', 'cannon', 'launcher', 'machine', 'repeater', 'siege', 'salvo'] as const) {
    const third = draw(arms, { gun: true, outside: true });
    assert.equal(third.cam.gunner, undefined);
    assert.deepEqual(third.models, draw(arms).models, arms);
  }
});

// The two flash centres are 0.2 and 0.1 gun lengths ahead. Measure the visible muzzle
// from the discharge, without using the renderer’s own tracer attachment as the reference.
function checkLaunch({ streaks, flash }: ReturnType<typeof draw>) {
  assert.equal(flash.length, 2);
  const lip = flash[1]!.map((v, i) => 2 * v - flash[0]![i]!);
  const { tail, head, radius } = streaks[0]!;
  assert.ok(tail.every((v, i) => Math.abs(v - lip[i]!) < 1e-8));
  assert.notDeepEqual(head, tail);
  assert.ok(radius > 0 && radius < 0.01);
}

test('only the firing hull connects its live round to the barrel, at both magnifications', () => {
  for (const arms of ['auto', 'cannon', 'launcher', 'machine', 'repeater', 'siege', 'salvo'] as const) {
    const round: RoundState = { id: 33, car: 7, arms, born: 10, at: [0, 3, -21], speed: [0, 1, -110] };
    // A different projectile can have the same serial as the local hull. Old snapshots have no firing hull at all.
    const other = { ...round, id: 7, car: 8, born: 9.99 };
    const legacy = { id: 8, arms, born: other.born, at: other.at, speed: other.speed };
    for (const called of [true, false])
      for (const close of [0, 1]) {
        const firing = { called, close, shot: true, gun: true, age: 0, rounds: [round, other, legacy] };
        const seen = draw(arms, firing);
        assert.equal(seen.streaks.length, 6);
        checkLaunch(seen);
        assert.deepEqual(seen.streaks[0]!.head, round.at);
        const outside = draw(arms, { ...firing, outside: true });
        assert.deepEqual(seen.streaks.slice(2), outside.streaks.slice(2));
        // At range the streak has cleared the optic. Its position and size are the same from either seat.
        const far = { ...round, at: [0, 3, -90] as const };
        const later = { ...firing, time: 10.65, age: 0.65, rounds: [far] };
        assert.deepEqual(draw(arms, later).streaks, draw(arms, { ...later, outside: true }).streaks);
      }
  }
});

test('a commandeered field cannon keeps the committed shell head and ignores a simultaneous enemy shell', () => {
  const shell: ShellState = { car: 7, from: [0, 2.7, -19], to: [0, 0, -91], born: 10, lands: 10.8 };
  const shot = { gun: true, shot: true, age: 1 / 60, time: 10 + 1 / 60, shells: [shell, { ...shell, car: 8 }] };
  const sight = draw('cannon', shot);
  const outside = draw('cannon', { ...shot, outside: true });
  assert.equal(sight.streaks.length, 4);
  checkLaunch(sight);
  assert.deepEqual(sight.streaks[0]!.head, outside.streaks[0]!.head);
  assert.deepEqual(sight.streaks.slice(2), outside.streaks.slice(2));
});
