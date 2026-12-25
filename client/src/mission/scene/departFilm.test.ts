import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { reels } from '../../platform/introStage.ts';
import { missionFrom } from '../../rules/mission.ts';
import type { Run } from '../run.ts';
import { roadY } from '../vehicles/road.ts';
import { DRIVE, GAP, placeAt, rolledOut, STANDS } from './departClock.ts';
import type { Frame } from './frame.ts';

registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './elsewhere.ts'
      ? {
          url: 'data:text/javascript,export const Raum={},Wreck={},Hostiles={},Arms={},Crew={},Keel={}',
          shortCircuit: true,
        }
      : next(specifier, context),
});
const { departCamera, departing } = await import('./departFilm.ts');
const { rideCamera } = await import('./rideCamera.ts');
const { setFrame } = await import('./frame.ts');
const { REF_SCREEN } = await import('./screen.ts');

const MODULE = new WebAssembly.Module(
  readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
);
/** The first of `save`, as the rules make it. */
function made(save: string) {
  const mission = missionFrom(MODULE);
  const file = { version: 3, alias: 'Kestrel', save, starter: 'Crimson', rescueDone: true, tags: 5 };
  mission.make(file, { assist: false, story: false, steady: false }, 1847);
  mission.tick({ acts: ['begin'] });
  for (let i = 0; i < 600 && mission.state()!.step !== save; i++) mission.tick({});
  assert.equal(mission.state()!.step, save);
  return mission.state() as unknown as Run;
}
// In the yard the Panther stands as it was mended. The rules lay the chase's road once the film is on it.
const [yard, chase] = [made('repair'), made('chase')];
const frames = [...Array(Math.round(reels['depart']! * 60)).keys()].map((frame): Run => {
  const age = frame / 60;
  return { ...(age < DRIVE.road ? yard : chase), step: 'depart', age };
});
const show = (run: Run) => setFrame({ run, prefs: { shake: 0 }, screen: REF_SCREEN } as unknown as Frame);
const seen = (run: Run, steady = false) => {
  show(run);
  return departCamera(run, steady);
};

test('it breaks the fence at its mark, in the bay that is left open, and is on the road for the rest of its reel', () => {
  assert.equal(DRIVE.ends, reels['depart']);
  const { x, z } = placeAt(rolledOut(DRIVE.breaks).s);
  assert.ok(Math.abs(z - GAP.z) < 0.3 && Math.abs(x - GAP.x) < 0.6, `${x} ${z}`);
  assert.ok(DRIVE.pulls > DRIVE.up && DRIVE.road > DRIVE.breaks);
});

test('it opens on the player’s own eye and ends on the gunner’s, so that neither end is a cut', () => {
  const first = frames[0]!,
    eye = seen(first);
  for (const axis of ['x', 'y', 'z', 'yaw', 'pitch'] as const)
    assert.ok(Math.abs(eye[axis] - first.p[axis]) < 0.02, `${axis} ${eye[axis]} against ${first.p[axis]}`);
  const last = seen(frames.at(-1)!);
  show(chase);
  const { ride, road, ...sights } = chase.pursuit!;
  const gunner = rideCamera(chase, { ...sights, id: ride }, false, (_x, z) => roadY(road, z));
  for (const axis of ['x', 'y', 'z', 'yaw', 'pitch', 'fov'] as const)
    assert.ok(Math.abs(last[axis]! - gunner[axis]!) < 0.4, `${axis} ${last[axis]} against ${gunner[axis]}`);
});

test('the Panther never jumps, and the camera only at its four cuts, which reduced motion keeps', () => {
  let cuts = 0;
  const held = new Set<string>();
  for (const [i, run] of frames.entries()) {
    const next = frames[i + 1];
    if (!next || !!next.pursuit !== !!run.pursuit) {
      cuts += next ? 1 : 0;
      continue;
    }
    const [a, b] = [run, next].map((each) => departing(each).vehicles!.find((car) => !car.side)!);
    assert.ok(Math.hypot(b!.x - a!.x, b!.z - a!.z) * 60 < 24, `the Panther at ${run.age}`);
    const [from, to] = [seen(run), seen(next)];
    if (Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) > 1.5) cuts++;
    if (run.age < DRIVE.road) held.add(JSON.stringify(seen(run, true)));
  }
  assert.equal(cuts, 4);
  // The player's own eye, the turret, and where the camera stands in the yard.
  assert.equal(held.size, 2 + STANDS.length);
});
