import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attackNames, type AttackName } from '../../../../shared/attackNames.ts';
import type { Assault, BossForm } from '../../rules/enemies.ts';
import type { Host } from '../run.ts';
import type { G, Point } from '../render/g.ts';
import { attackClock, contactTime, latticePose, flickerPose, nestPose } from '../hostiles/assaultPose.ts';
import { flickerCel } from '../hostiles/flickerClock.ts';
import { drillPose } from '../hostiles/assaultDrill.ts';
import { gestureAssault } from '../hostiles/guardianAssault.ts';
import { pose } from '../hostiles/guardianPose.ts';
import { localNode } from '../hostiles/guardianNodes.ts';
import { drawAssault } from './assaultFx.ts';
import { markAttack, flat, threatens, segment } from './assaultMark.ts';
import { restrainedBy, showCondition } from './assaultState.ts';
import { guardianClock } from './bulwark.ts';
import { entryPose } from './scare.ts';
import { soldierPose } from '../hostiles/soldier.ts';
import { swipes } from './signals.ts';

const count: Partial<Record<AttackName, number>> = {
  flurry: 3,
  latch: 3,
  rake: 2,
  sweep: 5,
  pulse: 3,
  eruption: 3,
  debris: 3,
  detonate: 3,
  barrage: 4,
  corruption: 4,
  chainRush: 2,
  wallRebound: 2,
  advance: 3,
  flank: 3,
  suppress: 7,
  brace: 5,
  salvo: 3,
  photon: 3,
  torrent: 3,
};
function cast(move: AttackName, age: number): Assault {
  const hits = count[move] ?? 1;
  const a: Assault = {
    move,
    victim: 0,
    born: 0,
    age,
    wind: 1,
    active: 1.4,
    end: 3.2,
    hits,
    beat: 0,
    held: false,
    hit: false,
    radius: 1.42,
    origin: [0, 3, -3],
    target: [0, 3, 1],
    path: [2, 3, -1],
    lanes: [],
  };
  if (
    [
      'chainRush',
      'wallRebound',
      'sweep',
      'pulse',
      'eruption',
      'salvo',
      'barrage',
      'debris',
      'detonate',
      'corruption',
      'suppress',
    ].includes(move)
  ) {
    for (let i = 0; i < hits; i++) a.lanes.push([i - (hits - 1) / 2, 3, 1]);
  }
  while (a.beat < a.hits && age >= contactTime(a, a.beat)) a.beat++;
  return a;
}
function actor(a: Assault) {
  return {
    id: 3,
    kind: 'husk',
    t: 1 + a.age,
    x: 0,
    z: -3,
    hp: 8,
    lift: 3,
    hurt: 0,
    age: a.age,
    rank: 'minor',
    status: 'attack',
    assault: a,
    appearance: 1,
  } as Host;
}
function record(steady = false) {
  const calls: unknown[][] = [];
  function call(name: string) {
    return (...values: unknown[]) => {
      calls.push([name, ...values]);
    };
  }
  const g = {
    cam: { x: 2, y: 4, z: 7, pitch: 0, yaw: 0, economy: steady },
    tri: call('tri'),
    quad: call('quad'),
    light: call('light'),
    box: call('box'),
    rod: call('rod'),
    glow: call('glow'),
  } as unknown as G;
  return { calls, g };
}
const sites: Point[] = [
  [56 / 208, 1 - 64 / 172, 13.6 / 172],
  [152 / 208, 1 - 64 / 172, 13.6 / 172],
  [104 / 208, 1 - 110 / 172, 13.6 / 172],
];
const native = sites.map(localNode);
const arms = [
  'throw',
  'stomp',
  'debris',
  'chainRush',
  'wallRebound',
  'execution',
  'tendril',
  'detonate',
  'corruption',
  'order',
  'barrage',
  'guard',
];

