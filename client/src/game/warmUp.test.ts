import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { G } from '../mission/render/g.ts';
import type { MissionFile, Step } from '../rules/mission.ts';
import { drawConduit } from '../mission/wreck/conduit.ts';
import { ship } from '../mission/wreck/rooms.ts';

// Raum and the actors need their pictures loaded, so Raum is only seen to be drawn.
const parts = 'Raum={survey:()=>({z:-120}),draw:(g)=>g.cache("raum")},Arms={},Crew={},Hostiles={},Keel={},Wreck={}';
registerHooks({
  resolve(specifier, context, next) {
    if (/\/(elsewhere|raum)\.ts$/.test(specifier))
      return { url: `data:text/javascript,export const ${parts}`, shortCircuit: true };
    return next(specifier, context);
  },
});
const { warmUp } = await import('./warmUp.ts');
const { glide, pathIn } = await import('../mission/scene/camera.ts');

// The glows' pictures are drawn once, on a canvas that shows nothing.
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({
    createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    putImageData: () => undefined,
  });
} as unknown as typeof OffscreenCanvas;

/** A world that builds nothing, and notes each batch as it is first asked for. */
function blank() {
  const built: string[] = [];
  const held: Record<string, unknown> = {
    begin: (cam: unknown) => (held.cam = cam),
    cache(key: string, _draw: unknown, revision = '') {
      const batch = `${key} ${revision}`.trim();
      if (!built.includes(batch)) built.push(batch);
    },
  };
  return {
    world: new Proxy(held, { get: (_held, name: string) => held[name] ?? (() => undefined) }) as unknown as G,
    built,
  };
}

/** A run at `step`, whose commander's kept file is past the intro where `cleared`. */
const run = (step: Step, cleared = false) => ({ step, saved: { cleared } as MissionFile });

test('what the story shows first is built behind the title, in the order it shows it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { world, built } = blank();
  warmUp(world, () => run('title'))();
  for (let second = 0; second < 10; second++) t.mock.timers.tick(1000);
  assert.equal(built[0], 'raum', 'the outside is seen before the wreck');
  const ahead = built.length;
  for (let frame = 0; frame <= 660; frame++) {
    world.begin(glide(pathIn, frame / 660), false);
    ship(world, 0, [], false, []);
    drawConduit(world, { step: 'descent', t: 0 }, false);
  }
  world.begin({ x: 0, y: 1.6, z: 300, yaw: 0, pitch: 0 }, false);
  ship(world, 0, [], false, [], 430, 0, true);
  assert.deepEqual(built.slice(ahead), [], 'nothing of the way in is left to build as it is shown');
});

test('a player who has left the title is not held up by it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { world, built } = blank();
  warmUp(world, () => run('descent'))();
  t.mock.timers.tick(10_000);
  assert.deepEqual(built, []);
});

test('the next build is timed from the end of the last, so a slow one leaves room for what the player asked', (t) => {
  const due: (() => void)[] = [];
  t.mock.method(globalThis, 'setTimeout', (build: () => void) => due.push(build));
  const { world } = blank();
  let ended = 0;
  world.end = () => {
    ended++;
    assert.equal(due.length, 0, 'none comes due while this one is still drawn');
  };
  warmUp(world, () => run('title'))();
  while (due.length) due.shift()?.();
  assert.equal(ended, 5, 'and each is built');
});

test('a commander past the intro has only the drills built, and a new one after them the story, nothing twice', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { world, built } = blank();
  let ended = 0;
  world.end = () => void ended++;
  let now = run('title', true);
  const start = warmUp(world, () => now);
  const wait = () => {
    for (let second = 0; second < 10; second++) t.mock.timers.tick(1000);
  };
  start();
  wait();
  assert.equal(ended, 1, 'the drills, which the title offers everyone');
  assert.ok(!built.includes('raum'));
  // The room is joined again as a new commander, whose run crosses to the account form.
  now = run('crossing');
  start();
  t.mock.timers.tick(1000);
  assert.equal(ended, 1, 'the crossing is not held up');
  now = run('account');
  start();
  start();
  wait();
  assert.equal(ended, 5, 'the four scenes of the story');
  assert.ok(built.includes('raum'));
  start();
  wait();
  assert.equal(ended, 5);
});
