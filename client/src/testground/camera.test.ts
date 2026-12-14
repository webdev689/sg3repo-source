import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Block } from '../rules/walker.ts';
import { AIM } from './aim.ts';
import { Camera, CAMERA, clearShare, fovOf, THIRD_FOV, type Vec3, viewMatrix, ways, widened } from './camera.ts';

/** Where `matrix` puts `point` on the screen: x and y from -1 to 1, and its depth from 0 to 1. */
function onScreen(matrix: Float32Array, point: Vec3): [number, number, number] {
  const row = (place: number) =>
    [0, 1, 2].reduce((sum, axis) => sum + (matrix[axis * 4 + place] ?? 0) * point[axis]!, matrix[12 + place] ?? 0);
  const w = row(3);
  return [row(0) / w, row(1) / w, row(2) / w];
}

const near = (actual: number, expected: number, within = 1e-4) =>
  assert.ok(Math.abs(actual - expected) < within, `${actual} is not ${expected}`);

test('the view puts what is ahead in the middle, right to the right and up up, nearer drawn over farther', () => {
  const look = ways(Math.PI / 2, 0); // looking east
  near(look.forward[0], 1);
  const matrix = viewMatrix([0, 0, 1.7], look, Math.PI / 2, 2);
  const [x, y, ahead] = onScreen(matrix, [10, 0, 1.7]);
  near(x, 0);
  near(y, 0);
  assert.ok(onScreen(matrix, [10, 5, 1.7])[0] > 0, 'south is right of a view east');
  assert.ok(onScreen(matrix, [10, 0, 5])[1] > 0);
  assert.ok(onScreen(matrix, [20, 0, 1.7])[2] > ahead);
  near(onScreen(matrix, [0.05, 0, 1.7])[2], 0);
  near(onScreen(matrix, [600, 0, 1.7])[2], 1);
  near(onScreen(matrix, [10, 0, 1.7 + 10])[1], 1, 1e-3); // 45 degrees up, at the top of a view 90 degrees tall
  near(onScreen(matrix, [10, 10 * 2, 1.7])[0], 1, 1e-3); // twice as wide as tall
});

test('looking down tilts the view under the level', () => {
  const look = ways(0, 0.5);
  assert.ok(look.forward[2] < 0 && look.forward[1] < 0, 'down and north');
  near(Math.hypot(...look.up), 1);
  near(look.up[0] * look.forward[0] + look.up[1] * look.forward[1] + look.up[2] * look.forward[2], 0);
});

const WALL: Block = { minX: -1, minY: 2, maxX: 1, maxY: 3, top: 3, bottom: 0 };

test('a line is clear until it comes within reach of a block, and a block it starts in is passed', () => {
  assert.equal(clearShare([0, 0, 1], [0, -4, 1], [WALL], 0.25), 1);
  near(clearShare([0, 0, 1], [0, 4, 1], [WALL], 0.25), 1.75 / 4);
  assert.equal(clearShare([0, 2.5, 1], [0, 4, 1], [WALL], 0.25), 1);
  assert.equal(clearShare([0, 0, 4], [0, 4, 4], [WALL], 0.25), 1, 'over the top');
});

test('a line that starts nearer a block than its reach stops at the face of the block, not inside it', () => {
  near(clearShare([0, 1.8, 1], [0, 4, 1], [WALL], 0.25), 0.2 / 2.2);
  assert.equal(clearShare([0, 1.8, 1], [0, -4, 1], [WALL], 0.25), 1, 'away from it');
});

test('third person eases back behind and above the head, as far as the wheel sets, short of a block', () => {
  const camera = new Camera();
  const head: Vec3 = [0, 0, 1.7];
  let seen = camera.seen(head, 0, 0, 1.6, [], 1);
  near(seen.eye[1], CAMERA.back);
  near(seen.eye[2], 1.7 + CAMERA.up);
  for (let notch = 0; notch < 100; notch++) camera.scrolled(1);
  assert.equal(camera.distance, CAMERA.farthest);
  for (let notch = 0; notch < 100; notch++) camera.scrolled(-1);
  assert.equal(camera.distance, CAMERA.nearest);
  camera.scrolled(1);
  near(camera.distance, CAMERA.nearest + CAMERA.notch);
  const halfway = new Camera();
  halfway.seen(head, 0, 0, 1.6, [], 0);
  halfway.distance = 4;
  seen = halfway.seen(head, 0, 0, 1.6, [], 0.05);
  near(seen.eye[1], 3);
  seen = halfway.seen(head, 0, 0, 1.6, [WALL], 1);
  near(seen.eye[1], WALL.minY - CAMERA.clearance, 1e-3);
});

test('first person sees from the eye, wider, and the wheel leaves it be', () => {
  const camera = new Camera();
  camera.firstPerson = true;
  camera.scrolled(3);
  assert.equal(camera.distance, CAMERA.back);
  const seen = camera.seen([1, 2, 1.7], 0, 0, 1.6, [], 1);
  assert.deepEqual(seen.eye, [1, 2, 1.7]);
  near(seen.fov, (65 * Math.PI) / 180);
});

test('the view widens from the lens to first person’s 65° only as the camera comes in from 0.6 m to the head', () => {
  near(fovOf(widened(CAMERA.nearest - CAMERA.notch)), THIRD_FOV);
  near(fovOf(widened(2)), THIRD_FOV);
  near(fovOf(widened(0)), (65 * Math.PI) / 180);
  const halfway = fovOf(widened(0.3));
  assert.ok(halfway > THIRD_FOV && halfway < (65 * Math.PI) / 180);
});

test('aiming in third person stands over the right shoulder, 3 m back and 0.25 m up, zoomed 1.3 times', () => {
  const camera = new Camera();
  const head: Vec3 = [0, 0, 1.7];
  const seen = camera.seen(head, 0, 0, 1.6, [], 1, { third: 1, firstZoom: 1 });
  near(seen.eye[0], AIM.shoulder);
  near(seen.eye[1], AIM.back);
  near(seen.eye[2], 1.7 + AIM.up);
  near(seen.fov, fovOf(AIM.thirdZoom));
  camera.place = { shoulder: -0.5, back: 2, up: 0.5, thirdZoom: 2 };
  const placed = camera.seen(head, 0, 0, 1.6, [], 1, { third: 1, firstZoom: 1 });
  near(placed.eye[0], -0.5, 1e-3);
  near(placed.eye[1], 2, 1e-3);
  near(placed.eye[2], 2.2, 1e-3);
  near(placed.fov, fovOf(2));
});

test('at the sights in first person the view zooms by the sight', () => {
  const camera = new Camera();
  camera.firstPerson = true;
  const seen = camera.seen([0, 0, 1.7], 0, 0, 1.6, [], 1, { third: 0, firstZoom: 3 });
  near(seen.fov, fovOf(3 * widened(0)));
});

test('a kick turns the view about its eye and moves it ahead along the level look', () => {
  const camera = new Camera();
  camera.firstPerson = true;
  const still = camera.seen([0, 0, 1.7], 0, 0, 1.6, [], 1);
  const seen = camera.seen([0, 0, 1.7], 0, 0, 1.6, [], 1, undefined, { yaw: 0.1, pitch: 0.05, ahead: 0.02 });
  const kicked = ways(0.1, 0.05);
  seen.forward.forEach((part, axis) => near(part, kicked.forward[axis]!));
  near(seen.eye[1], still.eye[1] - 0.02);
  near(seen.eye[2], still.eye[2]);
});
