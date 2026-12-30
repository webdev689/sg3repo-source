import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MASTIFF_RECHARGE, type RoamState } from '../../rules/vehicles.ts';
import { type Axes, bank, compose, type Drawer, move, tilt, turn } from '../field/pantherRig.ts';
import { MASTIFF_STRIDE, mastiffPace } from '../mount.ts';
import type { G, Model, Picture, Point } from '../render/g.ts';
import { basis, project } from '../render/geometry.ts';
import { along, mul, sub } from '../ordnance/kit.ts';
import { ELBOW, WRIST } from './mastiffGun.ts';
import { thrust } from './mastiffJets.ts';
import { mountMastiff, type Pose } from './mastiffRig.ts';
import { falling } from './rounds.ts';

const texture = {} as Picture;
const frame = falling({ frame: 'mastiff', side: null }, [12, 3, -8], 0, 0);
type Part = { mesh: Model; axes: Axes; origin: Point };

/** Capture the transforms actually sent to the renderer, including the links between bearings. */
function draw(car = frame, pose: Partial<Pose> = {}, floor = () => car.y) {
  const parts: Part[] = [];
  const pen: Drawer = {
    model: (mesh, right, up, back, origin) => parts.push({ mesh, axes: [right, up, back], origin }),
    quad: () => assert.fail('unexpected loose face'),
  };
  const rig = mountMastiff(pen, car, floor, {
    age: -1,
    kick: 0,
    lid: 0,
    airborne: false,
    fine: true,
    tint: [1, 1, 1],
    texture,
    ...pose,
  });
  return { ...rig, parts, vertices: parts.reduce((sum, part) => sum + part.mesh.vertices.length / 8, 0) };
}

function meets(actual: Point, expected: Point, joint: string) {
  const gap = Math.hypot(...actual.map((at, axis) => at - expected[axis]!));
  assert.ok(gap < 1e-7, `${joint} is ${gap} m apart`);
}
const end = ({ axes, origin }: Part) => move(axes, [0, -1, 0], origin);

test('the Mastiff’s right arm ends in the breech and the left hand stays on the grip throughout recoil', () => {
  for (const [yaw, pitch, roll, aim, rise] of [
    [0, 0, 0, 0, 0],
    [1.2, -0.24, 0.17, -1.1, -0.75],
    [-2.6, 0.32, -0.18, 3.1, 0.8],
  ] as const) {
    const car = { ...frame, yaw, pitch, roll, turret: { ...frame.turret, yaw: aim, pitch: rise } };
    // Frame::mount and Vehicle::trunnion measure the bore from the ring on the inclined hull.
    const hull = compose(turn(yaw), compose(tilt(pitch), bank(roll)));
    const ring = move(hull, [0, 2.5, 0], [car.x, car.y, car.z]);
    const head = compose(hull, turn(aim - yaw));
    const joint = move(head, [0.42, 0.9, -1], ring);
    const gun = compose(head, tilt(rise));
    for (const kick of [0, 0.4, 1]) {
      const near = draw(car, { kick });
      const far = draw(car, { kick, fine: false });
      assert.ok(far.vertices < near.vertices);
      for (const { parts, muzzle } of [near, far]) {
        const chest = parts[1]!;
        const [right, left, brace, receiver, fist, barrel] = parts.slice(9);
        assert.ok(right && left && brace && receiver && fist && barrel);
        assert.equal(right.mesh, left.mesh);
        meets(right.origin, move(chest.axes, [1.135, 1.51, -0.115], chest.origin), 'right shoulder');
        meets(left.origin, move(chest.axes, [-1.123, 1.51, -0.115], chest.origin), 'left shoulder');
        meets(end(right), move(receiver.axes, ELBOW, receiver.origin), 'right elbow');
        meets(end(left), brace.origin, 'left elbow');
        meets(end(brace), move(fist.axes, WRIST, fist.origin), 'left wrist');
        assert.deepEqual(fist.axes, receiver.axes);
        meets(fist.origin, receiver.origin, 'hand and grip');
        meets(receiver.origin, move(gun, [0, 0, kick * 0.068], joint), 'receiver recoil');
        const depth = barrel.mesh.vertices.filter((_value, index) => index % 8 === 2);
        assert.equal(Math.min(...depth), Math.fround(-2.36));
        meets(muzzle, move(barrel.axes, [0, 0, -2.36], barrel.origin), 'barrel tip');
        meets(muzzle, move(gun, [0, 0, -2.36 + kick * 0.125], joint), 'line of fire');
      }
    }
  }
});

