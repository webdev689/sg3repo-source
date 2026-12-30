import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldAsset } from '../../rules/operation.ts';
import { heading } from '../ordnance/kit.ts';
import type { FieldG, Point } from '../render/g.ts';
import { shellAt } from '../vehicles/rounds.ts';
import { combinedArms } from './conquestArms.ts';
import { approach, fleet, touchdown } from './conquestFleet.ts';
import { mastArray } from './conquestPosts.ts';
import { sectionAt } from './conquestReserve.ts';

globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  });
} as unknown as typeof OffscreenCanvas;

const floor = () => 0;
function scene() {
  const calls: unknown[][] = [];
  const pen = (...args: unknown[]) => void calls.push(args);
  const g: Partial<FieldG> = {
    cam: { x: 0, y: 1.7, z: 10, yaw: 0, pitch: 0 },
    model: pen,
    tri: pen,
    quad: pen,
    glow: pen,
    rod: pen,
    sprite: pen,
    box: pen,
    light: pen,
    cache: (_key, draw) => draw(),
  };
  return { g: g as FieldG, calls };
}
function battle(t: number, steady = false, visible = true, event = 2) {
  const { g, calls } = scene();
  const state = {
    t,
    posts: [{ x: 0, z: -40 }],
    ours: 'Crimson',
    theirs: 'Dorset',
    won: null,
    theater: { phase: 2, started: 0, event, serial: 4, x: 0, z: -40 },
  };
  fleet(g, state as unknown as Parameters<typeof fleet>[1], steady, () => visible, floor);
  return calls;
}

test('Fleetfall hits on the server clock, with the nose at the announced impact, at every heading', () => {
  const target: Point = [-17.4, 1.2, 18.8];
  for (let i = 0; i < 12; i++) {
    const { at, nose, k } = approach(target, touchdown, i);
    const forward = heading(nose)[2];
    for (let j = 0; j < 3; j++) assert.ok(Math.abs(at[j]! + 16 * k * forward[j]! - target[j]!) < 1e-6);
    assert.ok(approach(target, 9, i).at[1] > at[1] + 25);
  }
});

test('the staged descent, impact ring and smoke follow time, visibility and reduced motion', () => {
  assert.deepEqual(battle(8), battle(8));
  assert.deepEqual(battle(8, false, false, 5), []);
  const impact = battle(10.31);
  assert.ok(impact.length > battle(10.31, true).length);
  assert.ok(battle(15).length > battle(15, false, true, 0).length);
  for (const age of [0, 7.9, 9.95, 10, 10.28, 11.11, 19]) {
    const frame = battle(age);
    assert.ok(frame.length < 830);
    assert.ok(frame.flat(2).every((v) => typeof v !== 'number' || Number.isFinite(v)));
  }
});

test('reserve interpolation advances once and never extrapolates past a section', () => {
  const group = {
    x: 22,
    z: 3,
    fromX: 20,
    fromZ: 1,
    moved: 3.5,
    side: 'ours',
    goal: 3,
    count: 4,
    fired: -1,
    tx: 0,
    tz: 0,
  } as const;
  assert.deepEqual(sectionAt(group, 3.75), { x: 21, z: 2, advancing: true });
  assert.deepEqual(sectionAt(group, 5), { x: 22, z: 3, advancing: false });
});

test('working arrays distinguish post roles while a ruined one loses its equipment', () => {
  const draw = (role: number, broken = false) => {
    const { g, calls } = scene();
    mastArray(g, [2, 3, 4], role, !broken, broken, '#ff8888');
    return calls;
  };
  const roles = [0, 1, 3, 4, 5, 6, 7];
  assert.equal(new Set(roles.map((role) => JSON.stringify(draw(role)))).size, roles.length);
  assert.deepEqual(draw(0, true), draw(7, true));
});

test('combined arms submit finite geometry for all eleven jobs and cull off-screen support', () => {
  const render = (kind: FieldAsset['kind'], action: number, visible = true) => {
    const { g, calls } = scene();
    const one: FieldAsset = {
      kind,
      side: 'theirs',
      x: 2,
      y: kind === 'gunship' ? 35 : 0,
      z: -18,
      yaw: 0.5,
      tx: 4,
      ty: 0.6,
      tz: -26,
      hp: 0.8,
      eta: 0.17,
      action,
      id: 4,
    };
    const bed = { ...one, pitch: 0, roll: 0 };
    combinedArms(g, [one], undefined, [bed], 14.5, false, () => visible, floor);
    return calls;
  };
  const jobs: FieldAsset['kind'][] = [
    'convoy',
    'transport',
    'flak',
    'turret',
    'howitzer',
    'antiTank',
    'repair',
    'gunship',
    'barrier',
    'smoke',
    'closure',
  ];
  for (const job of jobs) {
    const calls = render(job, job === 'repair' ? 4 : 1);
    assert.ok(calls.length > 0, job);
    assert.ok(
      calls.flat(2).every((v) => typeof v !== 'number' || Number.isFinite(v)),
      job,
    );
  }
  for (const job of ['repair', 'barrier', 'convoy', 'smoke', 'closure', 'gunship'] as const)
    assert.equal(render(job, 1, false).length, 0, job);
  assert.ok(render('gunship', 1).length > render('gunship', 0).length);
  assert.ok(render('howitzer', 2).length > render('howitzer', 0).length);
});

test('the load of a convoy and of a transport leans with the vehicle that carries it', () => {
  for (const kind of ['convoy', 'transport'] as const) {
    const at = { x: 2, y: 5, z: -18, yaw: 0, id: 4 };
    const load = { ...at, kind, side: 'ours', tx: 0, ty: 0, tz: 0, hp: 1, action: 0, eta: 0 } as FieldAsset;
    const highest = (pitch: number, roll: number) => {
      const { g, calls } = scene();
      combinedArms(g, [load], undefined, [{ ...at, pitch, roll }], 1, true, () => true, floor);
      const boxes = calls.filter((call) => call.length === 10) as number[][];
      assert.ok(boxes.length > 3);
      for (const box of boxes) assert.deepEqual(box.slice(8), [pitch, roll]);
      return boxes.map(([x, y, z]) => [x!, y!, z!] as const);
    };
    const [level, nose] = [highest(0, 0), highest(0.3, 0)];
    // Everything a load is made of stands behind its axles, so a hull that points up lets it down.
    for (const [i, [x, y, z]] of level.entries()) {
      const behind = z - at.z,
        high = y - at.y;
      assert.ok(Math.abs(nose[i]![0] - x) < 1e-9);
      assert.ok(Math.abs(nose[i]![1] - at.y - (high * Math.cos(0.3) - behind * Math.sin(0.3))) < 1e-9);
      assert.ok(Math.abs(nose[i]![2] - at.z - (high * Math.sin(0.3) + behind * Math.cos(0.3))) < 1e-9);
    }
  }
});

test('lofted shells use the room arc, and straight tank fire keeps its original path', () => {
  const shot = { from: [30, 3, 5], to: [-30, 1, 5], born: 0, lands: 2 } as const;
  assert.deepEqual(shellAt(shot, 0.5), [0, 2, 5]);
  const loft = { ...shot, rise: 38 };
  assert.deepEqual(shellAt(loft, 0.5), [0, 40, 5]);
  assert.deepEqual(shellAt(loft, 1), shot.to);
});
