import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { VehicleState } from '../../rules/vehicles.ts';
import { hubs, tyreRadius } from '../field/pantherDrive.ts';
import { type Axes, move } from '../field/pantherRig.ts';
import type { G, Model, Point } from '../render/g.ts';
import { fallHeight } from './dropFrame.ts';
import { barrel, bolt, BORE, receiver } from './mastiffGun.ts';
import { metal } from './mastiffMetal.ts';
import { distantArmour } from './vehicleLod.ts';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './mastiffMetal.ts' && context.parentURL?.endsWith('/mastiffRig.ts')) {
      // Only replace the canvas texture. The pilot and observer must use the same real mesh builders.
      const source = JSON.stringify(next(specifier, context).url);
      const code = `export * from ${source}; const texture = {}; export const mastiffSkin = () => texture;`;
      return { url: 'data:text/javascript,' + encodeURIComponent(code), shortCircuit: true };
    }
    if (specifier !== './motorPool.ts') return next(specifier, context);
    const parts = ['hull', 'turret', 'barrel', 'fl', 'fr', 'rl', 'rr'];
    const panther = JSON.stringify(Object.fromEntries(parts.map((part) => [part, { part }])));
    return { url: `data:text/javascript,export const motors={panther:${panther}}`, shortCircuit: true };
  },
});
const { drawVehicle } = await import('./vehicle.ts');
const { motors } = await import('./motorPool.ts');
const { drawFall, falling } = await import('./rounds.ts');

const parked: VehicleState = {
  id: 1,
  frame: 'panther',
  side: null,
  x: 4,
  y: 0,
  z: -7,
  yaw: 0,
  pitch: 0,
  roll: 0,
  hp: 165,
  full: 165,
  running: false,
  speed: 0,
  left: 0,
  right: 0,
  steer: 0,
  braking: 0,
  turret: { yaw: 0, pitch: 0, heat: 0, locked: false, wait: 0, fired: null },
  struck: null,
  wrecked: null,
  roam: { arms: 'roof', springs: [0, 0, 0, 0], sides: [0, 0, 0, 0], dirt: 0, service: 0, crew: 0 },
} as unknown as VehicleState;

test('army vehicles change detail with projected scale but keep the local, close and sighted rigs intact', () => {
  const far = { ...parked, z: -120 };
  for (const [visualTier, limit] of [
    [0, 17],
    [1, 13],
    [2, 9],
  ] as const) {
    const cam = { x: parked.x, y: 2, z: 11, yaw: 0, pitch: 0, visualTier };
    let k = limit - 0.01;
    const view = { cam, project: (x: number, y: number, z: number) => ({ x, y, depth: cam.z - z, k }) };
    assert.equal(distantArmour(view, parked, undefined), false);
    assert.equal(distantArmour(view, far, far.id), false);
    assert.equal(distantArmour(view, { ...far, frame: 'mastiff' }, undefined), false);
    for (const frame of ['panther', 'meerkat'] as const) {
      const car = { ...far, frame };
      k = limit - 0.01;
      assert.equal(distantArmour(view, car, far.id + 1), true);
      k = limit * 1.1;
      assert.equal(distantArmour(view, car, undefined), true, 'a step nearer and back changes nothing');
      k = limit * 1.13;
      assert.equal(distantArmour(view, car, undefined), false);
      k = limit;
      assert.equal(distantArmour(view, car, undefined), false);
    }
  }
});

/** The actual wheel meshes' axes and the number of contact patches on the ground. */
function wheels(car: Partial<VehicleState>) {
  const drawn = new Map<Model, Point>();
  const angles = new Map<Model, number>();
  let contacts = 0;
  const own: Record<string | symbol, unknown> = {
    cam: { x: 0, y: 2, z: 0, yaw: 0, pitch: 0 },
    model: (mesh: Model, axle: Point, up: Point) => {
      drawn.set(mesh, up);
      angles.set(mesh, Math.atan2(axle[2], axle[0]));
    },
    quad: (_a: Point, _b: Point, _c: Point, _d: Point, tint: string) => {
      if (tint === '#181416') contacts++;
    },
  };
  const g = new Proxy(own, { get: (known, key) => known[key] ?? (() => {}) });
  drawVehicle(g as unknown as G, { ...parked, ...car }, 1, true, () => 0);
  const { fl, fr, rl, rr } = motors.panther;
  const parts = [fl, fr, rl, rr] as const;
  return { tops: parts.map((wheel) => drawn.get(wheel)!), turns: parts.map((wheel) => angles.get(wheel)!), contacts };
}

