import assert from 'node:assert/strict';
import { test } from 'node:test';
import { viewKey, type ArmoryState } from '../../platform/armory.ts';
import { pagesFor, prepareView, type Firearm, type GunAtlas, type Tile } from './firearmAtlas.ts';
import { clock, firearmPort, firing, frame, gait, handgunPort } from './firearmMotion.ts';
import { breech, gripPin, handguns } from './handgunKick.ts';
import { beltKey, scopeGlass, scopeZoom } from './firearms.ts';
import { actorKey } from '../crew/actorPose.ts';
import { ironView } from './kick.ts';
import { pose } from './pose.ts';
import { grip } from './traversal.ts';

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

test('the fitted gun determines the boost drop, even when two weapons belong to the same foundry', () => {
  const motion = {
    kind: 'boost' as const,
    tick: 24,
    height: 1,
    low: false,
    crouch: 0,
    ledge: 0,
    impact: 0,
    armed: true,
    charge: 0,
  };
  // Frame eight from Traversal v5's Assets/FirstSheets/index.json.
  for (const [gun, weapon, drop] of [
    ['Crimson', 'Claret', 19],
    ['Crimson', 'Sanguine', 20],
    ['Crimson', 'Rouge', 19],
    ['Crimson', 'Insurgent', 18],
    ['Jovian', 'Horizon', 17],
    ['Jovian', 'Firmament', 18],
    ['Jovian', 'Oracle', 19],
    ['Jovian', 'Warden', 16],
  ] as const) {
    const armory = { ...arm, foundry: gun, weapon };
    assert.deepEqual(grip({ ...state, armory, gun, motion }), [-5, drop]);
    assert.deepEqual(grip({ ...state, armory, gun: 'Gatling', motion }), [-5, 20]);
    assert.deepEqual(grip({ ...state, armory, gun: null, motion }), [-5, 19]);
  }
  assert.deepEqual(grip({ ...state, gun: 'Jovian', motion }), [-5, 17]);
});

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

