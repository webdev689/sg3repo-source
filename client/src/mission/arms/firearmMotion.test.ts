import assert from 'node:assert/strict';
import { test } from 'node:test';
import { artSight, type ArmoryState } from '../../platform/armory.ts';
import type { Firearm, Tile } from './firearmAtlas.ts';
import { clock, firearmPort, firing, frame, gait, receiverPose } from './firearmMotion.ts';
import { sightMotion } from './sightMotion.ts';
import { actorKey } from '../crew/actorPose.ts';
import { ironView } from './kick.ts';
import { pose } from './pose.ts';
import { grip } from './traversal.ts';

const tile: Tile = [0, 0, 0];
const layer = { held: tile, aim: tile, shot: [[], []], poses: [tile] } as const;
/** A gun whose ten exposures each throw the muzzle a pixel further, twice as far down the sights. */
function gunView(turns = false): Firearm {
  const ms = [20, 20, 20, 20, 30, 30, 40, 40, 40, 60];
  const cells = Array<number>(24).fill(0);
  const load = { ms: cells.map(() => 1500 / 24), total: 1500, cells };
  return {
    ...layer,
    icon: '',
    icon64: '',
    zoom: 1,
    ms,
    total: 320,
    port: [
      [110, 68],
      [96, 60],
    ],
    // The second frame throws the muzzle three times as far.
    kick: [
      [ms.map((_, i) => [i, 0 - i] as const), ms.map((_, i) => [0, 0 - 2 * i] as const)],
      [ms.map((_, i) => [3 * i, 0 - 3 * i] as const), ms.map((_, i) => [0, 0 - 6 * i] as const)],
    ],
    turns,
    bursts: [[[]], [[]]],
    reload: [load, { ...load, total: 2000, ms: cells.map(() => 2000 / 24) }],
    hands: [layer],
  };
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

test('the first exposed flash survives a burst, and the clip finishes by the next shot', () => {
  const clip = { ms: [28, 24, 24, 100], total: 176 };
  assert.equal(clock(clip, -1, 90).active, false);
  assert.equal(frame(clip, clock(clip, 18, 90).phase), 0);
  assert.equal(frame(clip, clock(clip, 89, 90).phase), 3);
  assert.equal(clock(clip, 90, 90).active, false);
  assert.equal(clock(clip, 25, 500).phase, 25);
});

test('all four handguns align the resting projected sights with the central ray', () => {
  for (const h of [432, 433, 540, 768]) {
    const fitted = ironView(true, h, 'Dorset', { ...arm, shot: -1 });
    assert.equal(fitted.y + 62 * 4 * fitted.scale, Math.round(h / 2));
    assert.ok(fitted.y + 432 * fitted.scale >= h);
  }
});

test('the actual loadout supplies the duration and its frame’s reload. Holstering it restores the untouched Gatling', () => {
  const view = gunView();
  const at = (variant: number) => ({ ...state, action: 'reload', age: 1.6, aim: 1, armory: { ...arm, variant } });
  const reloading = firing(at(8), view);
  assert.equal(reloading.reloadCel, 19);
  assert.equal(reloading.frame, 0);
  assert.equal(firing(at(9), view).frame, 1);
  assert.equal(reloading.rounds, 2);
  assert.equal(reloading.moving, false);
  assert.equal(reloading.aim, false);
  assert.equal(firing({ ...state, gun: 'Gatling', ammo: 63 }, view).rounds, 63);
});

test('reload poses hold for four ticks as the fitted duration advances', () => {
  const view = gunView();
  for (const reload of [1.5, 1.52, 1.8, 2.4]) {
    const count = Math.round(reload * 15);
    const cells = Array<number>(count).fill(0);
    // As the workbench cuts them, each a hair early and the last taking what is left.
    const cut = (i: number) => (i === count ? 1000 * reload : (i * 1000) / 15 - (i ? 0.01 : 0));
    const load = { ms: cells.map((_, i) => cut(i + 1) - cut(i)), total: 1000 * reload, cells };
    view.reload = [load, load];
    const armory = { ...arm, reload };
    const at = (age: number, steady = false) => ({ ...state, action: 'reload', armory, age, steady });
    const shown = new Set<number>();
    for (let i = 0; i / 60 < reload; i++) {
      const age = i / 60;
      const { reloadCel } = firing(at(age), view);
      assert.equal(reloadCel, firing(at(age, true), view).reloadCel);
      assert.equal(reloadCel, firing(at((i - (i % 4)) / 60), view).reloadCel);
      assert.equal(pose(at(age))![0], 'Reload');
      shown.add(reloadCel);
    }
    assert.equal(shown.size, count);
    assert.equal(shown.values().next().value, 0);
    assert.equal(firing(at(reload - 1 / 120), view).reloadCel, count - 1);
    assert.equal(firing(at(reload), view).reloadCel, -1);
    assert.notEqual(pose(at(reload))![0], 'Reload');
  }
});

test('an ordnance weapon reloads by its own clock, whatever the stowed primary does', () => {
  for (const gun of ['Gatling', 'Flamethrower', 'Lobber']) {
    const at = (age: number) => pose({ ...state, action: 'reload', gun, age });
    for (const age of [0, 3 / 60, 7 / 60, 2.71]) assert.deepEqual(at(age), ['Reload', age]);
    assert.deepEqual(at(2.72), ['Idle', 0]);
  }
});

test('the tracer leaves the muzzle where the kick has thrown it, and a steady view keeps it still', () => {
  const at = (shot: number, aim = 0, steady = false) => ({ ...state, aim, steady, armory: { ...arm, shot } });
  for (const turns of [false, true]) {
    const view = gunView(turns);
    const port = (s: Parameters<typeof firing>[0]) => firearmPort(firing(s, view), view);
    assert.deepEqual(port(at(0.04)), [112, 66]);
    assert.deepEqual(port(at(0.04, 1)), [96, 56]);
    assert.deepEqual(port(at(0.04, 0, true)), [110, 68]);
    assert.deepEqual(port(at(0.04, 1, true)), [96, 60]);
    // The second frame has a kick of its own.
    const second = { ...at(0.04), armory: { ...arm, shot: 0.04, variant: 9 } };
    assert.deepEqual(
      [port(second), port({ ...second, aim: 1 })],
      [
        [116, 62],
        [96, 48],
      ],
    );
    // A handgun's exposures hold their own turn. A long gun is moved whole.
    assert.deepEqual(firing(at(0.04), view).shift, turns ? [0, 0] : [2, -2]);
  }
});

test('the stock seats on the room clock and only the room adjusts kick for a fitted grip', () => {
  const view = gunView();
  const rifle = { ...arm, variant: 0, weapon: 'Sentry', interval: 0.09 };
  const at = (shot: number, power = 1, aim = 0) => ({ ...state, power, aim, armory: { ...rifle, shot } });
  const peak = at(0.018);
  const scale = (s: typeof peak) => firing(s, view).setback!;
  assert.ok(scale(at(0)) > 1);
  assert.ok(scale(peak) > scale(at(0)));
  assert.ok(scale(peak) > scale(at(0.018, 1, 1)));
  assert.ok(scale(peak) < scale({ ...peak, armory: { ...peak.armory, variant: 4, weapon: 'Longwatch' } }));
  assert.ok(scale(at(0.088)) < 1.001);
  assert.equal(scale(at(0.09)), undefined);
  const tuned = at(0.018, 0.6);
  assert.ok(Math.abs(scale(tuned) - 1 - 0.6 * (scale(peak) - 1)) < 1e-8);
  assert.equal(firing({ ...tuned, armory: { ...tuned.armory, tuning: { recoil: 40 } } }, view).setback, scale(tuned));
  assert.equal(firing({ ...peak, steady: true }, view).setback, undefined);
  assert.equal(firing({ ...peak, action: 'reload' }, view).setback, undefined);
  assert.equal(firing({ ...peak, action: 'equip' }, view).setback, undefined);
});

test('each moving sight stays on the central ray and its muzzle follows the very same pose', () => {
  for (const turns of [false, true]) {
    const view = gunView(turns);
    for (const shot of [0, 0.025, 0.04, 0.08, 0.15, 0.23, 0.29]) {
      const armory = turns ? { ...arm, shot } : { ...arm, shot, variant: 4, weapon: 'Longwatch' };
      for (const aim of [0, 1]) {
        const f = firing({ ...state, armory, aim, power: 1 }, view);
        const { scale, x, y } = receiverPose(f, view)!;
        if (aim) {
          const sight = sightMotion(view, f);
          assert.ok(Math.abs(sight.x * scale + x - 96) < 1e-8);
          assert.ok(Math.abs(sight.y * scale + y - (turns ? 62 : 54)) < 1e-8);
          assert.ok(108 * scale + y >= 108 - 1e-8);
        }
        const [mx, my] = view.port[aim]!;
        assert.deepEqual(firearmPort(f, view), [(mx + f.thrown[0]) * scale + x, (my + f.thrown[1]) * scale + y]);
      }
    }
  }
});

test('the shot settles on its own clock, then releases the grip to walk, sprint or a fresh idle', () => {
  const view = gunView();
  const atRest = { ...state, action: 'idle', age: 0.1, armory: { ...arm, shot: 0.6 } };
  const offset = ({ shift }: ReturnType<typeof firing>) => shift;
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
  const view = gunView();
  // A shot is drawn from the resting cel; aiming stays still while walking, as the old aim cels did.
  assert.deepEqual(firing({ ...walking, stepPhase: 0.2, action: 'fire', age: 0 }, view).shift, [0, 0]);
  assert.deepEqual(firing({ ...walking, stepPhase: 0.05, sprint: true }, view).shift, [0, 18]);
  const aimed = { ...rest, gun: 'Dorset' as const, aim: 1, armory: arm };
  assert.deepEqual(firing({ ...aimed, walk: 1, stepPhase: 0.2 }, view).shift, firing(aimed, view).shift);
});

test('modular glass and Marshal quickdraw follow the model even when tuned magazine sizes overlap', () => {
  const view = gunView();
  for (const variant of [8, 9]) {
    for (const sight of [1, 2]) {
      const armory = { ...arm, variant, sight, mag: variant === 8 ? 9 : 14, tuning: { mag: 50 } };
      const model = firing({ ...state, aim: 1, armory }, view);
      assert.equal(model.frame, variant % 2);
      assert.equal(artSight(armory), sight);
      assert.equal(actorKey('Dorset', armory), 'Marshal/' + (variant % 2));
    }
  }
  for (const sight of [0, 1, 2, 3]) {
    const armory = { ...arm, foundry: 'Crimson' as const, variant: 5, weapon: 'Rouge', sight, tuning: {} };
    assert.equal(artSight(armory), [0, 3, 1, 2][sight]);
    assert.equal(actorKey('Crimson', armory), 'Rouge/' + [0, 0, 1, 2][sight]);
  }
  // Longwatch's scope is in its first drawing, so fitting one shows that.
  const scoped = { ...arm, variant: 4, weapon: 'Longwatch', sight: 3, tuning: {} };
  assert.equal(actorKey('Dorset', scoped), 'Longwatch/0');
  assert.equal(artSight(scoped), 0);
});

test('crossing into the sights under recoil keeps the current exposure, rounds and muzzle in sync', () => {
  const view = gunView();
  for (const steady of [false, true]) {
    for (const shot of [0.033, 0.067, 0.15]) {
      const armory = { ...arm, weapon: 'Longwatch', variant: 4, shot };
      const at = (aim: number) => firing({ ...state, steady, aim, armory }, view);
      const hip = at(0.49);
      const sight = at(0.51);
      assert.equal(hip.aim, false);
      assert.equal(sight.aim, true);
      assert.equal(sight.tick, hip.tick);
      assert.equal(sight.rounds, hip.rounds);
      assert.equal(sight.moving, true);
      assert.ok(sight.tick > 0);
      assert.equal(firearmPort(sight, view)[0], 96);
      assert.deepEqual(at(0.49), hip);
    }
  }
});
