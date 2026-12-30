import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capitalHull } from './capitalHulls.ts';
import { fitFleet } from './courtFleet.ts';
import { courierName, motion, position, shipName, type City, type Part } from './raumData.ts';
import { diff, lens, type V } from './raumPath.ts';

const part = (id: string): Part => ({
  id,
  track: [],
  first: 0,
  count: 27,
  min: [-16, -3, -8],
  max: [16, 3, 8],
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
