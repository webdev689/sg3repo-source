import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawPilotGlyph, isPilotId, pilotName } from './pilotGlyph.ts';

test('only public Watch IDs qualify, never account IDs or text labels', () => {
  assert.ok(isPilotId('p0') && isPilotId('p1499'));
  for (const value of [undefined, '@p7', 'ai:p7', '[AI] Ash', 'p1500', 'p01', ''])
    assert.equal(isPilotId(value), false);
  const badge = pilotName('Vale &amp; Ash');
  assert.match(badge, /Vale &amp; Ash/);
  assert.equal(badge.match(/<svg/g)?.length, 1);
  assert.match(badge, /role="img" aria-label="AI commander"/);
  assert.doesNotMatch(badge, /title=|tabindex|button|data-player/);
});

test('the two renderers use the same stamp, leave the paint alone and stay inside the reserved square', () => {
  for (const size of [11, 12, 14, 16, 19]) {
    const colors = new Set<string>();
    const pen = {
      fillStyle: '#abc',
      fillRect(left: number, top: number, width: number, height: number) {
        colors.add(this.fillStyle);
        assert.ok(left >= 29 && top >= 11 && width > 0 && height > 0);
        assert.ok(left + width <= 29 + size && top + height <= 11 + size);
      },
    };
    drawPilotGlyph(pen, 29, 11, size);
    assert.equal(pen.fillStyle, '#abc');
    assert.ok(colors.size >= 5);
    const page = pilotName('Vale');
    for (const color of colors) assert.ok(page.includes(color));
  }
});
