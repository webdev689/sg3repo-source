import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { MASTIFF_RECHARGE, type VehicleState } from '../../rules/vehicles.ts';
import { hubs, tyreRadius } from '../field/pantherDrive.ts';
import { type Axes, move } from '../field/pantherRig.ts';
import { dot, sub } from '../ordnance/kit.ts';
import type { Camera, G, Model, Point } from '../render/g.ts';
import { basis, project } from '../render/geometry.ts';
import { fallHeight } from './dropFrame.ts';
import { barrel, bolt, BORE, brace, ELBOW, fist, receiver, upper, WRIST } from './mastiffGun.ts';
import { foot, hips, shin, thigh } from './mastiffHull.ts';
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
    const panther = JSON.stringify(
      Object.fromEntries(parts.map((part) => [part, { part, texture: {}, vertices: [] }])),
    );
    return { url: `data:text/javascript,export const motors={panther:${panther}}`, shortCircuit: true };
  },
});
const { drawVehicle } = await import('./vehicle.ts');
const { motors } = await import('./motorPool.ts');
const { drawFall, falling, tracer } = await import('./rounds.ts');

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

test('the Panther gunner sees the sprung deck and barrel without altering the world muzzle', () => {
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
      cam: { ...(gunner !== undefined ? { gunner } : {}), x: car.x, y: car.y + 2.68, z: car.z, yaw: 1.6, pitch: 0.19 },
      model: (mesh: Model) =>
        calls.push(mesh === motors.panther.barrel ? 'barrel' : mesh === motors.panther.hull ? 'deck' : 'mesh'),
      quad: () => calls.push('shadow'),
      glow: () => calls.push('flare'),
    };
    const mount = drawVehicle(pen as unknown as G, car, 1, true, () => 0);
    return { calls, muzzle: mount.muzzle, gun: mount.gun };
  };
  const sight = shown(car.id);
  assert.deepEqual(sight.calls, ['deck', 'mesh', 'mesh', 'barrel', 'mesh', 'flare', 'flare']);
  const bystander = shown();
  assert.ok(bystander.calls.includes('mesh') && bystander.calls.includes('flare'));
  assert.deepEqual(shown(car.id + 1), bystander);
  assert.deepEqual(sight.muzzle, bystander.muzzle);
  assert.deepEqual(sight.gun, bystander.gun);
  assert.ok(sight.muzzle.every(Number.isFinite));
});

test('the chase roof gun cycles without driving gear and its local streak starts on the visible tip', () => {
  const chase = { ...parked };
  delete chase.roam;
  const car = { ...chase, turret: { ...chase.turret, fired: 2 } };
  const cam = { gunner: car.id, x: 4, y: 2.67, z: -7, yaw: 0.38, pitch: -0.29, roll: -0.15, fov: 0.64 };
  const tips: Point[] = [];
  const streak: [Point, Point, number][] = [];
  const pen = {
    cam,
    model(mesh: Model, x: Point, y: Point, z: Point, at: Point) {
      if (mesh === motors.panther.barrel) tips.push(move([x, y, z], [0, 2.519, -1.693], at));
    },
    rod: (a: Point, b: Point, r: number) => streak.push([a, b, r]),
    glow() {},
  } as unknown as G;
  const show = (time: number) => {
    const mount = drawVehicle(pen, car, time, true, () => 0);
    assert.ok('traceFrom' in mount && mount.traceFrom);
    assert.ok(Math.hypot(...sub(tips.at(-1)!, mount.traceFrom)) < 1e-8);
    return { muzzle: mount.muzzle, tip: mount.traceFrom };
  };
  const before = show(1.98),
    kick = show(2),
    recovered = show(2.2);
  assert.deepEqual(before, recovered);
  assert.deepEqual(before.muzzle, kick.muzzle);
  assert.notDeepEqual(before.tip, kick.tip);
  const hit: Point = [19, 0, -120];
  for (const age of [0, 0.02, 0.085]) tracer(pen, kick.muzzle, hit, age, 'gold', 'white', 0.05, kick.tip);
  assert.deepEqual(streak[0]![0], kick.tip);
  assert.deepEqual(streak[2]![0], kick.tip);
  assert.ok(streak[2]![2] < streak[4]![2]);
  assert.ok(Math.hypot(...sub(streak[4]![1], hit)) < 1e-8);
  // A roof shot must not swing back through the hidden turret on its second frame.
  const span = sub(hit, kick.tip);
  for (const age of [0.006, 0.017, 0.03, 0.042, 0.06, 0.084]) {
    tracer(pen, kick.muzzle, hit, age, 'gold', 'white', 0.05, kick.tip);
    const [tail, head, radius] = streak.at(-2)!;
    for (const point of [tail, head]) {
      const d = sub(point, kick.tip);
      const fraction = dot(d, span) / dot(span, span);
      assert.ok(d.every((v, i) => Math.abs(v - span[i]! * fraction) < 1e-8));
    }
    assert.ok(project(cam, basis(cam), ...tail).k * radius < 2.1);
  }
});

