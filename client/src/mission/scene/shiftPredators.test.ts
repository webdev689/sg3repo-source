import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Point } from '../render/g.ts';
import { drawPursuit } from './shiftPredators.ts';

type Signal = Parameters<typeof drawPursuit>[1];
const boss: Signal = {
  id: 5,
  hp: 120,
  appearance: 1,
  kind: 'bulwark',
  x: 0,
  z: -6,
  t: 12,
  lift: 10,
  mask: 0,
  pursuit: 'hunt',
  wind: true,
  volley: {
    phase: 0,
    tracks: [
      [
        { x: 0, z: 2 },
        { x: 0, z: 2 },
      ],
    ],
    power: 23,
    radius: 1.47,
    start: 10,
    finish: 14,
  },
  status: 'walk',
  dealt: false,
  bearing: 0,
};
function frame(e: Signal, steady = false) {
  const out: unknown[][] = [];
  const check = (...args: unknown[]) => {
    for (const v of args.flat()) if (typeof v === 'number') assert.ok(Number.isFinite(v));
    out.push(args);
  };
  drawPursuit({ tri: check, rod: check, glow: check, box: check } as unknown as G, e, steady, (_, z) => 10 + z * 0.01);
  return out;
}

test('only a live expedition body emits a pursuit signal, and the three ambush states read differently', () => {
  const dormant: Signal = { ...boss, kind: 'husk', pursuit: 'sleep', wind: false };
  const rising: Signal = { ...dormant, pursuit: 'rise' };
  const ordered: Signal = { ...dormant, pursuit: 'order' };
  const fall: Signal = { ...dormant, kind: 'skitter', pursuit: 'drop', lift: 12, vent: 5.15 };
  assert.equal(frame({ ...dormant, hp: 0 }).length, 0);
  assert.equal(frame({ ...dormant, t: -0.05 }).length, 0);
  assert.equal(frame({ ...dormant, pursuit: 'hunt' }).length, 0);
  const cells = [dormant, rising, ordered, fall].map((e) => frame(e));
  assert.ok(cells.every((c) => c.length > 0));
  assert.equal(new Set(cells.map((c) => JSON.stringify(c))).size, 4);
  assert.deepEqual(frame(ordered, true), frame({ ...ordered, t: 8 }, true));
  assert.notDeepEqual(frame(ordered), frame({ ...ordered, t: 8 }));
});

test('the old rupture flares only along a locked return arm, and extinguishes at contact', () => {
  const graft = { x: 0, z: 8 };
  const e: Signal = {
    ...boss,
    form: 'amalgamation',
    graft,
    volley: { ...boss.volley!, phase: 5, tracks: [[{ x: 0, z: 0 }, graft]] },
  };
  const clipped: Signal = {
    ...e,
    volley: {
      ...e.volley!,
      tracks: [
        [
          { x: 0, z: 0 },
          { x: 0, z: 4 },
        ],
      ],
    },
  };
  const struck: Signal = { ...e, dealt: true, status: 'attack', wind: false };
  assert.ok(frame(e).length > frame(clipped).length);
  assert.deepEqual(frame(struck), frame(clipped));
  assert.deepEqual(frame(e, true), frame({ ...e, t: 22 }, true));
  assert.deepEqual(frame({ ...e, hp: 0 }), []);
  const shapes = [boss, { ...boss, form: 'ravager' as const }, { ...boss, form: 'tyrant' as const }, e].map((row) =>
    frame(row),
  );
  assert.ok(shapes.every((s) => s.length > 0));
  assert.equal(new Set(shapes.map((s) => JSON.stringify(s))).size, 4);
});

test('marks grow at the root radius over a grade, clear on death and hold still in reduced motion', () => {
  const r = { x: 6, z: 4, radius: 1.79 };
  const e: Signal = { ...boss, form: 'amalgamation', wind: false, graft: r, roots: [r] };
  const growth = frame(e, true);
  const rods = growth.filter((c) => c.includes('#e19576'));
  assert.equal(rods.length, 10);
  for (const rod of rods) {
    const [x, y, z] = rod[0] as number[];
    assert.ok(Math.abs(Math.hypot(x! - r.x, z! - r.z) - r.radius) < 1e-6);
    assert.ok(Math.abs(y! - (10 + z! * 0.01 + 0.044)) < 1e-6);
  }
  assert.deepEqual(growth, frame({ ...e, t: 30 }, true));
  assert.deepEqual([], frame({ ...e, hp: 0 }));
  assert.equal(frame({ ...e, roots: [] }).filter((c) => c.includes('#e19576')).length, 0);
});

test('the hatch stays put under a moving station scout and only elites carry gold spines', () => {
  const e: Signal = {
    ...boss,
    kind: 'husk',
    wind: false,
    t: 0.1,
    pursuit: 'hunt',
    appearance: 0.25,
    hatch: { x: 7, z: 3 },
  };
  const hatch = frame(e);
  assert.ok(hatch.length > 0);
  assert.deepEqual(hatch, frame({ ...e, x: 7, z: 4 }));
  assert.notDeepEqual(hatch, frame({ ...e, t: 0.63 }));
  assert.deepEqual(frame(e, true), frame({ ...e, t: 0.63 }, true));
  const awake: Signal = { ...e, appearance: 1 };
  assert.deepEqual(hatch, frame({ ...awake, rank: 'minor' }));
  assert.ok(frame({ ...awake, rank: 'elite' }).length > hatch.length);
});

test('retreat, an anchored standard and an interrupted tether use distinct room state', () => {
  const retreat: Signal = { ...boss, kind: 'husk', pursuit: 'retreat', wind: false };
  const claim: Signal = { ...boss, form: 'tyrant', wind: false, territory: { x: 1, z: 2, radius: 9.5 } };
  const feeding: Signal = {
    ...boss,
    form: 'amalgamation',
    wind: false,
    tether: { fromX: 0, fromZ: 2, x: 4, z: 2, feeding: true, clock: 1.1 },
  };
  assert.ok(frame(retreat).length > 0);
  assert.deepEqual(frame(claim), frame({ ...claim, x: 8, z: 1 }));
  const tips = frame(claim).filter((args) => args[2] === 0.029 && args[3] === '#8d638d');
  assert.equal(tips.length, 36);
  const [x, , z] = tips[0]![0] as Point;
  assert.ok(Math.abs(Math.hypot(x - 1, z - 2) - 9.5) < 1e-6);
  assert.ok(frame(feeding).length > 0);
  assert.deepEqual(
    frame(feeding, true),
    frame({ ...feeding, t: 39, tether: { ...feeding.tether!, clock: 0.14 } }, true),
  );
  assert.notDeepEqual(frame(feeding), frame({ ...feeding, tether: { ...feeding.tether!, clock: 0.14 } }));
  for (const e of [retreat, claim, feeding]) assert.deepEqual(frame({ ...e, hp: 0 }), []);
});
