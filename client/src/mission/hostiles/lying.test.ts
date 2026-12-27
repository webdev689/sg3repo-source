import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { mock, test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { artAt } from '../../platform/art.ts';
import type { Bed, Point } from '../render/g.ts';
import type { Host, Run } from '../run.ts';
import { setFrame, type Frame } from '../scene/frame.ts';
import { REF_SCREEN } from '../scene/screen.ts';
import { rankCells } from './aftermathLook.ts';
import { LOOKS } from './soldierLooks.ts';

// The other scenes' art has no part in where a soldier lies.
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './elsewhere.ts'
      ? {
          url: 'data:text/javascript,export const Arms={},Crew={},Hostiles={},Keel={},Raum={},Wreck={}',
          shortCircuit: true,
        }
      : next(specifier, context),
});
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(4 * w * h) }),
    putImageData() {},
    fillRect() {},
  });
} as unknown as typeof OffscreenCanvas;

const { drawAftermath, followBlood, loadAftermath } = await import('./aftermath.ts');
const { drawSoldier, loadSoldiers, soldierDirection, soldierPose } = await import('./soldier.ts');
const { boots } = await import('../scene/level.ts');
const { entryPose } = await import('../scene/scare.ts');
const { groundStamp } = await import('../scene/groundStamp.ts');
const { depthOf } = await import('../scene/destruction.ts');

const ranks = artAt('mission/aftermath/dorset-ranks');
/** A file of cells with nothing painted in them. */
const unpainted = (cells: number, extra: number) => {
  const out = new ArrayBuffer(12 + extra + 4 * (cells + 1));
  new Uint32Array(out, 0, 3).set([0x32524f44, cells, extra]);
  return new Uint8Array(deflateSync(new Uint8Array(out)));
};
const stands = LOOKS * 122 * 8;
mock.method(globalThis, 'fetch', () => Promise.resolve(new Response(unpainted(stands, 2 * stands))));
await loadSoldiers();
const joints = 22 * 4 * 8 * 29 + (3984 + 1) * 4;
mock.method(globalThis, 'fetch', (url: string) =>
  Promise.resolve(new Response(url === ranks ? unpainted(rankCells(3), 0) : unpainted(7824, joints))),
);
await loadAftermath(true);
followBlood(true, 'Dorset');

const pit = { x: 8, z: -112, radius: 2.3, depth: 0.26 };
const pad = -101;

/** What is drawn round a soldier at `x`, `z`: how high his picture's lower part lies, and his marks' corners. */
function drawn(x: number, z: number, paint: (g: Frame['g'], e: Host) => void) {
  const decks: number[] = [];
  const corners: Point[] = [];
  const contacts: Parameters<Frame['g']['contact']>[] = [];
  const g = {
    cam: { x, y: 1.6, z: z + 8, yaw: 0, pitch: 0 },
    dirty() {},
    cast() {},
    contact: (...args: Parameters<Frame['g']['contact']>) => contacts.push(args),
    sprite: (...[, , , , , , deck]: Parameters<Frame['g']['sprite']>) => decks.push((deck as Bed).y),
    tile: (...[, a, b, c, d]: Parameters<Frame['g']['tile']>) => corners.push(a, b, c, d),
  } as unknown as Frame['g'];
  const run = { t: 5, step: 'siege', ramps: [], craters: [pit] } as unknown as Run;
  setFrame({ run, prefs: {}, profile: {}, g, screen: REF_SCREEN } as unknown as Frame);
  paint(g, { id: 1, kind: 'soldier', x, z, hp: 0, age: 3, hurt: 0, fall: 'chest', status: 'idle' } as unknown as Host);
  return { decks, corners, contacts };
}

const rifle = {
  faction: 'Dorset',
  class: 'light',
  facing: 0,
  aim: [0, 1, 0],
  tracer: [0, 1, 0],
  fired: null,
} as unknown as Host['rifle'];

/** The highest a mark of blood is laid over the ground, from `scene/spatter.ts`: a footprint's. */
const blood = 0.026 + 0.009;
const padTop = 0.118;

