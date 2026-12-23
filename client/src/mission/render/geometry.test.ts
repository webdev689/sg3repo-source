import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from './g.ts';
import {
  FINISH,
  EYE_FOV,
  FLOATS,
  basis,
  box,
  bucket,
  face,
  glow,
  ground,
  group,
  pack,
  project,
  rgb,
  rod,
  streak,
  zoom,
} from './geometry.ts';

/** The vertices of `floats`, each as its position, colour and texture coordinate. */
function vertices(floats: readonly number[]) {
  const found: { p: number[]; c: number[]; st: number[] }[] = [];
  for (let at = 0; at < floats.length; at += FLOATS) {
    const one = floats.slice(at, at + FLOATS);
    found.push({ p: one.slice(0, 3), c: one.slice(3, 6), st: one.slice(6, 8) });
  }
  return found;
}

const near = (actual: number, expected: number, what: string) =>
  assert.ok(Math.abs(actual - expected) < 1e-12, `${what}: ${actual}, expected ${expected}`);

/** A picture for tests: only its identity matters here. */
const picture = (name: string) => ({ name }) as unknown as OffscreenCanvas;

test('a colour is read from #rrggbb or a number alike, and parsed once', () => {
  assert.deepEqual(rgb('#ff8000'), [1, 128 / 255, 0]);
  assert.deepEqual(rgb(0xff8000), [1, 128 / 255, 0]);
  assert.equal(rgb('#ff8000'), rgb('#ff8000'));
});

test('a face is lit once from its normal: brighter facing up, and bright channels lifted more than dark ones', () => {
  const out: number[] = [];
  face(out, [0, 0, 0], [1, 0, 0], [1, 0, -1], [0, 0, -1], '#ff8000');
  // Facing up: k = .76 + .32 + .05 = 1.13; each channel v becomes v * (k + (1 - k) * max(0, v - .45)).
  const [k, green] = [1.13, 128 / 255];
  const lit = vertices(out);
  assert.equal(lit.length, 6);
  near(lit[0]?.c[0] ?? Number.NaN, 1 * (k + (1 - k) * 0.55), 'red');
  near(lit[0]?.c[1] ?? Number.NaN, green * (k + (1 - k) * (green - 0.45)), 'green');
  assert.equal(lit[0]?.c[2], 0);
  assert.deepEqual(
    lit.map((one) => one.p),
    [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, -1],
      [1, 0, -1],
      [0, 0, -1],
      [0, 0, 0],
    ],
    'the quad is p q r, then r s p',
  );
  assert.ok(lit.every((one) => one.st[0] === 0 && one.st[1] === 0));
});

test('a number names the finish of its face above its colour, and ground carries its slope and its sun', () => {
  const plain: number[] = [],
    glass: number[] = [];
  face(plain, [0, 0, 0], [1, 0, 0], [1, 0, -1], null, 0x336699);
  face(glass, [0, 0, 0], [1, 0, 0], [1, 0, -1], null, 0x336699 | (FINISH.glass << 24));
  assert.deepEqual(
    vertices(glass).map((one) => one.c),
    vertices(plain).map((one) => one.c),
  );
  assert.ok(vertices(plain).every((one) => one.st[0] === 0) && vertices(glass).every((one) => one.st[0] === 1));
  const land: number[] = [];
  const corner = (slope: number, sun: number) => ({ light: [0.1, 0.2, 0.3] as const, slope, sun });
  ground(land, [0, 0, 0], [1, 0, 0], [0, 0, 1], corner(0, 0), corner(0.5, 0.5), corner(1, 1));
  // The shader takes 2.5 to 3.5 as ground, so the sun may never carry a corner out of that.
  assert.ok(vertices(land).every(({ st }) => Math.abs(st[0]! - FINISH.ground) <= 0.4 + 1e-12));
  assert.deepEqual(
    vertices(land).map(({ st }) => st[1]),
    [0, 0.5, 1],
  );
  assert.ok(vertices(land)[0]!.st[0]! < vertices(land)[2]!.st[0]!);
});

