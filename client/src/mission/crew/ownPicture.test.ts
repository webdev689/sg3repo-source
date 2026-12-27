import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { mock, test } from 'node:test';
import { deflateSync } from 'node:zlib';
import type { G } from '../render/g.ts';
import type { Run } from '../run.ts';
import { dot, mouth, Paper, shown, stances, standIn } from './figuresForTests.ts';
import type { Look } from './look.ts';

registerHooks({
  resolve: (specifier, context, next) => standIn(specifier, context.parentURL) ?? next(specifier, context),
});
globalThis.OffscreenCanvas = Paper as unknown as typeof OffscreenCanvas;

/** The Honorblade's sheet, with one pose of each clip. */
function blade() {
  const clips = 'idle walk draw sheathe quick light1 light2 light3 heavy sprint aerial'.split(' ');
  const each = <T>(value: T) => Object.fromEntries(clips.map((clip) => [clip, value]));
  const clock = { length: 400, hit: [0], miss: [0], impact: 0, contact: Array(8).fill([48, 40]) };
  const table = {
    first: { clips: each([0]), guard: [0, 0, 0, 0], settle: {}, lean: [[0, 0, 0, 0]], inks: {}, tones: [] },
    third: {
      rows: each([0, 1]),
      joins: {},
      walkIndex: [0],
      offsets: Array(8).fill([0, 0, 0]),
      mounts: [[4, 5, ['.ce']]],
      hipIndex: Array(8).fill(0),
      hipPaint: { c: '#68758b' },
    },
    timing: { light1: clock },
    carry: { idle: [[0, 0]], walk: [[0, 0]] },
    starts: [0, 0],
    hitStart: 0,
    soldierStart: 0,
    cells: 8,
  };
  const head = Buffer.from(JSON.stringify(table));
  // Two paints, none and white, the rifle's picture, then each row of each cell: how far along its paint starts, or 0.
  const paints = Buffer.from([2, 0, 0, 0, 0, 0, 0, 0, 255, 255, 255, 255]);
  const rows = Array.from({ length: 8 }, (_, dir) => [1 + dir, 1, 1, 0, ...Array<number>(79).fill(0)]).flat();
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  return deflateSync(Buffer.concat([size, head, paints, Buffer.alloc(4 * 128 * 56), Buffer.from(rows)]));
}
mock.method(globalThis, 'fetch', () => Promise.resolve(new Response(new Uint8Array(blade()))));

const { fieldActor } = await import('./fieldPlayer.ts');
const { scale } = await import('./fieldPose.ts');
const { drawRescueCarry, loadRescueCarry } = await import('./rescueCarry.ts');
const { trooper } = await import('./trooper.ts');
const { loadBlade } = await import('../arms/blade.ts');

await Promise.all([loadBlade(), loadRescueCarry()]);

const g = { cam: { yaw: 0 }, dirty() {} } as unknown as G;
const look = {} as Look;
const run = (yaw: number, more: Partial<Run> = {}) =>
  ({
    t: 0,
    gun: 'Lobber',
    aim: 0,
    act: 9,
    action: 'idle',
    p: { x: 0, z: 0, vx: 0, vz: 0, yaw, bob: 0 },
    ...more,
  }) as Run;

test('a soldier is sent to the GPU as they were painted, never read back from a canvas', () => {
  // One in the body fitted to a rifle, and one with a gun it was not fitted to.
  for (const gun of ['Crimson', 'Gatling'] as const) {
    const actor = fieldActor();
    for (let dir = 0; dir < 8; dir++) {
      const picture = actor(run(Math.PI - (dir * Math.PI) / 4, { gun }), look, false, false, 0, g);
      assert.deepEqual(dot(picture), { at: dir, readBack: 0 }, `${gun} facing ${dir}`);
    }
  }
  const man = trooper(look, 'Crimson');
  const stance = { x: 0, y: 0, z: 0, yaw: 0 };
  assert.deepEqual(dot(man.picture(g, stance, 0, false)), { at: 4, readBack: 0 });
});

test('the hilt hangs at the belt in its own paint, its edge lit as the foundry, but for a coat over it', () => {
  const actor = fieldActor();
  const hung = (yaw: number) => {
    const { texels } = shown(actor(run(yaw, { gun: 'Jovian' }), look, false, false, 0, g));
    return [...texels.entries()].filter(([at, texel]) => at > 7 && texel);
  };
  const row = 37 * 96;
  assert.deepEqual(hung(0), [
    [row + 53, 0xff8b7568],
    [row + 54, 0xffffb454],
  ]);
  assert.deepEqual(hung(-Math.PI / 2), []);
});

test('each of two soldiers with their blades out keeps their own picture', () => {
  const cut = { action: 'light1', p: 0.5 } as NonNullable<Run['blade']>;
  const [one, other] = [fieldActor(), fieldActor()];
  const first = one(run(0, { blade: cut }), look, false, false, 0, g);
  const second = other(run(Math.PI, { blade: cut }), look, false, false, 0, g);
  assert.notEqual(first, second);
  assert.deepEqual(
    [dot(first), dot(second)],
    [
      { at: 4, readBack: 0 },
      { at: 0, readBack: 0 },
    ],
  );
  // The sparks of a hit are drawn over the painted soldier, so only then is the canvas read.
  const hit = { ...cut, impactMs: 40 } as NonNullable<Run['blade']>;
  assert.deepEqual(dot(one(run(0, { blade: hit }), look, false, false, 0, g)), { at: 4, readBack: 1 });
});

test('a recruit, and whoever carries Hale, shows the side the eye sees wherever in the view they are', () => {
  const cam = { x: 3, y: 1.6, z: 9, yaw: 0.7, pitch: 0 };
  const man = trooper(look, 'Crimson');
  let pair: unknown;
  const sprite = (picture: unknown) => void (pair = picture);
  const g = { cam, dirty() {}, contact() {}, cast() {}, sprite } as unknown as G;
  for (const { x, z, yaw, side, what } of stances(cam)) {
    const at = { x, y: 0, z, yaw };
    assert.deepEqual(dot(man.picture(g, at, 0, false)), { at: side, readBack: 0 }, what);
    // A tracer starts at the gun's mouth in that picture, in the plane it stands in.
    const from = man.muzzle(at, 0, cam, false);
    const right = (from[0] - x) * Math.cos(cam.yaw) + (from[2] - z) * Math.sin(cam.yaw);
    assert.equal(Math.round(right / scale + 47.5) - mouth[0], side, `the muzzle, ${what}`);
    const p = { ...run(yaw).p, x, z };
    drawRescueCarry(g, { ...run(yaw), p, step: 'search', rescue: { phase: 'carry', age: 3 }, ramps: [] }, look);
    assert.equal(dot(pair).at, side, `with Hale, ${what}`);
  }
});
