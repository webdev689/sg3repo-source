import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { hangarOf } from '../../../../shared/crew/hangar.ts';
import { decodeMeerkat, type MeerkatRig } from '../field/meerkatRig.ts';
import { decodePanther, LAMP } from '../field/pantherRig.ts';
import type { Model, Picture, Point } from '../render/g.ts';
import { VERTEX_BYTES } from './frame.ts';
import { coat, park, still } from './parked.ts';

/** One vertex of a still model: its place, its place on the sheet, its light and how far it glows. */
function vertex(buffer: ArrayBuffer, index: number) {
  const view = new DataView(buffer, index * VERTEX_BYTES, VERTEX_BYTES);
  return {
    place: [0, 4, 8].map((byte) => view.getFloat32(byte, true)),
    sheet: [12, 14].map((byte) => view.getUint16(byte, true)),
    light: [16, 17, 18].map((byte) => view.getUint8(byte)),
    glow: view.getUint8(19),
  };
}

test('a still model keeps where each part is put, dims its light to the hangar’s, and lets its lamps glow', () => {
  const lamp = Math.fround(LAMP);
  const vertices = Float32Array.of(1, 2, 3, 1, 1, 1, 0.5, 1, 0, 0, 0, lamp, lamp, lamp, 0, 0);
  const quarter: [Point, Point, Point] = [
    [0, 0, -1],
    [0, 1, 0],
    [1, 0, 0],
  ];
  const buffer = still((pen) => {
    pen.model({ vertices } as Model, ...quarter, [10, 0, 0], [0.5, 1, 1]);
    pen.quad([0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], '#ff0000');
  });
  assert.equal(buffer.byteLength, (2 + 6) * VERTEX_BYTES);
  assert.deepEqual(vertex(buffer, 0), { place: [13, 2, -1], sheet: [32768, 65535], light: [56, 119, 127], glow: 0 });
  assert.deepEqual(vertex(buffer, 1), { place: [10, 0, 0], sheet: [0, 0], light: [255, 255, 255], glow: 255 });
  assert.deepEqual(vertex(buffer, 4).place, [1, 0, 1], 'a shadow is two triangles');
  assert.deepEqual(vertex(buffer, 4).light, [112, 0, 0]);
});

test('the livery goes on the camouflage alone, dark where it was dark', () => {
  const width = 1024;
  const data = new Uint8ClampedArray(width * width * 4).fill(88);
  const at = (across: number, down: number) => (down * width + across) * 4;
  data.fill(44, at(10, 700), at(11, 700));
  coat({ data, width }, '#c80000');
  const ink = (across: number, down: number) => [...data.subarray(at(across, down), at(across, down) + 4)];
  assert.deepEqual(ink(9, 700), [166, 26, 26, 88]);
  assert.deepEqual(ink(10, 700), [83, 13, 13, 44]);
  for (const [across, down] of [
    [9, 552],
    [9, 990],
    [1000, 700],
  ] as const)
    assert.deepEqual(ink(across, down), [88, 88, 88, 88], `${across}, ${down} is not armor`);
});

test('the Mastiff stands on either free lift and keeps its arm below the hoist', () => {
  // Leave out the Panther's triangles so only the walker's geometry and the Panther's shadows reach the deck.
  const blank = { vertices: new Float32Array(), texture: {} as Picture };
  const panther = { hull: blank, turret: blank, barrel: blank, fl: blank, fr: blank, rl: blank, rr: blank };
  const rigs = { panther, meerkat: {} as MeerkatRig };
  const shapes = new Set<number>();
  for (const arm of ['mastiff', 'mastiffAuto', 'mastiffCannon', 'mastiffLauncher'])
    for (const side of [1, -1]) {
      const { buffer, groups } = park(hangarOf({ [arm]: 1, panther: side < 0 ? 1 : 0 }), rigs);
      if (side === 1) shapes.add(buffer.byteLength);
      const positions = new Float32Array(buffer);
      let floor = Infinity,
        hoist = -Infinity;
      assert.equal(groups[0]!.count, buffer.byteLength / VERTEX_BYTES);
      for (let index = 0; index < positions.length; index += VERTEX_BYTES / 4) {
        const x = positions[index]!,
          y = positions[index + 1]!,
          z = positions[index + 2]!;
        if (side < 0 && x > 0) continue;
        assert.ok(x * side > 0.7 && x * side < 5.3, 'inside the lift');
        assert.ok(z > 24 && z < 31.6, 'clear of the gate');
        floor = Math.min(floor, y);
        if (z > 28.7 && z < 29.9) hoist = Math.max(hoist, y);
      }
      assert.ok(Math.abs(floor + 4.077) < 0.001, 'soles on the deck');
      assert.ok(Number.isFinite(hoist) && hoist < -0.26, 'the lowered barrel passes under the hoist');
    }
  assert.equal(shapes.size, 4, 'each lift carries the gun the commander chose');
});

const stage = process.env.STARGRIM_REFERENCE;
test('each vehicle stands on its own lift, clear of the gate and the hoist', { skip: !stage }, () => {
  const bytes = (name: string) => {
    const file = readFileSync(join(stage!, `derived/${name}/exterior.bin`));
    return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  };
  const picture = {} as Picture;
  const rigs = {
    panther: decodePanther(bytes('panther'), picture),
    meerkat: decodeMeerkat(bytes('meerkat'), picture),
  };
  const sides = { panther: 1, pantherSupply: 1, meerkatAuto: -1, meerkatCannon: -1, meerkatLauncher: -1 };
  for (const [id, side] of Object.entries(sides)) {
    const { buffer, groups } = park(hangarOf({ [id]: 1 }), rigs);
    const { count } = groups[0]!;
    assert.equal(count, buffer.byteLength / VERTEX_BYTES);
    const places = Array.from({ length: count }, (_none, index) => vertex(buffer, index).place);
    const reach = (axis: number, among = places) => {
      const along = among.map((place) => place[axis]!);
      return along.reduce(([low, high], at) => [Math.min(low!, at), Math.max(high!, at)], [Infinity, -Infinity]);
    };
    const [port, starboard] = reach(0).map((at) => at * side);
    assert.ok(Math.min(port!, starboard!) > 0.7 && Math.max(port!, starboard!) < 5.3, `${id} is on its own lift`);
    const [foot] = reach(1);
    assert.ok(Math.abs(foot! + 4.077) < 0.03, `${id} stands on the lift, at ${foot}`);
    const [back, front] = reach(2);
    assert.ok(back! > 24 && front! < 31.6, `${id} is clear of the gate, at ${front}`);
    const [, top] = reach(
      1,
      places.filter(([, , at = 0]) => at > 28.7 && at < 29.9),
    );
    assert.ok(top! < -0.26, `${id} is clear of the hoist, at ${top}`);
  }
});