test("a Panther's wheels roll the way it drives", () => {
  for (const [far, ahead] of [
    [0.1, true],
    [-0.1, false],
  ] as const)
    for (const top of wheels({ left: far, right: far }).tops)
      // Its nose is to the north, where z falls.
      assert.equal(top[2] < 0, ahead, `${far} m: ${String(top)}`);
});

test('both steering knuckles follow the driveline turn radius, at speed and at full lock', () => {
  for (const steer of [-1, -0.25, 0.25, 1])
    for (const speed of [-5, 0, 12, 24]) {
      const { turns } = wheels({ steer, speed });
      const curve = Math.tan((steer * 0.48) / (1 + 0.00272 * speed * speed)) / 3.4;
      const [inside, outside] = steer > 0 ? [turns[1]!, turns[0]!] : [turns[0]!, turns[1]!];
      assert(outside * steer > 0 && Math.abs(outside) < Math.abs(inside));
      for (const i of [0, 1]) {
        const across = hubs[i]![1];
        assert.ok(Math.abs(3.4 / Math.tan(turns[i]!) + across - 1 / curve) < 1e-8);
      }
      assert.equal(Math.abs(turns[2]!) + Math.abs(turns[3]!), 0);
    }
});

test('a lifted wheel loses its contact patch before the whole Panther leaves the ground', () => {
  for (const [down, count] of [
    [15, 4],
    [7, 3],
    [6, 2],
    [0, 0],
  ] as const)
    assert.equal(wheels({ roam: { ...parked.roam!, down } }).contacts, count);
  assert.equal(wheels({}).contacts, 4);
  assert.equal(wheels({ roam: { ...parked.roam!, contact: 0 } }).contacts, 0);
  assert.equal(wheels({ roam: { ...parked.roam!, tumbles: true, down: 15 } }).contacts, 0);
});

test('the drop frame carries all four wheels until the Panther touches down', () => {
  const age = 1.6;
  const ground = 6;
  const heights: number[] = [];
  let shadows = 0;
  const own: Record<string | symbol, unknown> = {
    model(mesh: Model, x: Point, y: Point, z: Point, at: Point) {
      const wheel = hubs.find(([id]) => motors.panther[id] === mesh);
      if (wheel) heights.push(move([x, y, z], [wheel[1], tyreRadius, wheel[2]], at)[1]);
    },
    quad() {
      shadows++;
    },
  };
  const g = new Proxy(own, { get: (known, key) => known[key] ?? (() => {}) }) as unknown as G;
  drawFall(g, { frame: parked.frame, side: parked.side }, [0, ground, 0], -0.27, age, age, true, () => {
    throw new Error('the frame is still carrying the wheels');
  });
  assert.equal(heights.length, 4);
  for (const hub of heights) assert.ok(Math.abs(hub - (ground + fallHeight(age)! + tyreRadius)) < 1e-8);
  assert.equal(shadows, 0);
});

test('the roof flash and heat follow the baked barrel tip through recoil and wait for the shot', () => {
  const car = {
    ...parked,
    roll: 0.17,
    pitch: -0.1,
    yaw: 0.81,
    turret: { ...parked.turret, fired: 1, heat: 0.7, yaw: -0.42, pitch: 0.23 },
  };
  const draw = (t: number) => {
    const tips: Point[] = [];
    const hot: Point[] = [];
    const own: Record<string | symbol, unknown> = {
      model(mesh: Model, x: Point, y: Point, z: Point, at: Point) {
        if (mesh === motors.panther.barrel) tips.push(move([x, y, z], [0, 2.519, -1.693], at));
      },
      glow(x: number, y: number, z: number, _r: number, hue: string) {
        if (hue === '#ff6a2c') hot.push([x, y, z]);
      },
    };
    const g = new Proxy(own, { get: (known, key) => known[key] ?? (() => {}) }) as unknown as G;
    const { muzzle } = drawVehicle(g, car, t, true, () => 0);
    assert.equal(tips.length, 1);
    assert.equal(hot.length, 3);
    for (const [i, axis] of muzzle.entries()) {
      assert.ok(Math.abs(axis - tips[0]![i]!) < 1e-8);
      assert.ok(Math.abs(axis - hot[2]![i]!) < 1e-8);
    }
    return muzzle;
  };
  const before = draw(0.95);
  assert.deepEqual(before, draw(1.2));
  assert.notDeepEqual(before, draw(1));
  assert.notDeepEqual(before, draw(1.05));
});