test('each sole stays planted through its half of a stride and the legs absorb touchdown', () => {
  const walk = (left: number) => draw({ ...frame, z: frame.z - left, speed: 6.5, left });
  for (const side of [0, 1]) {
    const start = (MASTIFF_STRIDE * side) / 2;
    const first = walk(start);
    const mid = walk(start + MASTIFF_STRIDE / 4);
    const shoe = side ? 8 : 5;
    meets(mid.parts[shoe]!.origin, first.parts[shoe]!.origin, 'planted foot');
    assert.ok(mid.parts[side ? 5 : 8]!.origin[1] > frame.y + 0.6, 'the other foot swings clear');
    for (const foot of [5, 8]) {
      meets(end(mid.parts[foot - 2]!), mid.parts[foot - 1]!.origin, 'knee');
      meets(end(mid.parts[foot - 1]!), mid.parts[foot]!.origin, 'ankle');
    }
  }
  const air = draw(frame, { airborne: true }, () => assert.fail('no ground in flight'));
  const landed = draw(frame, { landed: 0.1 });
  assert.ok(landed.joint[1] < air.joint[1] - 0.2);
  assert.deepEqual(landed.soles, air.soles);
  meets(draw(frame, { landed: 1 }).joint, air.joint, 'recovered suspension');
});

test('sprinting plants alternating soles, carries both feet clear and keeps the muzzle steady', () => {
  const sprint = (phase: number) => {
    const left = (phase * MASTIFF_STRIDE) / 2;
    return draw({ ...frame, speed: 10, left, z: frame.z - left });
  };
  for (const side of [0, 1]) {
    const strike = sprint(side);
    const mid = sprint(side + 0.5);
    const suspended = sprint(side + 0.845);
    const shoe = side ? 8 : 5;
    meets(strike.parts[shoe]!.origin, mid.parts[shoe]!.origin, 'sprint plant');
    assert.ok(suspended.lifts.every((h) => h > 0.075));
    assert.ok(mid.lifts[1 - side]! > 0.72);
    assert.ok(mid.head[1][2] < -0.1, 'the hull leans into the run');
    assert.ok(draw({ ...frame, speed: 6.5, left: ((side + 0.845) * MASTIFF_STRIDE) / 2 }).lifts.includes(0));
    assert.deepEqual(suspended.gun, strike.gun);
    meets(suspended.parts[13]!.origin, suspended.cradle, 'support hand');
  }
});

/** One in a phase of its boost. It comes down at full strength unless it says how long its legs have to settle. */
function boosted(phase: Partial<RoamState>, speed = 0) {
  const roam: RoamState = {
    arms: 'machine',
    by: 0,
    crew: 1,
    sides: [0, 0, 0, 0],
    dirt: 0,
    service: 0,
    side: 0,
    shows: 0,
    contact: 1,
    springs: [],
    grade: [0, 0],
    rough: 0,
    traverse: 0,
    hand: false,
    tumbles: false,
    tipped: false,
    settle: phase.impact ?? 0,
    ...phase,
  };
  return { ...frame, speed, roam };
}

test('the jets launch, coast and flare as the tucked legs extend, then the knees take the landing', () => {
  const launch = boosted({ jet: MASTIFF_RECHARGE, contact: 0, vy: 11.66 });
  const coast = boosted({ jet: MASTIFF_RECHARGE - 0.8, contact: 0, vy: 0 });
  const brake = boosted({ jet: MASTIFF_RECHARGE - 1.35, contact: 0, vy: -10.4 });
  const landed = boosted({ jet: MASTIFF_RECHARGE - 1.5, impact: 0.8 });
  const rest = draw();
  const crouch = draw(boosted({ windup: 1 }));
  const flight = draw(coast, {}, () => assert.fail('airborne legs cannot follow the terrain'));
  const load = draw(landed);
  assert.ok(thrust(launch) > 1 && thrust(coast) < 0.1 && thrust(brake) > 0.5);
  assert.equal(thrust(frame), 0);
  assert.ok(crouch.seat[1] < rest.seat[1] - 0.26);
  assert.ok(load.seat[1] < rest.seat[1] - 0.3);
  assert.ok(Math.abs(flight.lifts[1]! - flight.lifts[0]!) > 0.4);
  assert.deepEqual(draw(brake).lifts, [0, 0]);
  assert.deepEqual(load.soles, draw(brake).soles);
  for (const pose of [crouch, flight, load]) {
    meets(pose.muzzle, rest.muzzle, 'stabilised gun');
    meets(end(pose.parts[11]!), pose.wrist, 'left hand');
  }
});

