import assert from 'node:assert/strict';
import { test } from 'node:test';
import { viewKey, type ArmoryState } from '../../platform/armory.ts';
import { pagesFor, prepareView, type Firearm, type GunAtlas, type Tile } from './firearmAtlas.ts';
import { clock, firearmPort, firing, frame, handgunPort, handguns } from './firearmMotion.ts';
import { beltKey } from './firearms.ts';
import { ironView } from './kick.ts';

function emptyView(): Firearm {
  const ms = [20, 20, 20, 20, 25, 25, 30, 30, 35, 40, 50, 65];
  const total = ms.reduce((a, b) => a + b);
  const cells: Tile[] = [[0, 0, 0]];
  const c = { ms, total, cells };
  return { icon: '', zoom: 1, start: 0, held: cells[0]!, rest: c, aim: c, reload: c, fire: { ms, total, frames: [] } };
}
const arm: ArmoryState = {
  foundry: 'Dorset',
  variant: 8,
  sight: 0,
  weapon: 'Marshal',
  mag: 8,
  interval: 0.5,
  reload: 2,
  commit: 1.5,
  rounds: 2,
  loadedRounds: 5,
  reserve: 3,
  heat: 0,
  pressure: 0.4,
  damage: 50,
  rpm: 120,
  range: 20,
  capacity: 64,
  shot: 0.04,
};
const state = { gun: 'Dorset', action: 'fire', aim: 0, armory: arm };

test('the chosen optic resolves to its authored view, including the first two unnumbered variants', () => {
  assert.equal(viewKey('Claret', 0), 'Claret0');
  assert.equal(viewKey('Rouge', 0), 'Rouge0');
  assert.equal(viewKey('Rouge', 2), 'Rouge');
  assert.equal(viewKey('Oracle', 3), 'Oracle3');
  assert.equal(viewKey('Equinox', 0), 'Equinox');
});

test('the first exposed flash survives a burst, and the clip finishes by the next shot', () => {
  const clip = { ms: [24, 28, 24, 24, 100], total: 200 };
  assert.equal(clock(24, clip, -1, 90).active, false);
  assert.equal(frame(clip, clock(24, clip, 18, 90).phase), 1);
  assert.equal(frame(clip, clock(24, clip, 89, 90).phase), 4);
  assert.equal(clock(24, clip, 90, 90).active, false);
  assert.equal(clock(24, clip, 25, 500).phase, 49);
});

test('the first sprite kick tracks both endpoints and the front sight over all twelve exposures', () => {
  const view = emptyView();
  // Native per-frame travel sampled from the original HandgunSprites track.
  const middle = [3, 14, 20, 19, 16, 11, 6, 3, -1, -1, 0, 0];
  const lift: Record<string, number[]> = {
    Carmine: [4, 16, 23, 22, 18, 13, 7, 3, -1, -1, 0, 0],
    Undertow: middle,
    Equinox: middle,
    Marshal: [4, 18, 27, 26, 21, 15, 9, 4, -1, -2, 0, 0],
  };
  const back = [0, 2, 3, 3, 2, 2, 1, 0, 0, 0, 0, 0];
  const rise = [1, 3, 4, 4, 3, 2, 1, 1, 0, 0, 0, 0];
  const travel = [0, 1, 2, 2, 2, 1, 1, 0, 0, 0, 0, 0];
  const sight = [1, 5, 7, 7, 6, 4, 2, 1, 0, 0, 0, 0];
  for (const [weapon, heights] of Object.entries(lift)) {
    const { tip, bore } = handguns[weapon]!;
    let elapsed = 0;
    for (const [index, duration] of view.fire.ms.entries()) {
      const armory = { ...arm, weapon, shot: elapsed / 1000 };
      const ready = firing({ ...state, armory }, view);
      const { x, y, a, b } = ready.arc ?? { x: 0, y: 0, a: 1, b: 0 };
      assert.ok(x === back[index]);
      assert.ok(y === -rise[index]!);
      const port = handgunPort(ready)!;
      assert.deepEqual(port, [tip[0] + travel[index]!, tip[1] - heights[index]!]);
      const u = tip[0] - 141,
        v = tip[1] - 73;
      assert.ok(Math.abs(141 + x + u * a - v * b - port[0]) < 1e-6);
      assert.ok(Math.abs(73 + y + u * b + v * a - port[1]) < 1e-6);
      const ads = firing({ ...state, armory, aim: 1 }, view);
      const baked = travel[index]! * (weapon === 'Marshal' ? 2 : 1);
      assert.equal(ads.aimOffset, baked - sight[index]!);
      assert.deepEqual(handgunPort(ads), [96, bore - sight[index]!]);
      elapsed += duration;
    }
  }
  assert.equal(firing({ ...state, steady: true }, view).arc, undefined);
  assert.equal(firing({ ...state, steady: true, aim: 1 }, view).aimOffset, 0);
  assert.equal(firing({ ...state, armory: { ...arm, shot: 0.35 } }, view).arc, undefined);
});