test('only the Panther gunner’s own shell is hidden, with the real muzzle preserved for tracers', () => {
  const car = {
    ...parked,
    yaw: 1.3,
    pitch: -0.1,
    roll: 0.16,
    turret: { ...parked.turret, yaw: 1.6, pitch: 0.19, fired: 0.98 },
  };
  const shown = (gunner?: number) => {
    const calls: string[] = [];
    const pen = {
      cam: { gunner, x: car.x, y: car.y + 2.68, z: car.z, yaw: 1.6, pitch: 0.19 },
      model: () => calls.push('mesh'),
      quad: () => calls.push('shadow'),
      glow: () => calls.push('flare'),
    };
    const mount = drawVehicle(pen as unknown as G, car, 1, true, () => 0);
    return { calls, muzzle: mount.muzzle, gun: mount.gun };
  };
  const sight = shown(car.id);
  assert.deepEqual(sight.calls, []);
  const bystander = shown();
  assert.ok(bystander.calls.includes('mesh') && bystander.calls.includes('flare'));
  assert.deepEqual(shown(car.id + 1), bystander);
  assert.deepEqual(sight.muzzle, bystander.muzzle);
  assert.deepEqual(sight.gun, bystander.gun);
  assert.ok(sight.muzzle.every(Number.isFinite));
});

/** Capture the actual mesh instances sent to the renderer, independently of where the pilot is looking. */
function walker(car: VehicleState, gunner?: number, fov = 1.16) {
  const parts = new Map<Model, { axes: Axes; origin: Point }>();
  let flash = 0;
  const pen = {
    cam: { gunner, x: car.x, y: car.y + 4.04, z: car.z, yaw: 0.4, pitch: -0.06, fov },
    model: (mesh: Model, right: Point, up: Point, back: Point, origin: Point) =>
      parts.set(mesh, { axes: [right, up, back], origin }),
    contact: () => {},
    glow: (_x: number, _y: number, _z: number, size: number) => (flash = Math.max(flash, size)),
  };
  const { gun, muzzle } = drawVehicle(pen as unknown as G, car, 1, true, () => 0);
  return { parts, gun, muzzle, flash };
}

test('the Mastiff pilot sees the real gun traverse and recoil at either zoom, without the surrounding hull', () => {
  const frame = { ...falling({ frame: 'mastiff', side: null }, [4, 2, -7], 1.3, 0), id: 8, pitch: -0.1, roll: 0.16 };
  const outside = walker(frame);
  const meshes = [...outside.parts.keys()];
  // Identify each moving part by geometry, so changing the draw order cannot swap a bolt for another part.
  const meshOf = (build: typeof receiver) => {
    const blank = metal(meshes[0]!.texture, true);
    build(blank);
    const { vertices } = blank.finish();
    const actual = meshes.find(
      (mesh) => mesh.vertices.length === vertices.length && mesh.vertices.every((v, i) => v === vertices[i]),
    );
    assert.ok(actual, build.name);
    return actual;
  };
  const block = meshOf(receiver),
    tube = meshOf(barrel),
    slide = meshOf(bolt);
  for (const [yaw, pitch, fired] of [
    [0.2, -0.21, null],
    [-1.7, 0.36, 0.984],
  ] as const) {
    const pose = { ...frame, turret: { ...frame.turret, yaw, pitch, fired } };
    for (const car of [pose, { ...pose, roam: { ...parked.roam!, arms: 'machine' as const, contact: 1 } }]) {
      const remote = walker(car, car.id + 1);
      assert.ok(remote.parts.size > 3);
      assert.notDeepEqual(remote.gun, outside.gun);
      for (const fov of [1.16, 0.66]) {
        const pilot = walker(car, car.id, fov);
        assert.equal(pilot.parts.size, 3, 'the hull and limbs stay outside the visor');
        if (fired !== null) assert.ok(pilot.flash > 0 && pilot.flash < remote.flash);
        assert.deepEqual(pilot.gun, remote.gun);
        assert.deepEqual(pilot.muzzle, remote.muzzle);
        assert.ok(pilot.muzzle.every(Number.isFinite));
        for (const mesh of [block, tube, slide]) {
          assert.ok(pilot.parts.has(mesh));
          assert.deepEqual(pilot.parts.get(mesh), remote.parts.get(mesh));
        }
        const chamber = pilot.parts.get(block)!;
        const bore = pilot.parts.get(tube)!;
        assert.deepEqual(chamber.axes, remote.gun);
        assert.deepEqual(move(bore.axes, [0, 0, -BORE], bore.origin), pilot.muzzle);
        const travel = fired === null ? 0 : 0.26;
        assert.deepEqual(pilot.parts.get(slide)!.origin, move(chamber.axes, [0, 0, travel], chamber.origin));
      }
    }
  }
});

