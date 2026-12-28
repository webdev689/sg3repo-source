import assert from 'node:assert/strict';
import { test } from 'node:test';
import { glint, reflected } from './bounce.ts';

test('dark and neutral ambient leave the painted sheet alone while blue sky and fire share one receiver', () => {
  const blue = reflected(0x627db7, undefined);
  assert.equal(blue[0], 0);
  assert.ok(blue[2] > blue[1] && blue[1] > 0);
  assert.equal(reflected(0x627db7, [0, 0, 0]), blue);
  const fire = reflected(0x627db7, [1, 0.3, 0]);
  assert.equal(fire[0], 1);
  assert.equal(fire[2], blue[2]);
  const boxes: unknown[] = [];
  const ctx = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillRect(...at: number[]) {
      boxes.push([this.globalCompositeOperation, ...at]);
    },
  };
  const pen = ctx as unknown as OffscreenCanvasRenderingContext2D;
  glint(pen, reflected(0x808080, undefined), 1, 2, 3, 4);
  assert.equal(boxes.length, 0);
  glint(pen, fire, 41, 27, 16, 11);
  assert.deepEqual(boxes, [['source-atop', 41, 27, 16, 11]]);
  assert.equal(ctx.globalAlpha, 1);
  assert.equal(ctx.globalCompositeOperation, 'source-over');
});