test('on a running landing the boots stay put as the walker moves over them', () => {
  const contact = draw(boosted({ jet: 3.6, impact: 1 }, 10));
  const sink = draw({ ...boosted({ jet: 3.5, impact: 0.8 }, 10), z: frame.z - 1 });
  for (const i of [5, 8]) meets(sink.parts[i]!.origin, contact.parts[i]!.origin, 'touchdown');
});

/** The poses of a landing at `fall` metres a second, a tick apart: the last in the air, then all as it settles. */
function landing(fall: number, speed: number, over = 0) {
  const hard = Math.min(1, fall / 10);
  const left = over * (MASTIFF_STRIDE / 2);
  const poses = [draw({ ...boosted({ jet: 3.6, contact: 0, vy: -fall }, speed), left })];
  for (let tick = 0; tick <= 30; tick++) {
    const settle = (30 - tick) / 30;
    const on = (speed * tick) / 60;
    const car = boosted({ jet: 3.6 - tick / 60, impact: hard * settle, settle, trod: left }, speed);
    const pose = draw({ ...car, left: left + on, z: frame.z - on });
    poses.push({ ...pose, seat: [pose.seat[0], pose.seat[1], pose.seat[2] + on] });
  }
  return poses;
}

/** The furthest either foot goes in a tick, over the ground and up. */
const furthest = (poses: ReturnType<typeof landing>) =>
  Math.max(
    ...poses.slice(1).flatMap(({ soles, lifts }, i) => {
      const was = poses[i]!;
      return soles.map(([x, , z], foot) => {
        const [fromX, , fromZ] = was.soles[foot]!;
        return Math.hypot(x - fromX, lifts[foot]! - was.lifts[foot]!, z - fromZ);
      });
    }),
  );

test('a softer landing sinks less, from the pose it fell in, and neither the seat nor a foot springs', () => {
  const dips = (poses: ReturnType<typeof landing>) => poses.slice(1).map(({ seat }, i) => seat[1] - poses[i]!.seat[1]);
  for (const speed of [0, 10])
    for (const over of [0.1, 0.6, 0.95, 1.4]) {
      const steepest = Math.max(...dips(landing(10, speed, over)).map(Math.abs));
      const swing = furthest(landing(10, 10, over));
      let deepest = 0;
      for (const fall of [4, 6, 8, 9.4, 10]) {
        const poses = landing(fall, speed, over);
        const [air, first] = poses as [(typeof poses)[0], (typeof poses)[0]];
        meets(first.seat, air.seat, `seat at ${fall} m/s`);
        first.soles.forEach((sole, i) => meets(sole, air.soles[i]!, `sole at ${fall} m/s`));
        first.lifts.forEach((lift, i) => assert.ok(Math.abs(lift - air.lifts[i]!) < 1e-7));
        const moves = dips(poses);
        assert.ok(Math.max(...moves.map(Math.abs)) <= steepest + 1e-9);
        assert.ok(moves.slice(0, 5).every((move) => move <= 1e-9));
        const jump = furthest(poses);
        assert.ok(jump <= swing + 1e-9, `a foot jumps ${jump} m at ${fall} m/s, and ${swing} m in a run`);
        const dip = air.seat[1] - Math.min(...poses.map(({ seat }) => seat[1]));
        assert.ok(dip > deepest, `it sinks ${dip} m at ${fall} m/s, and ${deepest} m at a slower one`);
        deepest = dip;
      }
    }
});

test('a blow that stops the hull leaves the legs at the pace they had', () => {
  for (const over of [0.2, 0.7, 1.3]) {
    const left = over * (MASTIFF_STRIDE / 2);
    const before = draw({ ...boosted({}, 10), left });
    const after = draw({ ...boosted({ legs: [9, 0] }, 1), left });
    assert.deepEqual(after.soles, before.soles);
    assert.deepEqual([after.lifts, after.seat], [before.lifts, before.seat]);
    assert.equal(mastiffPace(boosted({ legs: [3, 4] })), 0.5);
  }
});

