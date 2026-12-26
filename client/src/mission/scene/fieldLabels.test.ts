import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldLabels } from './fieldLabels.ts';

test('zoom reserves squad and primary marks, keeps inset symbols in bounds and never paints an off-map anchor', () => {
  const labels = fieldLabels(84, true);
  labels.reserve(330, 180, 9);
  assert.equal(labels.place(143, 185, 1), undefined);
  assert.equal(labels.place(467, 185, 1), undefined);
  assert.equal(labels.place(306, 180, 1)?.u, 282);
  const edge = labels.place(461, 289, 1)!;
  assert.ok(edge.u <= 460 && edge.v <= 290);
  if (edge.middle !== undefined) assert.ok(edge.middle <= 436 && edge.v <= 275);
});

test('the overview protects the legend and drops crowded field marks before overwriting the mission', () => {
  const labels = fieldLabels(0, false);
  assert.ok(labels.place(153, 140, -1)!.u > 152);
  labels.reserve(280, 175, 80);
  assert.equal(labels.place(280, 175, 1), undefined);
  const cluster = fieldLabels(0, true);
  const marks = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const slot = cluster.place(300, 190, 1);
    if (!slot) break;
    const key = [slot.u, slot.v].join();
    assert.ok(!marks.has(key));
    marks.add(key);
  }
  assert.ok(marks.size > 2 && marks.size < 40);
});