test('a soldier lies over the blood and over all the ground his picture covers, whole or beside a crater', () => {
  const gun = rifle!;
  for (const [x, z, ground] of [
    [20, -120, 0],
    [pit.x, pit.z, 0],
    [pit.x, pit.z - pit.radius, 0],
    [0, pad, padTop],
    [0, pad - 2.2, padTop],
  ] as const) {
    const y = -depthOf([pit], x, z);
    const [dead] = drawn(x, z, (g, e) => drawAftermath(g, e, y, 0, true)).decks;
    const [living] = drawn(x, z, (g, e) => drawSoldier(g, { ...e, hp: 3 }, gun, 5, y + 0.018, true)).decks;
    for (const deck of [dead!, living!]) assert.ok(deck > ground + blood, `${deck} at ${x}, ${z}`);
  }
});

test('his contact shadow follows the ground into a crater, whole or fallen, and lies flat on level ground', () => {
  for (const [z, uneven] of [
    [pit.z - 1.4, true],
    [pit.z - 9, false],
  ] as const)
    for (const paint of [
      (g: Frame['g'], e: Host) => drawAftermath(g, e, -0.1, 0, true),
      (g: Frame['g'], e: Host) => drawSoldier(g, { ...e, hp: 3 }, rifle!, 5, -0.082, true),
    ]) {
      const [[x, y, at, , , , , rise]] = drawn(pit.x, z, paint).contacts as [Parameters<Frame['g']['contact']>];
      assert.equal(y, 0.018);
      assert.equal(!!rise, uneven);
      if (rise) assert.equal(rise(x, at), -depthOf([pit], x, at));
    }
});

test('up on what he has climbed, his feet, his shadow and his body are on its top, and he faces the way he climbs', () => {
  const lift = 1.8;
  const climbs = { at: 0.5, rise: lift, yaw: Math.PI / 2 };
  for (const paint of [
    (g: Frame['g'], e: Host) => drawAftermath(g, e, boots({ ...e, lift }), 0, true),
    (g: Frame['g'], e: Host) => drawSoldier(g, { ...e, hp: 3 }, rifle!, 5, boots({ ...e, lift }) + 0.018, true),
  ]) {
    const { decks, contacts } = drawn(20, -120, paint);
    const [[, ground, , , , , , rise]] = contacts as [Parameters<Frame['g']['contact']>];
    assert.ok(decks[0]! > lift && decks[0]! < lift + 0.1);
    assert.deepEqual([ground, rise], [lift + 0.018, undefined]);
  }
  const pulls = { hp: 3, status: 'idle', climb: climbs } as unknown as Host;
  assert.deepEqual(soldierPose(pulls, rifle!, 5), ['Sprint', 7]);
  assert.equal(entryPose({ ...pulls, kind: 'husk', t: 2 }, 0).act, 'walk');
  assert.equal(entryPose({ ...pulls, kind: 'husk', t: 2 }, 0).dir, soldierDirection(0, climbs.yaw));
});

test("a mark laid across the pad's lip lies on the pad, on its steps and on the ground beside it", () => {
  const steps = [
    [2.03, padTop],
    [2.17, 0.077],
    [2.35, 0.041],
    [Infinity, 0],
  ] as const;
  const image = {} as OffscreenCanvas;
  for (const x of [0, 1.2, 2, 2.6, 3.2]) {
    const { corners } = drawn(0, pad, () => groundStamp(image, x, 0.026, pad, 1.6, 1.4, 0.3, true));
    // Along each drawn tile, its middle as well as its corners.
    for (let i = 0; i < corners.length; i += 4) {
      const tile = corners.slice(i, i + 4);
      const middle = [0, 1, 2].map((n) => (tile[0]![n]! + tile[2]![n]!) / 2) as unknown as Point;
      for (const [a, y, b] of [...tile, middle]) {
        const high = steps.find(([radius]) => Math.hypot(a, b - pad) < radius)![1];
        assert.ok(y > high, `${y.toFixed(3)} under ${high} at ${a.toFixed(2)}, ${(b - pad).toFixed(2)}`);
      }
    }
  }
});