test('all four arm kits share the same shoulders and support, with their own recoiling muzzles', () => {
  const common = draw();
  const receivers = new Set<Model>();
  for (const [arms, bore, kick, slide] of [
    ['machine', 2.36, 0.068, 0.057],
    ['repeater', 2.64, 0.078, 0.11],
    ['siege', 2.88, 0.127, 0.249],
    ['salvo', 2.12, 0.062, 0.093],
  ] as const) {
    const car = { ...frame, roll: 0.14, pitch: -0.24, yaw: 1.3, turret: { ...frame.turret, yaw: -1.6, pitch: 0.572 } };
    const ready = draw(car, { arms });
    receivers.add(ready.parts[12]!.mesh);
    for (const index of [0, 1, 9, 10, 11, 13]) assert.equal(ready.parts[index]!.mesh, common.parts[index]!.mesh);
    for (const fine of [true, false]) {
      const idle = draw(car, { arms, fine });
      meets(idle.muzzle, move(idle.gun, [0, 0, -bore], idle.joint), 'firing origin');
      if (!fine) assert.ok(idle.vertices < ready.vertices);
      for (const braced of [true, false]) {
        const roam = { arms, braced, sides: [0, 0, 0, 0], dirt: 0, contact: 1 } as unknown as RoamState;
        const pose = draw({ ...car, roam }, { kick: 1, fine, shot: 0.052 });
        const [right, left, brace, receiver, fist, barrel] = pose.parts.slice(9);
        assert.ok(right && left && brace && receiver && fist && barrel);
        assert.equal(receiver.mesh, idle.parts[12]!.mesh);
        assert.equal(barrel.mesh, idle.parts[14]!.mesh);
        meets(end(right), move(receiver.axes, ELBOW, receiver.origin), 'elbow on receiver');
        meets(end(left), brace.origin, 'left elbow');
        meets(end(brace), move(fist.axes, WRIST, fist.origin), 'left wrist');
        meets(fist.origin, receiver.origin, 'support follows kick');
        const load = braced && arms !== 'machine' ? (arms === 'siege' ? 0.2 : 0.4) : 1;
        meets(receiver.origin, move(pose.gun, [0, 0, kick * load], pose.joint), 'braced throw');
        meets(pose.muzzle, move(pose.gun, [0, 0, kick * load + slide - bore], pose.joint), 'telescopic barrel');
        const z = barrel.mesh.vertices.filter((_, i) => i % 8 === 2);
        assert.equal(Math.min(...z), Math.fround(-bore));
        meets(pose.muzzle, move(barrel.axes, [0, 0, -bore], barrel.origin), 'physical muzzle');
      }
    }
  }
  assert.equal(receivers.size, 4);
});

test('looking down across a tucked knee leaves the reticle clear without bending or detaching a joint', () => {
  const car = {
    ...frame,
    speed: 10,
    left: 2.4,
    roam: { ...frame.roam!, contact: 0, vy: 6, jet: MASTIFF_RECHARGE - 0.37 },
  };
  const outside = draw(car);
  const lower = [outside.parts[0]!, ...outside.parts.slice(3, 9)];
  let protectedKnee = false;
  for (const yaw of [-0.9, -0.57, -0.32, 0, 0.88]) {
    let previous: Point | undefined;
    for (const pitch of [-0.12001, -0.68, -0.75, -0.8, -0.82, -0.85, -0.88]) {
      for (const y of [4.04, 2.38]) {
        const cam = { x: car.x, y: car.y + y, z: car.z, yaw, pitch, roll: -0.01, fov: 1.3 };
        const m = basis(cam),
          parts: Part[] = [];
        const pilot = {
          cam,
          model(mesh: Model, x: Point, u: Point, z: Point, origin: Point) {
            parts.push({ mesh, axes: [x, u, z], origin });
          },
        } as unknown as G;
        const view = draw(car, { pilot });
        assert.deepEqual(view.muzzle, outside.muzzle);
        assert.deepEqual(view.soles, outside.soles);
        const base = [car.x, car.y, car.z] as const;
        const k = y / 4.04;
        const travel = sub(parts[0]!.origin, along(base, sub(lower[0]!.origin, base), k));
        if (pitch === -0.88 && Math.hypot(...travel) > 0.01) protectedKnee = true;
        assert.ok(Math.abs(travel[1]) < 1e-7);
        if (previous) meets(travel, mul(previous, k), 'same correction under a bridge');
        previous = y === 4.04 ? travel : undefined;
        for (const [i, { mesh, axes, origin }] of parts.slice(0, 7).entries()) {
          const ref = lower[i]!;
          assert.equal(mesh, ref.mesh);
          const relative = sub(ref.origin, lower[0]!.origin);
          meets(sub(origin, parts[0]!.origin), mul(relative, k), 'rigid assembly');
          for (const [j, axis] of axes.entries()) {
            meets(axis, mul(ref.axes[j]!, k), 'axes');
          }
          const v = mesh.vertices;
          for (let t = 0; t < v.length; t += 8) {
            const world = move(axes, [v[t]!, v[t + 1]!, v[t + 2]!], origin);
            const p = project(cam, m, ...world);
            if (p.depth <= 0.045) continue;
            assert.ok(Math.hypot(p.x - 384, p.y - 216) > 19.9, 'knee over reticle');
            if (pitch > -0.13) assert.ok(p.y > 600, 'no sudden leg at the opening of the glass');
          }
        }
      }
    }
  }
  assert.ok(protectedKnee);
});
