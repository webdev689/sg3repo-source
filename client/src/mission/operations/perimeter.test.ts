import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G } from '../render/g.ts';
import { perimeter } from './perimeter.ts';
import { roundEdge } from './sortieGround.ts';
import { edge } from './sortiePlan.ts';

test('hazard posts mark the actual open and rotated defense edges, without extending inside them', () => {
  const centre = { x: 121, z: -331 };
  const city = Array.from({ length: 4 }, (_, i) => {
    const turn = 0.81 - (i * Math.PI) / 2;
    return [turn, centre.x * Math.sin(turn) - centre.z * Math.cos(turn) + (i % 2 ? 78 : 104)] as const;
  });
  for (const sides of [city, roundEdge(centre)]) {
    const draw = perimeter(sides);
    const cam = { ...centre, y: 13, pitch: 0, yaw: 0 };
    let posts = 0,
      crosses = 0;
    const pen: Pick<G, 'cam' | 'box' | 'rod'> = {
      cam,
      box(x, y, z, w) {
        if (w !== 0.13) return;
        const beyond = Math.max(...sides.map(([turn, reach]) => Math.sin(turn) * x - Math.cos(turn) * z - reach));
        assert.ok(Math.abs(beyond - 0.38) < 0.002);
        assert.ok(Math.abs(y - 13.49) < 1e-6);
        posts++;
      },
      rod() {
        crosses++;
      },
    };
    draw(pen, () => 13);
    assert.equal(posts, 0, 'no geometry away from the boundary');
    for (const [turn, reach] of sides) {
      const step = reach - centre.x * Math.sin(turn) + centre.z * Math.cos(turn) - 1;
      cam.x = centre.x + Math.sin(turn) * step;
      cam.z = centre.z - Math.cos(turn) * step;
      const before: number = posts;
      draw(pen, () => -4);
      assert.equal(posts, before, 'no posts in open water');
      draw(pen, () => 13);
      assert.ok(posts - before >= 16 && posts - before <= 30, 'even spacing without drawing the far side');
      assert.equal(crosses, posts * 2);
      assert.ok(step < edge);
    }
  }
});
