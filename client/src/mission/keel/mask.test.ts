import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VERTEX_BYTES } from './frame.ts';
import { type Ink, paintMask } from './mask.ts';

/** A context that writes down what it is asked to paint; its inks are only ever strings here. */
function recorder(): { ink: Ink; said: string[] } {
  const said: string[] = [];
  const ink: Omit<Ink, 'fillStyle' | 'strokeStyle'> & { fillStyle: string; strokeStyle: string } = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    beginPath: () => said.push('begin'),
    lineTo: (x, y) => said.push(`line ${x} ${y}`),
    closePath: () => said.push('close'),
    stroke: () => said.push(`stroke ${ink.strokeStyle}`),
    fill: () => said.push(`fill ${ink.fillStyle}`),
  };
  return { ink, said };
}

/** A buffer of the given positions, one vertex each. */
function hull(points: [number, number, number][]): ArrayBuffer {
  const data = new DataView(new ArrayBuffer(points.length * VERTEX_BYTES));
  points.forEach((p, i) => p.forEach((v, j) => data.setFloat32(i * VERTEX_BYTES + 4 * j, v, true)));
  return data.buffer;
}

test("each triangle the ship carries is projected side-on, stroked and filled in the silhouette's ink", () => {
  const { ink, said } = recorder();
  const buffer = hull([
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 1],
    [5, 5, 5],
    [6, 6, 6],
    [7, 7, 7],
  ]);
  const groups = [
    { name: 'Spine', slot: 'fixed', tier: 0, zone: 'hull', first: 0, count: 3 },
    { name: 'Big drives', slot: 'drives', tier: 2, zone: 'hull', first: 3, count: 3 },
  ];
  paintMask(ink, { groups, buffer }, { drives: 1 });
  assert.deepEqual(said, [
    'begin',
    'line 384 160',
    'line 425 160',
    'line 378 130',
    'close',
    'stroke #050811',
    'fill #050811',
  ]);
});