test('Sidearms keep the original ADS and the Marshal has a shorter ready stroke on both cadences', () => {
  const view = emptyView();
  // Delta in pixels on the 192 x 108 camera. Samples from the original
  // Sidearms/Source/pose.cjs and the iron cap from model.cjs. Only Marshal ready runs at 75% impulse.
  const peaks = [
    ['Carmine', 0.684, -17.532, -4.095, -10.534],
    ['Undertow', 0.507, -15.483, -4.093, -10.454],
    ['Equinox', 0.243, -15.578, -4.091, -10.387],
    ['Marshal', 0.151, -15.545, -5.304, -10.446],
  ] as const;
  const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 0.001);
  for (const [weapon, dx, dy, frontX, frontY] of peaks) {
    const { tip, mark, bore } = handguns[weapon]!;
    for (const interval of [0.4, 0.6]) {
      let elapsed = 0;
      for (const [index, duration] of view.fire.ms.entries()) {
        const armory = { ...arm, weapon, interval, shot: elapsed / 1000 };
        const ready = firing({ ...state, armory }, view);
        const ads = firing({ ...state, armory, aim: 1 }, view);
        const [x, y] = handgunPort(ready)!;
        const [ax, ay] = handgunPort(ads)!;
        if (index === 11) {
          assert.equal(ready.arc, undefined);
          assert.equal(ads.arc, undefined);
          assert.deepEqual([x, y], tip);
          assert.deepEqual([ax, ay], [96, bore]);
        } else {
          const r = ready.arc!,
            sight = ads.arc!;
          // Check the renderer and game trace against the same pin at
          // each exposure, including the negative settling stroke.
          const span = tip[0] + 0.5 - breech;
          const u = breech - 0.5 - gripPin.x + span * r.barrel!.along;
          const v = tip[1] - gripPin.y + span * r.barrel!.across;
          close(r.x + r.a * u - r.b * v, x);
          close(r.y + r.b * u + r.a * v, y);
          close(sight.x - sight.b * (bore - mark), ax);
          close(sight.y + sight.a * (bore - mark), ay);
          if (elapsed === 40) {
            close(x - tip[0], dx);
            close(y - tip[1], dy);
            close(r.x - gripPin.x, weapon === 'Marshal' ? 4.099 : 5.606);
            close(r.y - gripPin.y, weapon === 'Marshal' ? -0.243 : -0.333);
            close(sight.x - 96, frontX);
            close(sight.y - mark, frontY);
            assert.equal(ads.baked, weapon === 'Marshal' ? 4 : 2);
          } else if (index === 9) {
            assert.ok(y > tip[1] && sight.y > mark);
          }
        }
        elapsed += duration;
      }
    }
  }
  assert.equal(firing({ ...state, steady: true }, view).arc, undefined);
  assert.equal(firing({ ...state, steady: true, aim: 1 }, view).arc, undefined);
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

test('reload poses hold for four ticks while the feed clock and fitted duration advance independently', () => {
  const view = emptyView();
  const ms = Array<number>(38).fill(40);
  view.reload = { ...view.reload, ms, total: 1520 };
  for (const reload of [1.5, 1.52, 1.8, 2.4]) {
    const armory = { ...arm, reload };
    const at = (age: number, steady = false) => ({ ...state, action: 'reload', armory, age, steady });
    const shown = new Set<number>();
    for (let i = 0; i / 60 < reload; i++) {
      const age = i / 60;
      const draw = firing(at(age), view);
      assert.equal(draw.reload, age / reload);
      assert.equal(draw.reloadCel, firing(at(age, true), view).reloadCel);
      assert.equal(draw.reloadCel, firing(at((i - (i % 4)) / 60), view).reloadCel);
      assert.equal(pose(at(age))![0], 'Reload');
      shown.add(draw.reloadCel);
    }
    assert.equal(shown.size, Math.ceil(reload * 15));
    assert.equal(shown.values().next().value, 0);
    assert.equal(firing(at(reload - 1 / 120), view).reloadCel, ms.length - 1);
    assert.equal(firing(at(reload), view).reloadCel, -1);
    assert.notEqual(pose(at(reload))![0], 'Reload');
  }
});

test('the Gatling steps its own reload and ignores the stowed primary clock', () => {
  const at = (age: number) => pose({ ...state, action: 'reload', gun: 'Gatling', age });
  assert.deepEqual(at(3 / 60), ['Reload', 0]);
  assert.deepEqual(at(4 / 60), ['Reload', 4 / 60]);
  assert.deepEqual(at(7 / 60), at(4 / 60));
  assert.deepEqual(at(2.71), ['Reload', 2.72]);
  assert.notEqual(at(2.72)![0], 'Reload');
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

test('the shot settles on its own clock, then releases the grip to walk, sprint or a fresh idle', () => {
  const view = emptyView();
  const atRest = { ...state, action: 'idle', age: 0.1, armory: { ...arm, shot: 0.6 } };
  const offset = ({ dx, dy }: ReturnType<typeof firing>) => [dx, dy];
  assert.deepEqual(offset(firing(atRest, view)), [0, 1]);
  // The room can enter idle a fraction of a tick before the R5 fire interval has elapsed.
  const slow = { ...atRest, age: 0, armory: { ...arm, interval: 0.6, shot: 0.5999999999999979 } };
  assert.deepEqual(offset(firing(slow, view)), [0, 0]);
  assert.deepEqual(offset(firing({ ...slow, armory: { ...slow.armory, shot: 0.6 } }, view)), [0, 1]);
  assert.deepEqual(offset(firing({ ...atRest, armory: { ...arm, shot: 2.6 } }, view)), [0, 0]);
  assert.deepEqual(offset(firing({ ...atRest, steady: true }, view)), [0, 0]);
  for (const sprint of [false, true]) {
    const step = { ...atRest, walk: 1, sprint, stepPhase: 0.2 };
    assert.deepEqual(offset(firing(step, view)), gait(step));
    for (const aim of [0, 1]) {
      const kit = { ...arm, foundry: 'Jovian' as const, weapon: 'Horizon' };
      const live = { ...state, gun: 'Jovian', armory: kit, aim };
      const shot = firing(live, view);
      assert.ok(shot.moving);
      for (const pressure of [0, 1]) {
        const moving = firing({ ...step, ...live, armory: { ...kit, pressure } }, view);
        assert.deepEqual(moving, shot);
      }
    }
  }
});

test('the hands keep the old guns’ idle, walk and sprint shifts, timed by the step', () => {
  const rest = { gun: 'Jovian' as const, action: 'idle', aim: 0 };
  const walking = { ...rest, walk: 1, stepPhase: 0 };
  // Each old Walk or Sprint cel was the resting cel shifted by these pixels; one cycle per step.
  const walk = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => gait({ ...walking, stepPhase: 3 + (i + 0.5) / 8 }));
  assert.deepEqual(walk, [
    [0, 0],
    [3, -2],
    [4, 1],
    [2, 2],
    [0, 0],
    [-3, -2],
    [-4, 1],
    [-2, 2],
  ]);
  const sprint = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => gait({ ...walking, sprint: true, stepPhase: -1 + (i + 0.5) / 8 }));
  assert.deepEqual(sprint, [
    [0, 18],
    [3, 15],
    [5, 18],
    [3, 21],
    [0, 18],
    [-3, 15],
    [-5, 18],
    [-3, 21],
  ]);
  // Idle starts on the resting cel each time the hands come to rest, and breathes from there.
  assert.deepEqual(gait({ ...rest, age: 0 }), [0, 0]);
  assert.deepEqual(gait({ ...rest, age: 0.4 }), [0, 1]);
  assert.deepEqual(gait({ ...rest, action: 'equip', age: 0.4 }), [0, 0]);
  assert.deepEqual(gait({ ...walking, stepPhase: 0.2, steady: true }), [0, 0]);
  const view = emptyView();
  // A shot is drawn from the resting cel; aiming stays still while walking, as the old aim cels did.
  assert.deepEqual(firing({ ...walking, stepPhase: 0.2, action: 'fire', age: 0 }, view).dx, 0);
  assert.deepEqual(firing({ ...walking, stepPhase: 0.05, sprint: true }, view).dy, 18);
  const aimed = { ...rest, gun: 'Dorset' as const, aim: 1, armory: arm };
  assert.deepEqual(handgunPort(firing({ ...aimed, walk: 1, stepPhase: 0.2 }, view)), handgunPort(firing(aimed, view)));
});

test('modular glass and Marshal quickdraw follow the model even when tuned magazine sizes overlap', () => {
  const view = emptyView();
  for (const variant of [8, 9]) {
    for (const sight of [1, 2]) {
      const armory = { ...arm, variant, sight, mag: variant === 8 ? 9 : 14, tuning: { mag: 50 } };
      const model = firing({ ...state, aim: 1, armory }, view);
      assert.equal(model.quickdraw, variant === 9);
      assert.equal(model.sight, 0);
      assert.equal(model.overlay, sight);
      assert.equal(scopeZoom('Dorset', armory), sight === 2 ? 2 : 1);
      assert.equal(actorKey('Dorset', armory), 'Marshal/' + (variant % 2));
    }
  }
  for (const sight of [0, 1, 2, 3]) {
    const armory = { ...arm, foundry: 'Crimson' as const, variant: 5, weapon: 'Rouge', sight, tuning: {} };
    const model = firing({ ...state, gun: 'Crimson', aim: 1, armory }, view);
    assert.equal(model.sight, Math.max(0, sight - 1));
    assert.equal(model.overlay, sight === 1 ? 1 : 0);
    assert.equal(actorKey('Crimson', armory), 'Rouge/' + model.sight);
    assert.equal(!!scopeGlass('Crimson', armory, 432, 1), sight === 3);
  }
});
