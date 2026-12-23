import assert from 'node:assert/strict';
import { test } from 'node:test';
import { painter } from './painter.ts';
import { drawRank, rankForService, rankNames } from './soldierRank.ts';

test('soldier ranks change at the service thresholds and accept the whole saved range', () => {
  const points = [0, 1, 2, 5, 6, 11, 12, 19, 20, 0xffffffff];
  assert.deepEqual(
    points.map((n) => rankNames[rankForService(n)]),
    ['Recruit', 'Recruit', 'Trooper', 'Trooper', 'Corporal', 'Corporal', 'Sergeant', 'Sergeant', 'Veteran', 'Veteran'],
  );
  for (const n of [undefined, -1, 2.5, Number.NaN, Infinity, 0x100000000]) {
    assert.equal(rankForService(n), 0);
  }
});

test('each insignia is distinct and stays within the beveled lower-left portrait corner', () => {
  const x = 34,
    y = 21;
  const marks = new Set<string>();
  for (const n of [0, 2, 6, 12, 20]) {
    const pixels = Array<string>(21 * 19).fill('');
    const p = painter(
      {
        rect(left, top, w, h, c) {
          for (let j = top - y; j < top - y + h; j++)
            for (let i = left - x; i < left - x + w; i++) {
              assert.ok(j >= 41 && j < 60);
              assert.ok(i >= Math.max(0, j - 53) && i < 21);
              pixels[(j - 41) * 21 + i] = c;
            }
        },
        icon() {
          assert.fail('insignia should not use a weapon icon');
        },
      },
      { glyphs: {} },
    );
    drawRank(p, x, y, rankForService(n));
    marks.add(pixels.join(','));
  }
  assert.equal(marks.size, 5);
});

import { portrait as fieldFace } from '../crew/head.ts';
import { portrait as identityFace } from '../../platform/portrait/head.ts';
import { portraitMood as fieldExpression } from '../crew/portraitMood.ts';
import { portraitMood as identityExpression } from '../../platform/portrait/portraitMood.ts';
import { drawRank as identityRank } from '../../platform/portrait/soldierRank.ts';
import { serviceProgress, trainingSlots, rankForService as rosterRank } from '../../../../shared/crew/serviceRank.ts';

test('Field and identity views use the original head, mood, rank painter and promotion rules', () => {
  assert.equal(fieldFace, identityFace);
  assert.equal(fieldExpression, identityExpression);
  assert.equal(drawRank, identityRank);
  assert.equal(rankForService, rosterRank);
  for (const [points, expectedRank, earned, span, slots] of [
    [0, 0, 0, 2, 0],
    [1, 0, 1, 2, 0],
    [2, 1, 0, 4, 0],
    [5, 1, 3, 4, 0],
    [6, 2, 0, 6, 1],
    [10, 2, 4, 6, 1],
    [12, 3, 0, 8, 1],
    [14, 3, 2, 8, 1],
    [19, 3, 7, 8, 1],
    [20, 4, 1, 1, 2],
    [0xffffffff, 4, 1, 1, 2],
  ] as const) {
    const value = serviceProgress(points);
    assert.deepEqual(
      [value.rank, value.earned, value.span, trainingSlots(points)],
      [expectedRank, earned, span, slots],
    );
    assert.equal(value.remaining, span - earned);
  }
});