function sample(a: Assault) {
  const e = actor(a);
  if (
    ['bite', 'pounce', 'rake', 'latch', 'ambush', 'swipe', 'flurry', 'slam', 'grab', 'charge', 'desperation'].includes(
      a.move,
    )
  ) {
    const p = latticePose(a),
      cel = entryPose(e, 0.5);
    assert.equal(cel.age, p.age);
    assert.equal(cel.act, p.act);
    assert.ok(p.age >= 0 && p.curl < 0.6);
    return p;
  }
  if (['discharge', 'pulse', 'sweep', 'flankShot', 'eruption'].includes(a.move)) {
    const [clip, u, yaw] = flickerPose(a);
    assert.ok(Number.isFinite(yaw) && u >= 0 && u <= 1);
    return [clip, u, yaw];
  }
  if (arms.includes(a.move)) {
    const form = (['bulwark', 'ravager', 'amalgamation', 'tyrant'] as BossForm[])[
      Math.floor(arms.indexOf(a.move) / 3)
    ]!;
    const [clip, t] = guardianClock(e, a.age);
    const anatomy = pose(clip, Math.min(1, t / (clip === 'windup' ? 0.8 : 1.2)), 0, native, form);
    const locked = structuredClone(native);
    gestureAssault(a, anatomy);
    assert.deepEqual(native, locked);
    return [anatomy.head, anatomy.jaw, anatomy.arms.map((r) => [r.wrist, r.twist, r.spread])];
  }
  if (['whip', 'hatch', 'rupture'].includes(a.move)) return nestPose(a);
  const drill = drillPose(a, e.x, e.z);
  assert.deepEqual(soldierPose(e, {} as NonNullable<Host['rifle']>, a.age), drill.pose);
  const [clip, i] = drill.pose;
  assert.ok(i >= 0 && i < { Walk: 12, Sprint: 16, Idle: 24, Raise: 12, AimFire: 10, Reload: 36 }[clip]);
  return drill;
}

test('Flicker specials hold the body, track the live aim and restart recoil on off-grid contacts', () => {
  const f = {
    state: 'idle',
    tick: 0,
    yaw: 0,
    backing: false,
    burst: false,
    demo: false,
    locked: false,
    invulnerable: false,
  } as const;
  const at = (move: AttackName, t: number) => flickerCel(actor(cast(move, t)), f);
  const pulse = contactTime(cast('pulse', 0), 1);
  assert.equal(at('pulse', pulse - 1 / 60)[1], 1);
  assert.deepEqual(at('pulse', pulse).slice(0, 2), ['fire', 0]);
  assert.equal(at('pulse', pulse + 2 / 60)[1], 0);
  assert.ok(at('pulse', pulse + 2 / 60)[3] > 0);
  assert.ok(at('pulse', pulse + 3 / 60)[1] > 0);
  assert.equal(at('sweep', 1)[1], at('sweep', 1 + 1 / 60)[1]);
  assert.notEqual(at('sweep', 1)[2], at('sweep', 1 + 1 / 60)[2]);
  assert.equal(at('eruption', 0.36)[0], 'listen');
  assert.deepEqual(at('eruption', 0.37).slice(0, 2), ['charge', 0]);
});

test('every move has its own motion and visual cue, sampled without frame history', () => {
  const poses = new Set<string>();
  const effects = new Set<string>();
  for (const move of attackNames) {
    const motion = [],
      drawings = [];
    for (const time of [0, 0.16, 0.33, 0.53, 0.69, 0.81, 0.94, 1, 1.09, 1.35, 1.8, 2.09, 2.39, 2.77, 3.19]) {
      const attack = cast(move, time);
      motion.push(sample(attack));
      for (const steady of [false, true]) {
        const { g, calls } = record(steady);
        drawAssault(g, actor(attack), steady);
        if (steady) assert.ok(!calls.some(([what]) => what === 'light'));
        if (time === 0.69) assert.ok(calls.length, move);
        assert.ok(!calls.flat(2).some((n) => typeof n === 'number' && !Number.isFinite(n)), move);
        assert.ok(calls.length < 850, move);
        if (time === 0.94 || time === 1.09) drawings.push(calls);
      }
    }
    const frames = JSON.stringify(motion);
    assert.ok(!poses.has(frames), move);
    poses.add(frames);
    const ink = JSON.stringify(drawings);
    assert.ok(!effects.has(ink), move);
    effects.add(ink);
    const { g, calls } = record();
    const a = cast(move, 0.6);
    drawAssault(g, { ...actor(a), hp: 0 }, false);
    drawAssault(g, { ...actor(a), t: -1 }, false);
    drawAssault(g, actor(cast(move, 3.3)), false);
    assert.equal(calls.length, 0);
  }
});