/** Capture the actual mesh instances sent to the renderer, independently of where the pilot is looking. */
function walker(car: VehicleState, gunner?: number, fov = 1.16, look: Partial<Camera> = {}, steady = true) {
  const instances: { mesh: Model; axes: Axes; origin: Point }[] = [];
  const parts = new Map<Model, { axes: Axes; origin: Point }>();
  let flash = 0;
  const pen = {
    cam: {
      ...(gunner !== undefined ? { gunner } : {}),
      x: car.x,
      y: car.y + 4.04,
      z: car.z,
      yaw: 0.4,
      pitch: -0.06,
      fov,
      ...look,
    },
    model: (mesh: Model, right: Point, up: Point, back: Point, origin: Point) => {
      const axes: Axes = [right, up, back];
      parts.set(mesh, { axes, origin });
      instances.push({ mesh, axes, origin });
    },
    contact: () => {},
    glow: (_x: number, _y: number, _z: number, size: number) => (flash = Math.max(flash, size)),
  };
  const mount = drawVehicle(pen as unknown as G, car, 1, steady, () => 0);
  const { gun, muzzle } = mount;
  const visor = 'visor' in mount ? mount.visor : undefined;
  return { parts, instances, gun, muzzle, flash, visor, cam: pen.cam };
}

test('both Mastiff arms, hips and six leg links follow the same live rig at either zoom', () => {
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
        // Look along the chassis for exact world-space coincidence, clear of either raised knee.
        const pilot = walker(car, car.id, fov, { pitch: -0.88, yaw: car.yaw });
        assert.equal(pilot.instances.length, 14);
        assert.ok(pilot.visor);
        for (const part of [foot, thigh, shin, upper, hips, brace, fist]) {
          const mesh = meshOf(part);
          const seen = pilot.instances.filter((i) => i.mesh === mesh);
          assert.equal(seen.length, [hips, brace, fist].includes(part) ? 1 : 2, part.name);
          if ([hips, thigh, shin, foot].includes(part)) {
            const original = remote.instances.filter((i) => i.mesh === mesh);
            for (const [index, part] of seen.entries()) {
              assert.deepEqual(part.origin, original[index]!.origin);
              assert.deepEqual(part.axes, original[index]!.axes);
            }
          }
        }
        const support = pilot.parts.get(meshOf(brace))!;
        const grip = pilot.parts.get(meshOf(fist))!;
        const wrist = move(grip.axes, WRIST, grip.origin);
        assert.ok(Math.hypot(...sub(move(support.axes, [0, -1, 0], support.origin), wrist)) < 1e-6);
        assert.deepEqual(grip.origin, pilot.visor.cradle);
        if (fired !== null) assert.ok(pilot.flash > 0 && pilot.flash < remote.flash);
        assert.deepEqual(pilot.gun, remote.gun);
        assert.deepEqual(pilot.muzzle, remote.muzzle);
        assert.ok(pilot.muzzle.every(Number.isFinite));
        for (const mesh of [block, tube, slide]) {
          assert.ok(pilot.parts.has(mesh));
          assert.ok(remote.parts.has(mesh));
        }
        const chamber = pilot.parts.get(block)!;
        const bore = pilot.parts.get(tube)!;
        assert.deepEqual(chamber.axes, pilot.visor?.gun);
        assert.deepEqual(move(bore.axes, [0, 0, -BORE], bore.origin), pilot.visor?.muzzle);
        const travel = fired === null ? 0 : 0.26;
        assert.deepEqual(pilot.parts.get(slide)!.origin, move(chamber.axes, [0, 0, travel], chamber.origin));
      }
    }
  }
});

