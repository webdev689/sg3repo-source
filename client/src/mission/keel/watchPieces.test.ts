import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BRIDGE_Z } from '../../platform/vessel.ts';
import { watchStations } from '../../platform/watchStations.ts';
import { VERTEX_BYTES } from './frame.ts';
import { HANGAR, Kit, type Point } from './kit.ts';
import { watchPieces } from './watchPieces.ts';

/** Project the illuminated faces toward an operator. A strip buried at the
 *  chart's 1.033 m rim, edge-on to the viewer, or above eye level cannot count. */
function litArea(buffer: ArrayBuffer, eye: Point, side: number) {
  const data = new DataView(buffer);
  const point = (b: number): Point => [
    data.getFloat32(b, true),
    data.getFloat32(b + 4, true),
    data.getFloat32(b + 8, true),
  ];
  const delta = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  let area = 0;
  for (let b = 0; b < buffer.byteLength; b += 3 * VERTEX_BYTES) {
    if (data.getUint8(b + 19) !== 255) continue;
    const a = point(b);
    if (a[0] * side <= 0 || a[1] < 1.11) continue;
    const [x, y, z] = delta(point(b + 2 * VERTEX_BYTES), a);
    const [u, v, w] = delta(point(b + VERTEX_BYTES), a);
    const ray = delta(eye, a);
    const toward = (y * w - z * v) * ray[0] + (z * u - x * w) * ray[1] + (x * v - y * u) * ray[2];
    area += Math.max(0, toward) / (2 * Math.hypot(...ray));
  }
  return area;
}

test('the plotting and sensor faces rise toward their operators and both command displays face the passage', () => {
  const tiles = new Proxy({}, { get: () => ({ x: 0, y: 0, w: 64, h: 64 }) });
  const bridge = watchPieces.filter(({ slot }) => slot === 'bridge');
  assert.equal(bridge.length, 3);
  for (const { tier, draw, name } of bridge) {
    const kit = new Kit({ size: [64, 64], tiles }, HANGAR);
    draw(kit);
    const buffer = kit.finish();
    const stations = watchStations.filter((s) => s.slot === 'bridge' && (tier === 3 || s.tier === tier));
    assert.equal(stations.length, tier === 3 ? 2 : 1);
    for (const { x, z } of stations) {
      const eye: Point = tier === 3 ? [0, 1.64, BRIDGE_Z + 3.7] : [x, 1.62, z];
      assert.ok(litArea(buffer, eye, Math.sign(x)) > 0.002, name);
    }
    const data = new DataView(buffer);
    for (let b = 0; b < buffer.byteLength; b += VERTEX_BYTES)
      assert.ok(data.getFloat32(b + 4, true) < 1.4, name + ' blocks the view over the chart');
  }
});