test('a triangle is three vertices, and a face with no area is lit as one with no normal', () => {
  const out: number[] = [];
  face(out, [0, 0, 0], [1, 1, 1], [2, 2, 2], null, '#808080');
  const lit = vertices(out);
  assert.equal(lit.length, 3);
  const grey = 128 / 255;
  near(lit[0]?.c[0] ?? Number.NaN, grey * (0.76 + 0.24 * (grey - 0.45)), 'k is .76 with no normal');
});

test('a box is six faces of two triangles, its corners at its half sizes, turned about y by ry', () => {
  const out: number[] = [];
  box(out, 1, 2, 3, 2, 4, 6, '#ffffff');
  const corners = vertices(out).map((one) => one.p);
  assert.equal(corners.length, 36);
  for (const [axis, centre, half] of [
    [0, 1, 1],
    [1, 2, 2],
    [2, 3, 3],
  ] as const) {
    const values = [...new Set(corners.map((p) => p[axis] ?? Number.NaN))];
    assert.deepEqual(
      values.sort((a, b) => a - b),
      [centre - half, centre + half],
    );
  }
  const turned: number[] = [];
  box(turned, 0, 0, 0, 2, 2, 2, '#ffffff', Math.PI / 2);
  const first = vertices(turned)[0]?.p ?? [];
  // Corner 0 (-1, -1, -1) turned a quarter about y lands at (-1, -1, 1).
  [-1, -1, 1].forEach((value, axis) => near(first[axis] ?? Number.NaN, value, `axis ${axis}`));
});

test('a rod has six sides by default, each a quad, and two fans of end caps, all at its radius', () => {
  const out: number[] = [];
  rod(out, [0, 0, 0], [0, 0, -2], 0.5, '#ffffff');
  const all = vertices(out).map((one) => one.p);
  assert.equal(all.length, 6 * 6 + 2 * 6 * 3);
  for (const [x, y] of all) {
    const radius = Math.hypot(x ?? 0, y ?? 0);
    assert.ok(Math.abs(radius) < 1e-12 || Math.abs(radius - 0.5) < 1e-12, `off the rod: ${radius}`);
  }
  const fewer: number[] = [];
  rod(fewer, [0, 0, 0], [0, 1, 0], 0.1, '#ffffff', 4);
  assert.equal(vertices(fewer).length, 4 * 12);
});

