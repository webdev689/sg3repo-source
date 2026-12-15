import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOOST, CRUISE } from '../../../generated/messages/ts/flightLayout.ts';
import { Chase, DISTANCE, eased, type Quat, relative, rotate, spun, viewTurn } from './chase.ts';

const LEVEL: Quat = [1, 0, 0, 0];
/** A turn of `degrees` about the unit `axis`. */
const about = (axis: readonly [number, number, number], degrees: number): Quat => {
  const half = (degrees * Math.PI) / 360;
  return [Math.cos(half), ...axis.map((part) => part * Math.sin(half))] as unknown as Quat;
};
const near = (actual: number, expected: number, what: string) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${what}: ${actual} is not ${expected}`);

test('a turn about the top takes the nose west of north, and its undoing brings it back', () => {
  const left = about([0, 0, 1], 90);
  const nose = rotate(left, [0, 1, 0]);
  near(nose[0], -1, 'x');
  near(nose[1], 0, 'y');
  const back = rotate([left[0], -left[1], -left[2], -left[3]], nose);
  near(back[1], 1, 'back');
});

test("a turn reads as the forge's grid names it: nose right, nose up, right wing down", () => {
  const right = viewTurn(LEVEL, about([0, 0, 1], -20));
  near(right.yaw, 20, 'yaw');
  near(right.pitch, 0, 'yaw pitch');
  const up = viewTurn(LEVEL, about([1, 0, 0], 10));
  near(up.pitch, 10, 'pitch');
  near(up.yaw, 0, 'pitch yaw');
  const banked = viewTurn(LEVEL, about([0, 1, 0], 30));
  near(banked.roll, 30, 'roll');
  // Seen from a camera turned with the craft, the craft is square ahead.
  const turned = about([0.6, 0, 0.8], 50);
  const square = viewTurn(turned, turned);
  for (const [name, angle] of Object.entries(square)) near(angle, 0, name);
});

test('a turn eases the short way round and stays a unit turn', () => {
  const to = about([0, 0, 1], 90);
  const half = eased(LEVEL, to, 0.5);
  near(Math.hypot(...half), 1, 'unit');
  near(viewTurn(LEVEL, half).yaw, -45, 'half way');
  const flipped: Quat = [-to[0], -to[1], -to[2], -to[3]];
  near(viewTurn(LEVEL, eased(LEVEL, flipped, 0.5)).yaw, -45, 'short way');
});

test('the camera shows the craft at the forge scale where the view sets it, and trails a strafe', () => {
  const chase = new Chase(12, 10, LEVEL);
  chase.follow([0, 0, 0], LEVEL, 1 / 60, 480, 270);
  const middle = chase.seen([0, 0, 0]);
  near(middle.x, 240, 'x');
  near(middle.depth, DISTANCE, 'depth');
  near(chase.scaleAt(middle.depth), 10, 'scale');
  // The far way ahead shows above the craft, as the camera looks down at it.
  assert.ok(chase.toward([0, 1, 0]).y < middle.y);
  chase.follow([2, 0, 0], LEVEL, 1 / 60, 480, 270);
  const strafed = chase.seen([2, 0, 0]);
  assert.ok(strafed.x > 240 && strafed.x < 260, `the strafe shows ${strafed.x}`);
  for (let tick = 0; tick < 300; tick++) chase.follow([2, 0, 0], LEVEL, 1 / 60, 480, 270);
  near(chase.seen([2, 0, 0]).x, 240, 'caught up');
});

test('flying along the nose, however fast, the craft holds still at the middle of the view', () => {
  const chase = new Chase(12, 10, LEVEL);
  for (let frame = 0; frame < 120; frame++) {
    // Uneven frames, the speed climbing to the boost's.
    const place: [number, number, number] = [0, frame * (frame % 3 === 0 ? 1.4 : 1.2), 0];
    chase.follow(place, LEVEL, frame % 2 ? 1 / 50 : 1 / 70, 480, 270);
    const seen = chase.seen(place);
    near(seen.x, 240, 'x');
    near(seen.y, 270 * 0.62, 'y');
  }
});

test('a spin turns the craft about its own axes, and keeps it a unit turn', () => {
  // Nose up, a quarter of a turn about the right wing: the nose points up.
  const up = spun(LEVEL, [Math.PI, 0, 0], 0.5);
  near(rotate(up, [0, 1, 0])[2], 1, 'nose up');
  // Turned, then rolled about its own nose: the nose holds.
  const turned = about([0, 0, 1], 40);
  const rolled = spun(turned, [0, 2, 0], 0.3);
  const [before, after] = [rotate(turned, [0, 1, 0]), rotate(rolled, [0, 1, 0])];
  for (const axis of [0, 1, 2]) near(after[axis] ?? 0, before[axis] ?? 0, `nose ${axis}`);
  near(Math.hypot(...rolled), 1, 'unit');
  assert.deepEqual(spun(turned, [0, 0, 0], 1), turned);
});

test('a lift trails the same at any frame rate, and a turn flying on along the nose never trails', () => {
  const lifted = (rate: number) => {
    const chase = new Chase(12, 10, LEVEL);
    for (let frame = 0; frame <= rate * 2; frame++)
      chase.follow([0, 0, (frame / rate) * 20], LEVEL, 1 / rate, 480, 270);
    return chase.seen([0, 0, 40]).y;
  };
  assert.ok(Math.abs(lifted(60) - lifted(144)) < 0.5, `${lifted(60)} at 60 Hz, ${lifted(144)} at 144 Hz`);
  assert.ok(lifted(60) < 270 * 0.62 - 10, 'and it shows: the craft runs ahead of the camera, above the middle');
  const chase = new Chase(12, 10, LEVEL);
  let [turn, place] = [LEVEL, [0, 0, 0] as [number, number, number]];
  for (let frame = 0; frame < 120; frame++) {
    turn = spun(turn, [0, 0, -1.9], 1 / 60);
    const nose = rotate(turn, [0, 1, 0]);
    place = [place[0] + nose[0] * 0.75, place[1] + nose[1] * 0.75, place[2] + nose[2] * 0.75];
    chase.follow(place, turn, 1 / 60, 480, 270);
  }
  near(chase.seen(place).x, 240, 'centred in the turn');
});

test('a steady turn lags well inside the grid', () => {
  const chase = new Chase(12, 10, LEVEL);
  let turn = LEVEL;
  // 1.7 radians a second, the fastest pitch, for two seconds.
  for (let tick = 0; tick < 120; tick++) {
    turn = relative([turn[0], -turn[1], -turn[2], -turn[3]], about([1, 0, 0], ((1.7 / 60) * 180) / Math.PI));
    chase.follow([0, 0, 0], turn, 1 / 60, 480, 270);
  }
  const { pitch } = viewTurn(chase.turn, turn);
  assert.ok(pitch > 6 && pitch < 10, `the lag is ${pitch}`);
});

test('the panel stands the camera nearer or farther, higher or lower, within its reach', () => {
  const chase = new Chase(12, 10, LEVEL);
  chase.place({ distance: 60, height: 20 });
  chase.follow([0, 0, 0], LEVEL, 1 / 60, 480, 270);
  const middle = chase.seen([0, 0, 0]);
  near(middle.x, 240, 'x');
  near(middle.y, 270 * 0.62, 'y');
  near(middle.depth, 60, 'depth');
  near(chase.scaleAt(middle.depth), 5, 'half the forge scale');
  // From 8° higher the level craft shows as the forge drew it pitched up 8°.
  near(viewTurn(chase.forgeTurn(), LEVEL).pitch, 8, 'pitch');
  // Past its reach it stops at the ends, and a number that is none changes nothing.
  chase.place({ distance: 500, height: 90 });
  chase.place({ distance: Number.NaN, height: Number.NaN });
  chase.follow([0, 0, 0], LEVEL, 1 / 60, 480, 270);
  near(chase.seen([0, 0, 0]).depth, 60, 'farthest');
  near(viewTurn(chase.forgeTurn(), LEVEL).pitch, 12, 'highest');
});

test("at any turn and height, the forge's camera on the forge turn looks and stands up as the camera does", () => {
  const turned = about([0.6, 0, 0.8], 50);
  const ways = (turn: Quat, down: number) => {
    const angle = (down * Math.PI) / 180;
    return [rotate(turn, [0, Math.cos(angle), -Math.sin(angle)]), rotate(turn, [0, Math.sin(angle), Math.cos(angle)])];
  };
  for (const height of [0, 4, 12, 24]) {
    const chase = new Chase(12, 10, turned);
    chase.place({ distance: 30, height });
    const [seen, forge] = [ways(turned, height), ways(chase.forgeTurn(), 12)];
    for (const [way, axis] of [0, 1].flatMap((way) => [0, 1, 2].map((axis) => [way, axis] as const)))
      near(forge[way]?.[axis] ?? Number.NaN, seen[way]?.[axis] ?? Number.NaN, `${height}° way ${way} axis ${axis}`);
  }
});

test('a boost widens the view about the ship, which keeps its size, and the camera falls back as it kicks in', () => {
  const chase = new Chase(12, 10, LEVEL);
  const follow = (speed: number) => chase.follow([0, 0, 0], LEVEL, 1 / 60, 480, 270, speed);
  const drawn = () => chase.scaleAt(chase.seen([0, 0, 0]).depth) / 10;
  follow(CRUISE);
  near(drawn(), 1, 'cruising');
  const ahead = chase.toward([0, 1, 0]).y;
  // The boost kicks in, the speed climbing to its cap in about three quarters of a second.
  let [smallest, widest] = [1, Infinity];
  for (let tick = 0; tick < 60; tick++) {
    follow(Math.min(BOOST, CRUISE + (110 * tick) / 60));
    smallest = Math.min(smallest, drawn());
    widest = Math.min(widest, chase.scaleAt(30));
  }
  assert.ok(smallest < 0.85, `the camera falls back: the ship drew at ${smallest}`);
  for (let tick = 0; tick < 300; tick++) follow(BOOST);
  assert.ok(widest < chase.scaleAt(30) * 0.95, 'the view widened past the cap as it kicked in, a punch');
  near(drawn(), 1, 'caught up, the ship at its size');
  near(chase.widened, 1, 'widened');
  near(chase.seen([0, 0, 0]).y, 270 * 0.62, 'the ship where it was on the view');
  assert.ok(chase.toward([0, 1, 0]).y > ahead, 'the far way ahead nearer the middle');
  // Reduced motion hands the camera no speed: no widening, no falling back.
  chase.follow([0, 0, 0], LEVEL, Infinity, 480, 270, 0);
  near(chase.widened, 0, 'unwidened');
  near(drawn(), 1, 'reduced motion');
});
