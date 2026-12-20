import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reticle, type HudState, type Layout } from './hud.ts';
import { C, painter } from './painter.ts';

test('shoulder sights centre every gun on the live viewport without doubling iron sights', () => {
  for (const type of ['rifle', 'lmg', 'sniper', 'shotgun', 'gatling']) {
    const marks: [number, number, number, number, string][] = [];
    const brush = painter({ rect: (...args) => marks.push(args), icon: () => undefined }, { glyphs: {} });
    const layout = { cx: 512, cy: 240 } as Layout;
    const state = {
      slots: [{ type }],
      slot: 0,
      aim: true,
      outsideView: true,
      speed: 0,
      spin: 0,
      bloom: 0,
      reload: null,
      swap: null,
    } as HudState;
    reticle(brush, layout, state);
    assert.deepEqual(marks.at(-1), [512, 240, 1, 1, C.hot]);
    assert.equal(marks.filter((m) => m[4] === C.ice).length, 3);
    marks.length = 0;
    reticle(brush, layout, { ...state, dead: true });
    assert.equal(marks.length, 0);
    if (type === 'shotgun' || type === 'gatling') continue;
    reticle(brush, layout, { ...state, outsideView: false });
    assert.equal(marks.length, 0);
  }
});