test("a glow faces the camera: its corners are its radius along the camera's right and up, its colour scaled", () => {
  const m = basis({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
  const out: number[] = [];
  glow(out, m, 1, 2, -5, 0.5, '#ff0000', 0.25);
  const corners = vertices(out);
  assert.deepEqual(
    corners.map((one) => one.p),
    [
      [0.5, 2.5, -5],
      [1.5, 2.5, -5],
      [1.5, 1.5, -5],
      [0.5, 2.5, -5],
      [1.5, 1.5, -5],
      [0.5, 1.5, -5],
    ],
  );
  assert.deepEqual(
    corners.map((one) => one.st),
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ],
  );
  assert.deepEqual(corners[0]?.c, [0.25, 0, 0]);
  const whole: number[] = [];
  glow(whole, m, 0, 0, 0, 1, '#ff0000');
  assert.deepEqual(vertices(whole)[0]?.c, [1, 0, 0], 'intensity is 1 when not given');
});

test('a point is projected onto the 768×432 screen: ahead at the centre, k pixels a metre, depth along the view', () => {
  const cam = { x: 0, y: 1, z: 0, yaw: 0, pitch: 0 };
  const m = basis(cam);
  const scale = 1 / Math.tan(EYE_FOV / 2);
  const ahead = project(cam, m, 0, 1, -10);
  near(ahead.x, 384, 'x');
  near(ahead.y, 216, 'y');
  near(ahead.depth, 10, 'depth');
  near(ahead.k, (scale * 216) / 10, 'k');
  const upRight = project(cam, m, 1, 2, -10);
  near(upRight.x, 384 + ahead.k, 'right is +x');
  near(upRight.y, 216 - ahead.k, 'up is -y');
  near(project(cam, m, 0, 1, 10).k, (scale * 216) / 0.04, 'behind, k is held at a depth of .04');
  near(project({ ...cam, fov: Math.PI / 2 }, basis({ ...cam, fov: Math.PI / 2 }), 0, 1, -2).k, 108, 'fov is vertical');
});

test('every shape sees at least all of the 16∶9 view: a wider one more at the sides, a narrower one more above', () => {
  assert.deepEqual(zoom(768, 432), [1, 1], 'the reference, exactly');
  assert.deepEqual(zoom(1536, 864), [1, 1]);
  const cam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  const m = basis(cam);
  // Two points the reference shows at its right edge and at its top edge.
  const across = (384 * 10) / (216 * m.scale),
    up = 10 / m.scale;
  near(project(cam, m, across, 0, -10).x, 768, 'the right edge, at 16∶9');
  near(project(cam, m, 0, up, -10).y, 0, 'the top edge, at 16∶9');
  // Each shape: its screen, then where those two points fall on it.
  const shapes: [number, number, number, number][] = [
    [1024, 432, 896, 0],
    [576, 432, 576, 54],
    [432, 432, 432, 216 - 216 * (432 / 768)],
  ];
  for (const [width, height, x, y] of shapes) {
    near(project(cam, m, across, 0, -10, width, height).x, x, `the right edge on ${width}×${height}`);
    near(project(cam, m, 0, up, -10, width, height).y, y, `the top edge on ${width}×${height}`);
  }
});

test('a streak faces the eye, tapers from end to end and fades along its length', () => {
  const out: number[] = [];
  streak(out, [0, 0, 5], [0, 0, 0], [4, 0, 0], 1, 0.5, '#ffffff', 1, 0.25);
  const corners = vertices(out);
  assert.equal(corners.length, 12);
  for (const { p, c, st } of corners) {
    const far = p[0] === 4,
      middle = p[1] === 0;
    if (!middle) near(Math.abs(p[1]!), far ? 0.5 : 1, 'its half-width');
    near(p[2]!, 0, 'its flat face is to the eye');
    near(c[0]!, far ? 0.25 : 1, 'its light');
    assert.equal(st[0], 0.5, 'it is a glow along its middle column');
    assert.equal(st[1], middle ? 0.5 : 0, 'brightest along its own middle, whatever its two widths');
  }
});

test('a batch packs plain, then tiles and sprites by picture as first drawn, then glow; empty ones are left out', () => {
  const o = bucket();
  const [one, two] = [picture('one'), picture('two')];
  const p: Point = [0, 0, 0];
  face(o.glow, p, [1, 0, 0], [0, 1, 0], null, '#ffffff');
  face(group(o.sprite, two), p, [1, 0, 0], [0, 1, 0], null, '#ffffff');
  face(group(o.tile, two), p, [1, 0, 0], [0, 1, 0], [0, 0, 1], '#ffffff');
  face(group(o.tile, one), p, [1, 0, 0], [0, 1, 0], null, '#ffffff');
  face(o.plain, p, [1, 0, 0], [0, 1, 0], null, '#ffffff');
  group(o.sprite, one);
  const { specs, data, count } = pack(o);
  assert.deepEqual(
    specs.map(({ mode, tex, off, len }) => [mode, tex, off, len]),
    [
      [0, null, 0, 3],
      [1, two, 3, 6],
      [1, one, 9, 3],
      [2, two, 12, 3],
      [5, null, 15, 3],
    ],
  );
  assert.equal(count, 18 * FLOATS);
  assert.equal(data.length, count);
  assert.deepEqual([...data.subarray(0, FLOATS)], o.plain.slice(0, FLOATS).map(Math.fround));
});

test('a frame is packed into the spare floats when they hold it, else into new ones twice as many', () => {
  const o = bucket();
  face(o.plain, [0, 0, 0], [1, 0, 0], [0, 1, 0], null, '#ffffff');
  const spare = new Float32Array(100);
  assert.equal(pack(o, spare).data, spare);
  const small = new Float32Array(8);
  const grown = pack(o, small).data;
  assert.equal(grown.length, 24);
  assert.equal(pack(o, null).data.length, 24, 'a cached batch gets exactly its own');
});