test('all four handguns align the resting iron sights with the central ray', () => {
  for (const [weapon, shape] of Object.entries(handguns)) {
    const armory = { ...arm, weapon, shot: -1 };
    for (const h of [432, 433, 540, 768]) {
      const fitted = ironView(true, h, 'Dorset', armory);
      assert.equal(fitted.y + shape.mark * 4 * fitted.scale, Math.round(h / 2));
      assert.ok(fitted.y + 432 * fitted.scale >= h);
    }
  }
});

test('the actual loadout supplies the partial refill and duration. Holstering it restores the untouched Gatling', () => {
  const view = emptyView();
  const reloading = firing({ ...state, action: 'reload', age: 1.6, aim: 1 }, view);
  assert.equal(reloading.reload, 0.8);
  assert.equal(reloading.fill, 0.25);
  assert.equal(reloading.refill, 0.625);
  assert.equal(reloading.moving, false);
  assert.equal(reloading.aim, false);
  const heavy = firing({ ...state, gun: 'Gatling', ammo: 63 }, view);
  assert.equal(heavy.weapon, 'Gatling');
  assert.equal(heavy.rounds, 63);
  assert.equal(heavy.capacity, 72);
  assert.equal(heavy.arc, undefined);
  assert.equal(firing({ gun: 'Jovian', action: 'idle', aim: 0 }, view).weapon, 'Horizon');
});

test('the decoder includes alternate cylinders, tone layers, casings, reflections and belt patches only once', () => {
  const view = emptyView();
  const at: GunAtlas['at'] = Array.from({ length: 12 }, (_, i) => [i, 0, 0, 1, 1]);
  view.held = [0, 0, 0, [0, 0, [1, null, 2]]];
  view.fire.frames = [[0, 0, [3, 0, 0], [4, 0, 0], [5, 0, 0]]];
  view.fire.reflection = [6, 0, 0];
  view.reload = {
    ...view.reload,
    quickdraw: [[7, 0, 0]],
    glass: [btoa(String.fromCharCode(48, 1, 134))],
    colors: [1, 2],
  };
  view.hands = [{ held: [8, 0, 0], rest: [9, 0, 0], fire: [], reload: [], aim: [], quickdraw: [[10, 0, 0]] }];
  prepareView(view);
  assert.deepEqual(pagesFor({ at, views: {}, atlases: [] }, view), new Set(at.slice(0, -1).map(([id]) => id)));
  assert.deepEqual(view.reload.decoded?.[0], new Uint32Array([304, 6, 2]));
  assert.deepEqual([24, 23, 22, 21, 20, 5, 4, 3, 2, 1, 0].map(beltKey), [6, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
});

test('world tracers follow a baked Dorset muzzle and the separate frame offsets used on other guns', () => {
  const view = emptyView();
  const longwatch = firing({ ...state, armory: { ...arm, weapon: 'Longwatch', shot: 0.04 } }, view);
  assert.deepEqual(firearmPort(longwatch, view), [110, 59]);
  view.fire.frames = [[3, -4, null, null]];
  const horizon = firing({ ...state, gun: 'Jovian', age: 0 }, view);
  assert.deepEqual(firearmPort(horizon, view), [113, 64]);
});