test('Mastiff knees enter from below the pilot only on a downward look, even in flight and on landing', () => {
  const frame = falling({ frame: 'mastiff', side: null }, [4, 2, -7], 0, 0);
  for (const arms of ['machine', 'repeater', 'siege', 'salvo'] as const) {
    const idle = { ...frame, roam: { ...parked.roam!, arms, contact: 1 } };
    for (const car of [
      idle,
      { ...idle, speed: 10, left: 1.4, pitch: 0.19, roll: -0.22 },
      { ...idle, speed: 7, left: 2.7, roam: { ...idle.roam, contact: 0, jet: MASTIFF_RECHARGE - 0.37, vy: 6 } },
      { ...idle, left: 3, roam: { ...idle.roam, settle: 0.84, impact: 0.84, jet: MASTIFF_RECHARGE - 1.3, trod: 3 } },
    ]) {
      const down = walker(car, car.id, 1.16, { pitch: -0.88, yaw: 0 });
      const legs = down.instances.slice(0, 7);
      const compressed = walker(car, car.id, 1.16, { pitch: -0.88, yaw: 0, y: car.y + 2.38 });
      for (const [i, part] of legs.entries()) {
        const low = compressed.instances[i]!;
        assert.equal(low.mesh, part.mesh);
        const a = project(down.cam, basis(down.cam), ...part.origin);
        const b = project(compressed.cam, basis(compressed.cam), ...low.origin);
        if (a.depth > 0.1)
          assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1e-5, 'lowered optic looks through the same lower glass');
      }
      const other = walker(car);
      for (const part of legs)
        assert.ok(
          other.instances.some((ext) => ext.mesh === part.mesh && ext.origin.every((v, i) => v === part.origin[i])),
        );
      const projected = legs.slice(1).flatMap(({ mesh: { vertices }, axes, origin }) => {
        const at = [];
        const lens = basis(down.cam);
        for (let i = 0; i < vertices.length; i += 8) {
          const world = move(axes, [vertices[i]!, vertices[i + 1]!, vertices[i + 2]!], origin);
          const p = project(down.cam, lens, ...world);
          if (p.depth > 0.04 && p.x > 0 && p.x < 768) at.push(p.y);
        }
        return at;
      });
      assert.ok(
        projected.some((y) => y > 216 && y < 415),
        arms + ' lower glass',
      );
      for (const pitch of [-0.05, 0, 0.78])
        for (const fov of [1.16, 0.66]) {
          const sight = walker(car, car.id, fov, { pitch, yaw: 1.8, roll: -0.06, y: car.y + 2.58 }, false);
          for (const { mesh } of legs) assert.ok(!sight.parts.has(mesh), arms + ' leg above sill');
          assert.equal(sight.instances.length, down.instances.length - legs.length);
          assert.deepEqual(sight.muzzle, down.muzzle);
        }
    }
  }
});

test('all four Mastiff guns clear the sight and stay pinned to the sill through zoom, lag and recoil', () => {
  const base = falling({ frame: 'mastiff', side: null }, [0, 0, 0], 0, 0);
  for (const arms of ['machine', 'repeater', 'siege', 'salvo'] as const) {
    const roam = { ...parked.roam!, arms, contact: 1 };
    for (const [yaw, pitch, roll, height, lag, fired, fov] of [
      [0, -0.52, 0, 4.04, 0, null, 0.66],
      [0.6, -0.88, 0.08, 2.58, -1.65, 0.97, 1.16],
      [3.14, 0.79, -0.1, 3.41, 1.44, 0.95, 1.21],
      [-1.3, 0.1, 0, 4.04, 0.5, 0.53, 0.93],
    ] as const) {
      const turret = { ...base.turret, yaw: yaw + lag, pitch: pitch - lag * 0.6, fired, wait: 1.7 };
      const car = { ...base, pitch: 0.2, roll: -0.21, roam, turret };
      const { cam, instances, visor } = walker(car, car.id, fov, { yaw, pitch, roll, y: height });
      assert.ok(visor);
      const m = basis(cam);
      const link = instances.at(-1)!;
      const pin = move(visor.gun, ELBOW, visor.cradle);
      assert.ok(Math.hypot(...sub(move(link.axes, [0, -1, 0], link.origin), pin)) < 1e-6);
      // The renderer preserves the 16:9 view on all displays. Even the taller tablet crop
      // must run the shoulder off the glass. A low ceiling cannot move the gun across the eye.
      for (const [w, h] of [
        [768, 432],
        [768, 576],
        [960, 432],
      ] as const) {
        const end = project(cam, m, ...link.origin, w, h);
        const tip = project(cam, m, ...visor.muzzle, w, h);
        assert.ok(end.y > h || end.x > w, arms + ' socket');
        assert.ok(tip.x > w / 2 + 60 && tip.x < w - 35 && tip.y > h / 2 + 36 && tip.y < h - 35, arms + ' muzzle');
      }
      let left = Infinity,
        top = Infinity,
        near = Infinity;
      // Only the receiver, moving parts and four arm sections use near-field depth.
      const armsAndGun = instances.slice(arms === 'machine' ? -7 : -8);
      for (const [
        index,
        {
          mesh: { vertices },
          axes,
          origin,
        },
      ] of armsAndGun.entries()) {
        for (let i = 0; i < vertices.length; i += 8) {
          const at = move(axes, [vertices[i]!, vertices[i + 1]!, vertices[i + 2]!], origin);
          const point = project(cam, m, ...at);
          if (index < armsAndGun.length - 4) left = Math.min(left, point.x);
          top = Math.min(top, point.y);
          near = Math.min(near, point.depth);
        }
      }
      assert.ok(near > 0.045 && left > 384 + 52 && top > 216 + 30, arms + ' extent ' + [near, left, top].join(', '));
    }
  }
});

