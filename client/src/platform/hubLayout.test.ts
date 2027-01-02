import assert from 'node:assert/strict';
import { test } from 'node:test';
import { courtStrip, trackerBounds, newsArea } from './hubLayout.ts';

test('news clears the walking compass and First Watch even when the tape stacks under the location', () => {
  for (const [width, height] of [
    [540, 320],
    [640, 360],
    [844, 390],
    [1024, 768],
    [1366, 768],
    [3440, 1440],
  ] as const) {
    const view = { width: width * 2, height: height * 2, ratio: 2, safe: [8, 18, 12, 32] } as const;
    const { tapeY, zoom, plate } = courtStrip(view);
    const tracker = trackerBounds(view, width);
    for (const guided of [true, false]) {
      const { top, start, end } = newsArea(view, guided);
      assert.ok(top >= tapeY + 53 * zoom && top >= plate.y + plate.h);
      assert.ok(start >= 32 && end <= width - 18 && end - start >= 240);
      assert.ok(!guided || top > tracker.y + tracker.h || start > tracker.x + tracker.w);
      assert.ok(top + 115 < height - 12);
    }
  }
});
