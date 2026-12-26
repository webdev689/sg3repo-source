// Follow the same cell from the first lift to its socket, through the scene's real drawing calls.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { SortieJob } from '../../rules/operation.ts';
import type { FieldG, Point } from '../render/g.ts';
import { gold, ice } from './draw.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

// Keep the unrelated transmat and supply art out of the fixture. All cell, carrier and ground calls are live.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './effects.ts')
      return {
        url: 'data:text/javascript,export const floorStamp=null,groundStamp=null,hashFloat=null,transmatPad=()=>{}',
        shortCircuit: true,
      };
    if (specifier === './support.ts')
      return { url: 'data:text/javascript,export const caseBody=null', shortCircuit: true };
    return next(specifier, context);
  },
});
const { drawSortie } = await import('./sortieWorld.ts');
type Carry = Extract<SortieJob, { task: 'carry' }>;
const cell = { x: 4, z: 5 },
  to = { x: 30, z: 20 };
const carry: Carry = { task: 'carry', state: 'open', ...cell, cell, to, held: false };

function frame() {
  const saved = new Map<string, string>();
  return (state: Partial<Carry>, t: number, height = 4, craters: object[] = []) => {
    const jaws: Point[] = [],
      bases: Point[] = [],
      lights: Parameters<FieldG['glow']>[] = [];
    const g = {
      cam: { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0 },
      box(x, y, z, w, h, d) {
        if (w === 0.2 && h === 0.16 && d === 0.2) jaws.push([x, y, z]);
        if (w === 0.62 && h === 0.1 && d === 0.62) bases.push([x, y, z]);
      },
      rod() {},
      quad() {},
      glow(...args) {
        if (args[0] < 50) lights.push(args);
      },
      cache(key, draw, revision = '') {
        if (saved.get(key) === revision || !(key.startsWith('cradle/') || key.startsWith('cell/'))) return;
        saved.set(key, revision);
        draw();
      },
    } satisfies Pick<FieldG, 'cam' | 'box' | 'rod' | 'quad' | 'glow' | 'cache'>;
    const mate = { slot: 0, p: { x: 12, z: 15, yaw: 0, motion: { height } } };
    const sortie = {
      t,
      jobs: [{ ...carry, ...state }],
      camps: [],
      caches: [],
      finds: [],
      breach: null,
      call: null,
      exit: { x: 90, z: 0, radius: 8, phase: 'locked', clock: 0, span: 15 },
    };
    const run = { t, p: g.cam, squad: { mates: [mate] }, craters, sortie, ramps: [] };
    setFrame({
      run,
      g,
      field: { height: () => 0 },
      prefs: { steady: true },
      profile: {},
      screen: REF_SCREEN,
    } as unknown as Frame);
    drawSortie();
    return { jaws, bases, lights };
  };
}

test('the cradle spreads for either carrier, stays still until delivery, then clamps the only cell', () => {
  const see = frame();
  const empty = see({}, 0),
    held = see({ held: true }, 1),
    mate = see({ by: 0 }, 2);
  const done = see({ state: 'done', cell: to }, 3);
  assert.equal(mate.jaws.length, 0, 'same open jaws after a handoff');
  for (const pose of [empty, held, done]) {
    assert.equal(pose.jaws.length, 4);
    assert.equal(pose.bases.length, 1);
  }
  const widths = (jaws: Point[]) => jaws.map(([x, , z]) => Math.hypot(x - to.x, z - to.z));
  assert.ok(Math.min(...widths(held.jaws)) > Math.max(...widths(empty.jaws)));
  assert.ok(Math.max(...widths(done.jaws)) < Math.min(...widths(empty.jaws)));
  assert.ok(
    done.jaws.every(([, y]) => y > 1.2 && y < 1.3),
    'jaws touch the top plate',
  );
  assert.deepEqual(done.bases, [[to.x, 0.35 + 0.05, to.z]]);
  assert.equal(held.lights.filter((light) => light[4] === gold).length, 4);
  assert.ok(done.lights.every((light) => light[4] === ice));
  assert.deepEqual(see({ state: 'done', cell: to }, 4), { jaws: [], bases: [], lights: done.lights });
});

test('the cell follows pad zero above ground and comes to rest in a crater after a drop', () => {
  const see = frame();
  const raised = see({ by: 0 }, 0, 4);
  assert.deepEqual(raised.bases, [[12, 4 + 0.6 + 0.05, 15 - 0.45]]);
  assert.deepEqual(see({ by: 0 }, 1, 4).lights, raised.lights, 'steady light on both the clamps and cell');
  const down = see({}, 2, 0, [{ ...cell, radius: 2.4, depth: 0.4 }]);
  assert.deepEqual(down.bases, [[cell.x, -0.4 + 0.05, cell.z]]);
  assert.equal(down.jaws.length, 4, 'the empty jaws reset on drop');
  assert.deepEqual(see({}, 3).bases, [[cell.x, 0.05, cell.z]], 'the ground was restored');
});
