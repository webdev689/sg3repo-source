import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test, type TestContext } from 'node:test';
import type { G } from '../mission/render/g.ts';
import { drawConduit } from '../mission/wreck/conduit.ts';
import { ship } from '../mission/wreck/rooms.ts';
import type { Asked } from './warmUp.ts';

// Raum and the actors need their pictures loaded, so Raum is only seen to be drawn, and with which panels in its yard.
const raum =
  '{survey:()=>({z:-120}),draw(g,...given){g.cache("raum");g.cache("raum-grit",0,JSON.stringify(given[8]))}}';
const parts = `Raum=${raum},Arms={},Crew={},Hostiles={},Keel={},Wreck={}`;
registerHooks({
  resolve(specifier, context, next) {
    if (/\/(elsewhere|raum)\.ts$/.test(specifier))
      return { url: `data:text/javascript,export const ${parts}`, shortCircuit: true };
    return next(specifier, context);
  },
});
const { warmUp } = await import('./warmUp.ts');
const { Raum } = await import('../mission/field/raum.ts');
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

const panels = [{ x: -7, z: -96 }];
/** A new commander at `step`, with no commander screen up, but for `changes`. */
const asked = (step: string, changes: Partial<Asked> = {}): Asked => ({
  step,
  cleared: false,
  choosing: false,
  panels,
  ...changes,
});

test('what the story shows first is built behind the title, in the order it shows it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { world, built } = blank();
  warmUp(world, () => asked('title'));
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

test("the yard is built ahead among the run's own panels, so the first frame outside builds none of it", (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { world, built } = blank();
  warmUp(world, () => asked('title'));
  t.mock.timers.tick(1000);
  const ahead = built.length;
  Raum.draw(world, 3, -1, [], undefined, [], false, -1, undefined, panels);
  assert.deepEqual(built.slice(ahead), []);
});

test('a player who has left the title is not held up by it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { world, built } = blank();
  warmUp(world, () => asked('descent'));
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
  warmUp(world, () => asked('title'));
  while (due.length) due.shift()?.();
  assert.equal(ended, 5, 'and each is built');
});

/** The game as it asks who plays, with a count of what is built and a clock to wait on. */
function game(t: TestContext, first: Asked) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { world, built } = blank();
  const seen = { now: first, count: 0 };
  world.end = () => void seen.count++;
  warmUp(world, () => seen.now);
  const wait = (time: number) => {
    for (let gone = 0; gone < time; gone += 20) t.mock.timers.tick(20);
  };
  return { seen, built, wait };
}

test('a commander past the intro has the drills built, and the outside once the vault practice stays on offer', (t) => {
  const { seen, built, wait } = game(t, asked('title', { cleared: true, choosing: true }));
  wait(20_000);
  assert.equal(seen.count, 1, 'the drills alone, however long the commanders are looked at');
  assert.ok(!built.includes('raum'));
  seen.now = asked('title', { cleared: true });
  wait(2000);
  assert.ok(!built.includes('raum'), 'a player who starts at once is not held up for it');
  wait(3000);
  assert.ok(built.includes('raum'));
  wait(20_000);
  assert.equal(seen.count, 2, 'and none of the way in');
});

test('choosing a new commander has the story built before it starts, whether a name is asked or not', (t) => {
  const { seen, wait } = game(t, asked('title', { cleared: true, choosing: true }));
  wait(2000);
  seen.now = asked('title', { choosing: true });
  wait(3500);
  assert.equal(seen.count, 5, 'all four scenes of the story while its slot is looked at, wherever the crossing ends');
  // A signed-in account's name is known: the crossing ends at the story, and the form shows for a tick.
  seen.now = asked('crossing');
  wait(2420);
  seen.now = asked('account');
  wait(20);
  seen.now = asked('survey');
  wait(20_000);
  assert.equal(seen.count, 5, 'nothing twice');
});

test('a new commander started at once has the outside built first, and what is left of the rest at the form', (t) => {
  const { seen, built, wait } = game(t, asked('title', { cleared: true, choosing: true }));
  wait(2000);
  seen.now = asked('title', { choosing: true });
  wait(440);
  assert.ok(built.includes('raum'), 'the longest to build is under way before the room is joined again');
  seen.now = asked('crossing');
  wait(2420);
  assert.equal(seen.count, 2, 'the crossing is not held up');
  seen.now = asked('account');
  wait(4000);
  assert.equal(seen.count, 5);
});

test('back at the title from the campaign, a new commander chosen there has the story built too', (t) => {
  const { seen, wait } = game(t, asked('title', { cleared: true, choosing: true }));
  wait(2000);
  seen.now = asked('orbit', { cleared: true });
  wait(60_000);
  assert.equal(seen.count, 1);
  seen.now = asked('title', { choosing: true });
  wait(3500);
  assert.equal(seen.count, 5);
});
