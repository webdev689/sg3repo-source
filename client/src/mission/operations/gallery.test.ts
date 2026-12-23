import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rand, withFieldSeed } from '../field/kit.ts';
import type { Camera, G, Point } from '../render/g.ts';
import { box, face, FLOATS, rod } from '../render/geometry.ts';
import { drawGallery, galleryCamera } from './gallery.ts';
import { provinces } from './provinces.ts';
import type { Landmark, Region } from './regions.ts';

function mine(seed: number, angle: number): Region {
  const shaft: Landmark = {
    kind: 'mine',
    seed: seed + 79,
    radius: 42,
    x: 80.2,
    z: -130.3,
    y: 31.25,
    angle,
    access: { x: 40, z: -35, y: 32, bridge: false },
  };
  const op: Pick<Region, 'landmarks' | 'seed' | 'province'> = { seed, landmarks: [shaft], province: provinces[0] };
  return op as Region;
}
test('the lift landing is 105 metres below the same hoist regardless of site rotation', () => {
  for (const angle of [0, 0.643, Math.PI / 2, Math.PI, -2.9]) {
    const op = mine(872, angle),
      site = op.landmarks[0]!;
    const c = galleryCamera(op, 0);
    assert.ok(Math.abs(c.x - site.x - 11 * Math.sin(angle)) < 1e-10);
    assert.ok(Math.abs(c.z - site.z + 11 * Math.cos(angle)) < 1e-10);
    assert.equal(c.y, site.y - 105 + 1.86);
    assert.deepEqual(galleryCamera(op, -2), c);
    assert.deepEqual(galleryCamera(op, 1.1), galleryCamera(op, 1));
    const bottom = galleryCamera(op, 1);
    assert.ok(bottom.y < c.y - 9);
    const halfway = galleryCamera(op, 0.52);
    assert.deepEqual(galleryCamera({ ...op, missionSeed: 39 }, 0.52), halfway);
    assert.notDeepEqual(galleryCamera(mine(873, angle), 0.52), halfway);
  }
});

function capture(op: Region) {
  const mesh: number[] = [];
  let begun = false,
    done = false,
    cached = false;
  const lights: Point[] = [];
  const cam = galleryCamera(op, 0.43);
  let revision = '';
  const g: Pick<G, 'cam' | 'begin' | 'cache' | 'end' | 'light' | 'glow' | 'box' | 'quad' | 'tri' | 'rod'> = {
    cam,
    begin(camera: Camera, exterior: boolean) {
      assert.equal(exterior, false);
      begun = true;
      this.cam = camera;
    },
    cache(key, draw, rev) {
      assert.ok(begun);
      assert.equal(key, 'ops-mine-gallery');
      revision = rev!;
      cached = true;
      draw();
      cached = false;
    },
    end() {
      done = true;
    },
    light(x, y, z) {
      lights.push([x, y, z]);
    },
    glow() {},
    box: (...args) => box(mesh, ...args),
    quad: (...args) => face(mesh, ...args),
    rod: (...args) => rod(mesh, ...args),
    tri: (a, b, c, color) => {
      if (cached) face(mesh, a, b, c, null, color);
    },
  };
  drawGallery(g as G, op, cam, 18);
  assert.equal(done, true);
  assert.equal(lights.length, 1);
  assert.ok(lights.flat().every(Number.isFinite));
  assert.ok(revision.length);
  return { revision, mesh: new Float32Array(mesh) };
}
test('the cached gallery follows the region and preserves other field random streams', () => {
  const op = mine(7123, 0.87);
  let expected = 0;
  withFieldSeed(358, () => {
    expected = rand();
  });
  withFieldSeed(358, () => {
    const a = capture(op),
      b = capture({ ...op, missionSeed: 188 });
    assert.equal(a.revision, b.revision);
    assert.equal(a.mesh.byteLength, b.mesh.byteLength);
    assert.ok(a.mesh.length > 3 * FLOATS * 3000 && a.mesh.length < 3 * FLOATS * 75000);
    assert.ok(a.mesh.every(Number.isFinite));
    assert.deepEqual(Buffer.from(a.mesh.buffer), Buffer.from(b.mesh.buffer));
    assert.notEqual(capture(mine(92, 0.87)).revision, a.revision);
    assert.equal(rand(), expected);
  });
});

// A centreline inspection can see into the chamber without going through the cage,
// carts, pipe racks or rough strata. Intersect each triangle with the swept eye path.
function intersects(a: Camera, b: Camera, m: Float32Array, i: number) {
  const x = m[i]!,
    y = m[i + 1]!,
    z = m[i + 2]!;
  const u = m[i + FLOATS]! - x,
    v = m[i + FLOATS + 1]! - y,
    w = m[i + FLOATS + 2]! - z;
  const p = m[i + 2 * FLOATS]! - x,
    q = m[i + 2 * FLOATS + 1]! - y,
    r = m[i + 2 * FLOATS + 2]! - z;
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z;
  const hx = dy * r - dz * q,
    hy = dz * p - dx * r,
    hz = dx * q - dy * p;
  const det = u * hx + v * hy + w * hz;
  if (Math.abs(det) < 1e-8) return false;
  const sx = a.x - x,
    sy = a.y - y,
    sz = a.z - z;
  const l = (sx * hx + sy * hy + sz * hz) / det;
  if (l < 0 || l > 1) return false;
  const ix = sy * w - sz * v,
    iy = sz * u - sx * w,
    iz = sx * v - sy * u;
  const k = (dx * ix + dy * iy + dz * iz) / det;
  if (k < 0 || k + l > 1) return false;
  const t = (p * ix + q * iy + r * iz) / det;
  return t >= 0 && t <= 1;
}
test('camera path stays clear of every triangle on the walk to the seam', () => {
  for (const seed of [7314, 1041, 8821]) {
    const op = mine(seed, seed % 5.4),
      { mesh } = capture(op);
    let prior = galleryCamera(op, 0);
    for (let k = 1; k <= 120; k++) {
      const now = galleryCamera(op, k / 120);
      assert.ok(Math.hypot(now.x - prior.x, now.z - prior.z, now.y - prior.y) < 1.8);
      for (let i = 0; i < mesh.length; i += 3 * FLOATS)
        if (intersects(prior, now, mesh, i)) assert.fail('gallery obstacle ' + seed + ' at step ' + k);
      prior = now;
    }
  }
});

test('the pump lamp changes colour gradually and distant lights fade before their draw cutoff', () => {
  const op = mine(9192, 0.37);
  function lighting(d: number) {
    const cam = galleryCamera(op, d / 119);
    let rgb = 0;
    let sum = 0;
    const g: Pick<G, 'cam' | 'begin' | 'cache' | 'end' | 'glow' | 'light' | 'tri'> = {
      cam,
      begin(c) {
        assert.equal(c.gallery, true);
      },
      cache() {},
      end() {},
      tri() {},
      glow(_x, _y, _z, _r, _t, i) {
        sum += i ?? 0;
      },
      light(_x, _y, _z, color) {
        rgb = Number(color);
      },
    };
    drawGallery(g as G, op, cam, 2.16);
    return { rgb, sum };
  }
  const left = lighting(48.995),
    right = lighting(49.005);
  for (const shift of [0, 8, 16]) assert.ok(Math.abs(((left.rgb >> shift) & 255) - ((right.rgb >> shift) & 255)) <= 1);
  for (const d of [35, 43, 51, 59, 93, 99]) {
    assert.ok(Math.abs(lighting(d - 0.002).sum - lighting(d + 0.002).sum) < 0.002);
  }
});
