import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Point } from '../render/g.ts';
import type { Host, Run } from '../run.ts';
import { drawCrossfire } from './crossfire.ts';
import { tracers } from './soldier.ts';

type Rifle = NonNullable<Host['rifle']>;
function shot(age: number, changes: Partial<Rifle> = {}, steady = false, friendly = false) {
  const quads: Point[][] = [],
    colours: string[] = [],
    glows: number[][] = [];
  const g = {
    cam: { x: 0, y: 1, z: 0, yaw: 0, pitch: 0 },
    quad(a: Point, b: Point, c: Point, d: Point, colour: string) {
      quads.push([a, b, c, d]);
      colours.push(colour);
    },
    glow(x: number, y: number, z: number) {
      glows.push([x, y, z]);
    },
  } as unknown as G;
  // Already dead, and far from the launch. The shot keeps the trajectory recorded by the room.
  const soldier = {
    id: 4,
    x: 90,
    z: 26,
    hp: 0,
    rifle: { faction: 'Crimson', class: 'light', launch: [-1, 1, 4], tracer: [1, 1, -8], fired: 3, ...changes },
  };
  drawCrossfire(
    g,
    { t: 3 + age, host: friendly ? [] : [soldier], conquest: { friends: friendly ? [soldier] : [] } } as unknown as Run,
    steady,
  );
  return { quads, colours, glows };
}

test('crossfire survives an off-screen shooter, clips at the lens and stays within the firing side’s endpoint', () => {
  const row = shot(0.07);
  assert.deepEqual(row.colours, [tracers.Crimson, '#fff7dd', tracers.Crimson]);
  for (const [, y, z] of row.quads.flat()) {
    assert.ok(z <= -0.619 && z >= -8.001);
    assert.ok(Math.abs(y - 1) < 0.03);
  }
  const other = shot(0.07, { faction: 'Jovian' }, true, true);
  assert.deepEqual(other.colours, [tracers.Jovian, '#fff7dd', tracers.Jovian]);
  assert.deepEqual(other.glows, []);
  assert.deepEqual(shot(0.01).quads, [], 'flight still behind the lens');
  assert.deepEqual(
    shot(0.05, { launch: undefined } as unknown as Partial<Rifle>).quads,
    [],
    'the legacy actor keeps its own trail',
  );
  assert.deepEqual(shot(-0.01).quads, []);
});

test('only confirmed impacts shed splinters, and reduced motion keeps just the contact light', () => {
  const age = 0.125;
  assert.equal(shot(age).quads.length, 0);
  const hard = shot(age, { impact: 'surface' });
  assert.equal(hard.quads.length, 5);
  assert.deepEqual(hard, shot(age, { impact: 'surface' }));
  assert.equal(shot(age, { impact: 'body' }).quads.length, 3);
  const steady = shot(age, { impact: 'surface' }, true);
  assert.equal(steady.quads.length, 0);
  assert.equal(steady.glows.length, 1);
  assert.deepEqual(shot(0.25, { impact: 'surface' }).glows, []);
});
