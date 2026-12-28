import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Bed, Point } from './g.ts';
import {
  FINISH,
  EYE_FOV,
  FLOATS,
  TURNED,
  WORKED,
  basis,
  billboard,
  box,
  bucket,
  face,
  gaze,
  glow,
  ground,
  group,
  pack,
  project,
  rgb,
  rod,
  roundly,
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

test('the player looks where they did, whichever way their hands turn the picture', () => {
  const own = { x: 1, y: 1.6, z: 6, yaw: 0.3, pitch: -0.2, roll: 0.06 };
  assert.deepEqual(gaze(own), basis(own).F);
  assert.deepEqual(gaze({ ...own, yaw: 0.45, pitch: -0.26, look: [0.3, -0.2] }), basis(own).F);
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

/** The corners a picture 2 by 4 at the origin is drawn with, seen from 6 m: each one's place and how far down the
 *  picture it is. */
function corners(deck: number | Bed, height = 1.6) {
  const out: number[] = [];
  billboard(out, [0, -0.5, 0], [2, 4, 1], { x: 0, y: height, z: 6, yaw: 0, pitch: 0 }, deck);
  return Array.from({ length: out.length / FLOATS }, (_, k) => {
    const [x, y, z, w, h, , u, v] = out.slice(k * FLOATS, (k + 1) * FLOATS) as [number, number, number, ...number[]];
    return { x: x + (u! - 0.5) * w!, y: y + (1 - v!) * h!, z, v: v! };
  });
}

test('a thin upper floor cuts off a hatch or death sprite from either side of its slab', () => {
  for (const eye of [-2, 1.6]) {
    const clipped = corners({ y: 0, toward: 0, trim: true }, eye);
    assert.equal(clipped.length, 6);
    assert.equal(Math.min(...clipped.map(({ y }) => y)), 0);
    assert.equal(Math.max(...clipped.map(({ v }) => v)), 0.875);
    assert.equal(corners({ y: 4, toward: 0, trim: true }, eye).length, 0);
  }
});

test('what lies on the ground is folded at the ground line, and its near part lies along the ground', () => {
  const [toward, across] = [0.2, -0.3];
  const flat = corners({ y: 0, toward: 0, across: 0 }),
    leaning = corners({ y: 0, toward, across });
  for (const [all, near, side] of [
    [flat, 0, 0],
    [leaning, toward, across],
  ] as const) {
    assert.equal(all.length, 12);
    const line = 1 - 0.5 / 4;
    for (const { x, y, z, v } of all)
      if (v >= line) assert.ok(Math.abs(y - near * z - side * x) < 1e-9, `${y} at ${x}, ${z}`);
      else assert.equal(z, 0, 'what stands over the line stays where it was');
    const out = Math.max(...all.map(({ z }) => z));
    assert.ok(out > 0.9 && out <= 2.4 * 0.5, `its near edge is ${out} m nearer`);
  }
  const close = Math.max(...corners({ y: 0, toward: 0, across: 0 }, 3).map(({ z }) => z));
  assert.ok(close < 0.9, 'from high up, no nearer than the eye saw it painted');
});

test('what stands on ground that rises to the eye meets it where the slope is, and is hidden by none of it', () => {
  const out: number[] = [];
  const [eye, toward] = [2.2, 0.1];
  billboard(out, [0, -0.5, 0], [2, 4, 1], { x: 0, y: eye, z: 6, yaw: 0, pitch: 0 }, { y: 0, toward });
  const nearer = out[8 * FLOATS + 5]!,
    t = 1 / nearer,
    [y, z] = [eye + t * (-0.5 - eye), 6 * (1 - t)];
  assert.ok(Math.abs(y - toward * z) < 1e-9, `the lowest row meets the ground at ${y}, ${z} m nearer`);
  assert.equal(corners({ y: 0, toward: 0.5 }).length, 6, 'an eye under the slope sees nothing of it');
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

test('a plain box tells each pixel where on its face it is and how long that face is, and a finished one its finish', () => {
  const told = (coordinate: number) => {
    const coded = (coordinate - WORKED.from) / 2,
      side = Math.floor(coded);
    return { at: (coded - side) * 2 - 0.5, long: 2 ** (side / WORKED.steps) / 100 };
  };
  const out: number[] = [];
  box(out, 1, 2, 3, 4, 0.5, 1.5, '#808080');
  assert.equal(out.length, 36 * FLOATS);
  for (const { p, st } of vertices(out)) {
    const [across, up] = [told(st[0]!), told(st[1]!)];
    for (const { at } of [across, up])
      assert.ok(Math.abs(at - Math.round(at)) < 1e-6 && at > -0.1 && at < 1.1, `${at}`);
    for (const { long } of [across, up])
      assert.ok(
        [4, 0.5, 1.5].some((size) => Math.abs(long / size - 1) < 0.012),
        String(long),
      );
    // An upright face runs up from its foot, so dirt lies there and light on the edge above.
    if (Math.abs(up.long - 0.5) < 0.01) assert.equal(Math.round(up.at), p[1]! > 2 ? 1 : 0);
  }
  const lamp: number[] = [];
  box(lamp, 1, 2, 3, 4, 0.5, 1.5, 0x808080 | (FINISH.light << 24));
  assert.ok(vertices(lamp).every(({ st }) => st[0] === FINISH.light));
});

test('a drum is rounder than it is laid out and carries plates all the way round it, and a pole is left as it is', () => {
  assert.deepEqual([roundly(2, 7), roundly(2, 14), roundly(2, 24), roundly(0.1, 6), roundly(2, 4)], [14, 20, 24, 6, 4]);
  const round = (r: number, to: readonly [number, number, number]) => {
    const out: number[] = [];
    rod(out, [0, 0, 0], to, r, '#808080', 12);
    return vertices(out).flatMap(({ st }) => (st[0]! >= WORKED.from ? [st[0]!] : []));
  };
  const upright = round(1.6, [0, 3, 0]),
    lying = round(1.6, [3, 0, 0]),
    plates = Math.round((2 * Math.PI * 1.6) / TURNED.plate);
  assert.equal(upright.length, 12 * 6);
  assert.deepEqual([Math.min(...upright), Math.max(...upright)], [TURNED.upright, TURNED.upright + plates]);
  assert.deepEqual([Math.min(...lying), Math.max(...lying)], [TURNED.lying, TURNED.lying + plates]);
  assert.equal(round(0.1, [0, 3, 0]).length, 0);
});

test('thin cable faces carry one radius while thicker rods and painted finishes keep their material', () => {
  const marks = (radius: number, color: number, sides: number) => {
    const out: number[] = [];
    rod(out, [1, 2, 3], [9, 4, 7], radius, color, sides);
    return [...new Set(vertices(out).map(({ st }) => st[0]))];
  };
  assert.deepEqual(marks(0.047, 0x161c23, 3), [-0.047]);
  assert.deepEqual(marks(0.047, 0x161c23 | (FINISH.light << 24), 3), [FINISH.light]);
  assert.deepEqual(marks(0.047, 0x161c23, 4), [0]);
  assert.deepEqual(marks(0.12, 0x161c23, 3), [0]);
});