test('the delayed backhand, leap, guardian contact and late mine share the advertised clock', () => {
  const a = cast('flurry', 0);
  for (const [i, f] of [0, 0.22, 0.76].entries()) {
    const t = a.wind + f * a.active;
    assert.equal(contactTime(a, i), t);
    assert.equal(latticePose(cast('flurry', t)).age, 0.45);
  }
  const boss = cast('stomp', 1);
  const [clip, t] = guardianClock(actor(boss), 1);
  assert.equal(clip, 'attack');
  assert.ok(Math.abs(t - 0.45) < 1e-6);
  const mine = cast('trap', 2.22);
  mine.triggeredAt = 2.18;
  mine.hit = true;
  assert.ok(attackClock(mine).kick > 0.8);
  const { g, calls } = record();
  drawAssault(g, actor(mine), false);
  assert.ok(calls.some(([what]) => what === 'light'));
  const expired = cast('trap', 2.55);
  expired.beat = 0;
  calls.length = 0;
  markAttack(g, expired, flat);
  assert.equal(calls.length, 0);
  assert.equal(latticePose(cast('pounce', 0.73)).rise, 0);
});

test('a target on another deck, a bent charge, a low stomp and a forward cone all retain their geometry', () => {
  const a = cast('flurry', 0.7);
  assert.ok(threatens(a, 0.1, -2, 0, 3));
  assert.ok(!threatens(a, 0.1, -4, 0, 3));
  assert.ok(!threatens(a, 0.1, -2, 0, 5));
  const rush = cast('chainRush', 1.1);
  assert.deepEqual(segment(rush, 1).from, rush.lanes[0]);
  assert.ok(!threatens(rush, 0, -2, 1));
  assert.ok(!threatens(cast('stomp', 0.81), 0, -3, 0, 3.33));
  const p = { x: 0, z: -2, yaw: 0, motion: { kind: 'ground', height: 3 } } as Parameters<typeof swipes>[0];
  assert.equal(swipes(p, [actor(a)], () => false).length, 1);
  a.victim = 0xffffffff;
  assert.equal(swipes(p, [actor(a)], () => false).length, 0);
});

test('only the captured slot sees a release prompt, and broken grips cannot keep it', () => {
  const a = cast('grab', 1.1);
  a.victim = 2;
  a.held = true;
  assert.equal(restrainedBy([actor(a)], 0), undefined);
  assert.equal(restrainedBy([actor(a)], 2), a);
  assert.equal(restrainedBy([{ ...actor(a), hp: 0 }], 2), undefined);
  a.held = false;
  assert.equal(restrainedBy([actor(a)], 2), undefined);
  const { g, calls } = record();
  const e = { ...actor(a), ralliedUntil: 5, guardedUntil: 5 };
  showCondition(g, e, 2, true);
  assert.ok(calls.length);
  calls.length = 0;
  showCondition(g, e, 6, true);
  assert.equal(calls.length, 0);
});

test('the Vault guardian has three distinct approaches and reaches the right cel on every impact', () => {
  const windups = new Set<number>();
  const strikes = new Set<number>();
  for (const move of ['throw', 'stomp', 'debris'] as const) {
    const sample = (age: number) => {
      const a = cast(move, age);
      const foe: Host = { ...actor(a), kind: 'bulwark', bearing: 0, stride: 1, travel: 0 };
      return guardianClock(foe, age);
    };
    windups.add(sample(0.275)[1]);
    strikes.add(sample(0.775)[1]);
    const a = cast(move, 0);
    for (let i = 0; i < a.hits; i++) {
      const [action, t] = sample(contactTime(a, i));
      assert.equal(action, 'attack');
      assert.ok(Math.abs(t - 0.45) < 1e-8, move);
    }
    assert.ok(Math.abs(sample(a.end)[1] - 1.22) < 1e-8);
  }
  assert.equal(windups.size, 3);
  assert.equal(strikes.size, 3);
});

test('a grip only warns the intended soldier, while a nearby slam threatens either slot', () => {
  const p = { x: 0, z: 1, yaw: 0, motion: { kind: 'ground', height: 3 } } as Parameters<typeof swipes>[0];
  for (const move of ['grab', 'throw', 'latch', 'tendril', 'slam'] as const) {
    const e = actor({ ...cast(move, 0.65), victim: 2 });
    assert.equal(swipes(p, [e], () => false, 3, 2).length, 1, move);
    assert.equal(swipes(p, [e], () => false, 3, 1).length, move === 'slam' ? 1 : 0, move);
  }
});