test('the pilot feels each stride, boost and landing without moving the shot or shaking the zoomed sight', () => {
  const base = falling({ frame: 'mastiff', side: null }, [0, 0, 0], 0, 0);
  const roam = { ...parked.roam!, arms: 'machine' as const, contact: 1 };
  const idle = { ...base, roam };
  const live = (car: VehicleState, motion = 1, fov = 1.16) =>
    walker(car, car.id, fov, { yaw: 0, mountMotion: motion }, false);
  const rest = live(idle);
  const stride = { ...idle, speed: 10, left: 1.2 };
  const opposite = { ...stride, left: 3.6 };
  const flight = { ...stride, roam: { ...roam, contact: 0, jet: MASTIFF_RECHARGE - 0.37, vy: 6 } };
  const landing = { ...idle, roam: { ...roam, impact: 0.84, settle: 0.84, jet: MASTIFF_RECHARGE - 1.3, trod: 3 } };
  const centre = rest.visor!.cradle;
  assert.ok(live(stride).visor!.cradle[0] < centre[0] && live(opposite).visor!.cradle[0] > centre[0]);
  assert.ok(live(flight).visor!.cradle[1] < centre[1] && live(landing).visor!.cradle[1] > centre[1]);
  for (const car of [stride, opposite, flight, landing]) {
    const active = live(car);
    assert.deepEqual(active.muzzle, rest.muzzle);
    assert.notDeepEqual(active.instances[2]!.origin, rest.instances[2]!.origin);
    assert.deepEqual(live(car, 0).visor!.cradle, centre);
    assert.deepEqual(live(car, 1, 0.66).visor!.cradle, live(idle, 1, 0.66).visor!.cradle);
    const m = basis(active.cam);
    const focus = project(active.cam, m, ...active.visor!.muzzle);
    assert.ok(focus.x > 444 && focus.y > 252 && focus.y < 397);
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
    // At the neutral look only the moving weapon and arm parts are submitted.
    const [receiver, barrel, action, meter] = ready.instances.slice(0, 4).map((i) => i.mesh);
    assert.ok(receiver && barrel && action && meter);
    silhouettes.add(receiver);
    for (const mesh of ready.parts.keys()) assert.ok(fallingParts.has(mesh), arms);
    assert.equal(ready.instances.length, 8);
    assert.ok(ready.visor);
    assert.deepEqual(ready.visor.muzzle, move(ready.visor.gun, [0, 0, -bore], ready.parts.get(barrel)!.origin));
    for (const pitch of [0, -0.88, 0.32]) {
      const turret = { ...car.turret, pitch, fired: 1 - age, wait, heat: arms === 'siege' ? 0 : 0.67 };
      const witness = walker({ ...car, turret });
      assert.ok(witness.parts.size > ready.parts.size);
      for (const zoom of [1.16, 0.66]) {
        const pilot = walker({ ...car, turret }, car.id, zoom);
        assert.equal(pilot.instances.length, 8);
        assert.deepEqual(pilot.muzzle, witness.muzzle);
        assert.ok(pilot.visor);
        assert.deepEqual(move(pilot.visor.gun, [0, 0, -bore], pilot.parts.get(barrel)!.origin), pilot.visor.muzzle);
        // Compare travel in the receiver's own axes so the assembly can be fitted to the canopy.
        const offset = (view: ReturnType<typeof walker>, part: Model) => {
          const frame = view.parts.get(receiver)!;
          const delta = sub(view.parts.get(part)!.origin, frame.origin);
          return frame.axes.map((axis) => dot(delta, axis) / dot(axis, axis));
        };
        for (const mesh of pilot.parts.keys()) {
          assert.ok(ready.parts.has(mesh) && witness.parts.has(mesh));
          if (![receiver, barrel, action, meter].includes(mesh)) continue;
          const physical = offset(witness, mesh);
          offset(pilot, mesh).forEach((v, i) => assert.ok(Math.abs(v - physical[i]!) < 1e-6));
        }
        assert.ok(offset(pilot, meter)[0]! > offset(ready, meter)[0]!, 'the gauge reads the live heat or cycle');
        if (arms === 'salvo') assert.notDeepEqual(pilot.parts.get(action)!.axes, pilot.visor.gun);
        if (arms === 'siege') assert.ok(offset(pilot, action)[0]! > 0.3);
        if (arms === 'repeater') assert.ok(offset(pilot, action)[2]! > 0.18);
      }
    }
  }
  assert.equal(silhouettes.size, 3);
});