test('depressing the Mastiff gun never puts a floating grip across the centre of the sight', () => {
  const frame = falling({ frame: 'mastiff', side: null }, [0, 0, 0], 0, 0);
  for (const pitch of [0, -0.435, -0.88]) {
    const car = { ...frame, pitch: 0, roll: 0, turret: { ...frame.turret, yaw: 0, pitch } };
    const pilot = walker(car, car.id);
    // At zero azimuth the vertical centre of the sight is the X = 0 plane at every zoom.
    for (const [{ vertices }, { axes, origin }] of pilot.parts) {
      let insideEdge = Infinity;
      for (let i = 0; i < vertices.length; i += 8) {
        const [x] = move(axes, [vertices[i]!, vertices[i + 1]!, vertices[i + 2]!], origin);
        insideEdge = Math.min(x, insideEdge);
      }
      assert.ok(insideEdge > 0.04, `gun crossed centre at ${pitch} radians`);
    }
  }
});

test('the falling and deployed Mastiff use the same selected hardware that the pilot sees', () => {
  const which = { frame: 'mastiff', side: null } as const;
  const frame = { ...falling(which, [0, 0, 0], 0, 0), id: 13 };
  const silhouettes = new Set<Model>();
  for (const [arms, age, wait, bore] of [
    ['repeater', 0.024, 0.176, 2.64],
    ['siege', 0.49, 1.91, 2.88],
    ['salvo', 0.185, 0.265, 2.12],
  ] as const) {
    const fallingParts = new Set<Model>();
    const g = {
      cam: { x: 0, y: 1, z: 0 },
      rod: () => {},
      glow: () => {},
      model: (mesh: Model) => fallingParts.add(mesh),
    };
    drawFall(g as unknown as G, which, [0, 0, 0], 0, 1.83, 1.83, true, () => 0, { arms });
    const car = { ...frame, roam: { ...parked.roam!, arms, contact: 1 } };
    const ready = walker(car, car.id);
    const [receiver, barrel, action, meter] = [...ready.parts.keys()];
    assert.ok(receiver && barrel && action && meter);
    silhouettes.add(receiver);
    for (const mesh of ready.parts.keys()) assert.ok(fallingParts.has(mesh), arms);
    assert.equal(ready.parts.size, 4);
    assert.deepEqual(ready.muzzle, move(ready.gun, [0, 0, -bore], ready.parts.get(barrel)!.origin));
    for (const pitch of [0, -0.88, 0.32]) {
      const turret = { ...car.turret, pitch, fired: 1 - age, wait, heat: arms === 'siege' ? 0 : 0.67 };
      const witness = walker({ ...car, turret });
      assert.ok(witness.parts.size > ready.parts.size);
      for (const zoom of [1.16, 0.66]) {
        const pilot = walker({ ...car, turret }, car.id, zoom);
        assert.equal(pilot.parts.size, 4);
        assert.deepEqual(pilot.muzzle, witness.muzzle);
        assert.deepEqual(move(pilot.gun, [0, 0, -bore], pilot.parts.get(barrel)!.origin), pilot.muzzle);
        for (const [mesh, transform] of pilot.parts) {
          assert.ok(ready.parts.has(mesh));
          assert.deepEqual(transform, witness.parts.get(mesh));
          const { axes, origin } = transform;
          for (let i = 0; i < mesh.vertices.length; i += 8) {
            const x =
              origin[0] +
              axes[0][0] * mesh.vertices[i]! +
              axes[1][0] * mesh.vertices[i + 1]! +
              axes[2][0] * mesh.vertices[i + 2]!;
            assert.ok(x > 0.04, 'the sight must stay clear');
          }
        }
        const gauge = pilot.parts.get(meter)!;
        assert.ok(gauge.origin[0] > ready.parts.get(meter)!.origin[0], 'the gauge reads the live heat or cycle');
        const block = pilot.parts.get(action)!;
        if (arms === 'salvo') assert.notDeepEqual(block.axes, ready.parts.get(action)!.axes);
        if (arms === 'siege') assert.ok(block.origin[0] > ready.parts.get(action)!.origin[0] + 0.3);
        if (arms === 'repeater' && pitch === 0)
          assert.ok(block.origin[2] > pilot.parts.get(receiver)!.origin[2] + 0.18);
      }
    }
  }
  assert.equal(silhouettes.size, 3);
});
