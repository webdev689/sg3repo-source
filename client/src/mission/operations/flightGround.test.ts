import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flora, species, withFieldSeed } from '../field/kit.ts';
import type { FieldG, Picture } from '../render/g.ts';
import { groundTile, paintField } from './ecology.ts';
import { flightGround } from './flightGround.ts';
import { groundFor, survey } from './missionAt.ts';
import { siteFrame } from './siteKit.ts';

test('the flight survey carries the actual peaks and aerials beyond the Chain Ridge command posts', () => {
  const sides = { ours: 'Dorset', theirs: 'Crimson', attacks: true, garrison: null } as const;
  const made = survey({
    at: 'tern/chain-ridge',
    kind: 'conquest',
    level: 1,
    day: 20_000,
    won: 1,
    cause: { front: 0, sides },
  });
  assert.ok(made.kind === 'conquest');
  const { region, land } = groundFor(made, null);
  const { west, north, heights, shut } = made.plan.ground;
  // The mission header is six words, followed by signed centimetres and then one flag per sample.
  const flags = land.subarray(24 + heights.length * 2, 24 + heights.length * 3);
  assert.ok(shut.includes(1), 'this survey must contain mountains');
  for (const [id, kind] of shut.entries()) {
    assert.equal(flags[id]! & 9, kind === 1 ? 9 : Number(kind > 0), 'only a cliff permits a local foothold');
  }
  const high = peaksOf(land, west, north);

  // On the original departure this ridge was outside the playable survey. The summit inside it exceeds i16 cm.
  assert.ok(region.height(252, -292) > 380 && high(252, -292) >= region.height(252, -292));
  const peak = heights.reduce((best, y, i) => (y > heights[best]! ? i : best), 0);
  const { x, z } = made.plan.ground.place(peak);
  assert.ok(heights[peak]! > 327.67 && high(x, z) >= heights[peak]!);
  const relay = region.sites.find(({ kind }) => kind === 'relay')!;
  const [u, y, v] = siteFrame(relay.x, relay.y, relay.z, relay.angle, region.seed + relay.id * 1111).p(0, 37, -11);
  assert.ok(high(u, v) >= y, 'the tip of the suspended aerial');

  // Force a single steep peak on a backdrop vertex 480 m past an edge. The full adjacent triangle counts.
  const edge = region.radius;
  const sky = flightGround(
    { ...region, raw: (x, z) => (x === edge + 480 && z === 0 ? 811.2 : 0) },
    [edge - 32, -16, edge, 16],
    [],
    { fixed: [], open: [] },
  );
  assert.equal(sky[33 * 66 + 32 + 2 + 29], 812);
});

function peaksOf(land: Uint8Array, west: number, north: number) {
  const left = Math.floor(west / 16) * 16 - 512,
    top = Math.floor(north / 16) * 16 - 512,
    w = Math.ceil((west + 800 + 512 - left) / 16),
    h = Math.ceil((north + 800 + 512 - top) / 16);
  const start = land.length - w * h * 2;
  assert.equal(new TextDecoder().decode(land.subarray(start - 4, start)), 'AIR1');
  const view = new DataView(land.buffer, land.byteOffset + start, w * h * 2);
  return (x: number, z: number) =>
    view.getUint16(2 * (Math.floor((z - top) / 16) * w + Math.floor((x - left) / 16)), true);
}

test('the flight grid covers the seeded tree crowns and inclined crystal tips in the actual field mesh', () => {
  const saved = flora.splice(0, flora.length, ...species.map(() => ({}) as Picture));
  try {
    for (const [at, i, j] of [
      ['juniper/sower-fen', 5, 7],
      ['thorn/needle-field', 10, 9],
    ] as const) {
      const made = survey({ at, kind: 'open', level: 1, day: 20_000, won: 1, cause: null });
      assert.ok(made.kind === 'open');
      const { west, north } = made.plan.ground;
      const { land, region } = groundFor(made, null);
      const high = peaksOf(land, west, north);
      let checked = 0;
      const check = (x: number, y: number, z: number) => {
        if (y <= region.height(x, z) + 15) return;
        assert.ok(high(x, z) >= y, at + ' at ' + [x, y, z].join(', '));
        checked++;
      };
      const pen: Pick<FieldG, 'ground' | 'tri' | 'quad' | 'sprite' | 'rod'> = {
        ground() {},
        quad() {},
        rod() {},
        tri(a, b, c) {
          for (const p of [a, b, c]) check(...p);
        },
        sprite(_img, x, y, z, _w, h) {
          check(x, y + h, z);
        },
      };
      const paint = paintField(region);
      withFieldSeed(region.seed + 19391 * (j * 16 + i), () =>
        groundTile(pen as FieldG, region, paint, 32 * i, 32 * j, 32),
      );
      assert.ok(checked > 0, at);
    }
  } finally {
    flora.splice(0, flora.length, ...saved);
  }
});
