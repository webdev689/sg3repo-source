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
  const { heights, shut, side } = made.plan.ground;
  // The mission header is six words, followed by signed centimetres and then one flag per sample. The land goes on
  // past the mission's own square on every side.
  const along = new DataView(land.buffer, land.byteOffset).getInt32(16, true),
    margin = (along - side) / 2,
    flags = land.subarray(24 + along ** 2 * 2, 24 + along ** 2 * 3);
  assert.ok(margin > 0 && shut.includes(1), 'this survey must contain mountains');
  for (const [id, kind] of shut.entries()) {
    const flag = flags[(Math.floor(id / side) + margin) * along + (id % side) + margin]!;
    assert.equal(flag & 9, kind === 1 ? 9 : Number(kind > 0), 'only a cliff permits a local foothold');
  }
  const high = peaksOf(land);

  // R3 moved the crest beyond the return area to the east. The highest vertex within
  // the mission travels in the fine signed-centimetre grid, including its margin.
  const summit = region.height(-472, 140);
  assert.ok(summit > 320 && high(-472, 140) >= summit);
  const peak = heights.reduce((best, y, i) => (y > heights[best]! ? i : best), 0);
  const offset = (Math.floor(peak / side) + margin) * along + (peak % side) + margin;
  const packet = new DataView(land.buffer, land.byteOffset, land.byteLength);
  assert.equal(Math.round(heights[peak]! * 100), 25_865, 'the surveyed crest inside the mission, in centimetres');
  assert.equal(packet.getInt16(24 + 2 * offset, true), Math.round(heights[peak]! * 100));
  const relay = region.sites.find(({ kind }) => kind === 'relay')!;
  const [u, y, v] = siteFrame(relay.x, relay.y, relay.z, relay.angle, region.seed + relay.id * 1111).p(0, 37, -11);
  assert.ok(high(u, v) >= y, 'the tip of the suspended aerial');

  // Continue to cover the exceptional case of an older oversized summit.
  const tall = region.heights.slice();
  tall[(tall.length - 1) / 2] = 391.25;
  const inside = flightGround({ ...region, heights: tall }, [-32, -32, 32, 32], [], { fixed: [], open: [] });
  assert.equal(inside[34 * 68 + 34], 392);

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

function peaksOf(land: Uint8Array) {
  const header = new DataView(land.buffer, land.byteOffset, 24),
    west = header.getInt32(4, true) / 1000,
    north = header.getInt32(8, true) / 1000,
    step = header.getInt32(12, true) / 1000,
    east = west + (header.getInt32(16, true) - 1) * step,
    south = north + (header.getInt32(20, true) - 1) * step,
    left = Math.floor(west / 16) * 16 - 512,
    top = Math.floor(north / 16) * 16 - 512,
    w = Math.ceil((east + 512 - left) / 16),
    h = Math.ceil((south + 512 - top) / 16);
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
      const { land, region } = groundFor(made, null);
      const high = peaksOf(land);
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
