import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { sightMotion } from './sightMotion.ts';

const shot = { moving: true, steady: false, tick: 2, shift: [0, 0] } as const;

test('ADS follows every sidearm receiver exposure at the aim point and both edges of the optic', () => {
  // Record the actual transforms with which the gun kit bakes each aimed frame.
  const kit = ['view', 'live'].map((name) =>
    readFileSync(new URL('../../../../tools/guns/page/src/' + name + '.js', import.meta.url), 'utf8'),
  );
  const frames: number[][] = [];
  const pen = {
    save() {},
    restore() {},
    drawImage() {},
    transform(...matrix: number[]) {
      frames.push(matrix);
    },
    translate(x: number, y: number) {
      frames.at(-1)!.push(x, y);
    },
  };
  runInNewContext(
    [...kit, 'CARMINE_KICK.ms.forEach((_, i) => drawCarmine(pen, CARMINE_KICK, i, {}, null, 0, true))'].join('\n'),
    { pen },
  );
  assert.equal(frames.length, 12);
  for (const [tick, matrix] of frames.entries()) {
    const m = sightMotion({ turns: true }, { ...shot, tick });
    const [a, b, c, d, x, y, tx, ty] = matrix as [number, number, number, number, number, number, number, number];
    for (const u of [-28, 0, 28]) {
      const v = u / 2;
      const rx = 96 + u + tx;
      const ry = 62 + v + ty;
      assert.ok(Math.abs(m.x + m.a * u - m.b * v - (x + a * rx + c * ry)) < 1e-6, 'x at frame ' + tick);
      assert.ok(Math.abs(m.y + m.b * u + m.a * v - (y + b * rx + d * ry)) < 1e-6, 'y at frame ' + tick);
    }
  }
});

test('reduced motion and resting sidearms stay centered, long guns use the selected recoil once', () => {
  const home = { x: 96, y: 62, a: 1, b: 0 };
  assert.deepEqual(sightMotion({ turns: true }, { ...shot, steady: true }), home);
  assert.deepEqual(sightMotion({ turns: true }, { ...shot, moving: false }), home);
  assert.deepEqual(sightMotion({ turns: true }, { ...shot, tick: 11 }), home);
  assert.deepEqual(sightMotion({ turns: false }, { ...shot, shift: [2, -4] }), { x: 98, y: 50, a: 1, b: 0 });
});
