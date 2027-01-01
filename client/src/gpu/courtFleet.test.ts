import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capitalHull } from './capitalHulls.ts';
import { fitFleet } from './courtFleet.ts';
import { incoming } from './courtFlights.ts';
import { drive, transferUnit, wake } from './raumWake.ts';
import { courierName, motion, position, shipName, shuttleName, type City, type Lamp, type Part } from './raumData.ts';
import { approach, diff, lens, type V } from './raumPath.ts';

const part = (id: string): Part => ({
  id,
  track: [],
  first: 0,
  count: 27,
  min: [-16, -3, -8],
  max: [16, 3, 8],
});

test('Kestrel 07 keeps its own mesh and lights while relief borrows the unmarked carrier', () => {
  const shuttle = { ...part(shuttleName), first: 27, count: 6 };
  const beacon: Lamp = [[-12.24, -1.53, 12.55], 1.34, [1, 0.31, 0.22], 0.8, shuttleName];
  const carrier = part(shipName);
  const city = { parts: [carrier, shuttle], movers: [], glows: [beacon] } as unknown as City;
  const original = structuredClone(city.parts);
  const flights = fitFleet(city, new Float32Array(33 * 12), []);
  assert.deepEqual(city.parts, original);
  assert.deepEqual(city.glows, [beacon]);
  assert.equal(motion(shuttle, 8, approach(8)), null);
  const release = approach(15);
  assert.equal(motion(shuttle, 15, release), release.shuttle);
  assert.equal(motion(carrier, 15, release), release.hull);
  assert.equal(motion(shuttle, 70, lens([0, 0, 0], 0, 0, 0, 1)), null);
  const relief = flights.find((part) => part.id === incoming);
  assert.ok(relief);
  assert.equal(relief.first, carrier.first);
  assert.equal(relief.count, carrier.count - 24);
  assert.equal(relief.keelScale, transferUnit / 19.5);
});

test('the market tug clears the buildings without flattening its route or moving other flights', () => {
  const tug = part('High market / Pier tug');
  tug.track = [
    [22.4, 2.938, 0, 0],
    [22.8, 2.8, 2.45, 0.31],
    [22.6, 3, -2.45, -0.31],
  ];
  const dart = part('Flight / Dart 16');
  dart.track = [[23, 27, 1, 0]];
  const original = structuredClone(tug.track);
  const city = { parts: [part(shipName), tug, dart], movers: [], glows: [] } as unknown as City;
  fitFleet(city, new Float32Array(27 * 12), []);
  for (const [index, [x, y, z, yaw]] of tug.track.entries()) {
    const source = original[index]!;
    assert.deepEqual([x, z, yaw], [source[0], source[2], source[3]]);
    assert.ok(y + tug.min[1] > 30 && y + tug.max[1] < 39);
    assert.ok(Math.abs(y - source[1] - (tug.track[0]![1] - original[0]![1])) < 1e-9);
  }
  assert.deepEqual(dart.track, [[23, 27, 1, 0]]);
  assert.equal(city.glows.filter((light) => light[4] === tug.id).length, 2);
});

test('Kestrel exhaust and wing lights follow the bank while relief still uses the Keel drives', () => {
  for (const kind of ['kestrel', 'keel'] as const) {
    const t = kind === 'kestrel' ? 32 : 70;
    const cam = approach(32);
    const pose = cam.shuttle!;
    const lights: V[] = [];
    wake(
      cam,
      pose,
      t,
      () => {},
      (point) => lights.push(point),
      kind,
    );
    const lit = (local: V) => lights.some((point) => Math.hypot(...diff(point, position(pose, local))) < 1e-6);
    for (const side of [-1, 1]) {
      assert.equal(lit([side * 6, 0, 13.81]), kind === 'kestrel');
      assert.equal(lit([side * 12.19, -1.54, 12.38]), kind === 'kestrel');
      assert.equal(lit(drive(side)), kind === 'keel');
    }
  }
});

test('The four high routes use the opening hulls and engines, fitted to the flight axis', () => {
  const lanes = ['84', '39', '21', '19'].map((code) => part('Flight / Tanker ' + code));
  const city = { parts: [part(shipName), ...lanes], movers: [], glows: [] } as unknown as City;
  const source = new Float32Array(27 * 12);
  const extra = [new Float32Array(6 * 12)];
  fitFleet(city, source, extra);
  let offset = source.length / 12 + 6 + extra[1]!.length / 12;
  lanes.forEach((lane, faction) => {
    const hull = capitalHull(faction, true);
    assert.equal(lane.first, offset);
    assert.equal(lane.count, hull.faces.length * 3);
    offset += lane.count;
    const chunk = extra[faction + 2]!;
    assert.equal(chunk.length, lane.count * 12);
    // The fixture's lane length of 16 produces a capital 32 units long.
    const rotate = ([x, y, z]: V): V => [z, y, -x];
    let i = 0;
    for (const face of hull.faces)
      for (const point of [face.a, face.b, face.c]) {
        const xyz: V = [chunk[i]!, chunk[i + 1]!, chunk[i + 2]!];
        assert.ok(Math.hypot(...diff(xyz, rotate(point))) < 0.00001);
        assert.equal(chunk[i + 11], face.lit ? 11 : 10);
        i += 12;
      }
    const lamps = city.glows.filter((glow) => glow[4] === lane.id);
    assert.ok(lamps.length > 0);
    assert.deepEqual(
      lamps.map((glow) => glow[0]),
      hull.engines.map((jet) => rotate(jet.at)),
    );
  });
});

test('The courier leaves bow first, follows the launch pitch and never points at its reset point', () => {
  const courier = part(courierName);
  courier.track = [
    [0, 1, 0, 0],
    [3, 5, 0, 0],
    [180, 9, 0, 0],
  ];
  const cam = lens([0, 0, 0], 0, 0, 0, 1);
  const pose = motion(courier, 60, cam);
  assert.ok(pose);
  const bow = position(pose, [0, 0, -5]);
  assert.ok(Math.hypot(...diff(bow, [3, 5, 0])) < 0.000001);
  assert.equal(motion(courier, 60.2, cam), null);
});

test('A missing commissioned hull cannot silently restore legacy aircraft', () => {
  const city = { parts: [part('Flight / Dart 16')] } as unknown as City;
  assert.throws(() => fitFleet(city, new Float32Array(0), []), /Missing Raum Keel/);
});
