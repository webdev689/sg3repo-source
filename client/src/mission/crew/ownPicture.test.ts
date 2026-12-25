import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { mock, test } from 'node:test';
import { deflateSync } from 'node:zlib';
import type { G } from '../render/g.ts';
import type { Run } from '../run.ts';
import type { Look } from './look.ts';

// The bodies and their clothes are art, which a test has none of: each pose here is one dot, a texel along for each way
// it faces.
const stands: Record<string, string> = {
  './atlas.ts': 'export const rig={},skins=Array(6).fill([])',
  './uniform.ts': 'export const character=()=>()=>[]',
  './outfit.ts': 'export const dressing=()=>()=>[]',
  './bladeOutfit.ts': 'export const bladeOutfit=()=>()=>new Uint8Array(96*80)',
  './travelPose.ts': 'export const travelPose=()=>undefined',
  './actorPose.ts': 'export const actorPose=()=>undefined',
  './heavySoldier.ts': 'export const holdSample=()=>undefined,heavyPose=holdSample',
  './combat.ts': `export const travel={},sightSample=()=>undefined,
    combatPose=(_atlas,f,run)=>({gun:run.gun,clip:'Ready',dir:f.dir,step:-1,index:0}),
    combat={cell:(_gun,_clip,dir)=>({pixels:new Uint32Array(96*80).fill(0xff0000ff,dir,dir+1)})}`,
  '../../platform/portrait/fieldHead.ts':
    'export const width=96,height=80,nativeHead=()=>[],wardrobe=(look)=>({look,tone:0})',
};
registerHooks({
  resolve: (specifier, context, next) =>
    specifier in stands && context.parentURL?.includes('/crew/')
      ? { url: `data:text/javascript,${encodeURIComponent(stands[specifier]!)}`, shortCircuit: true }
      : next(specifier, context),
});

let readBack = 0;
globalThis.OffscreenCanvas = class {
  shown = new Uint8ClampedArray();
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    [this.width, this.height] = [width, height];
  }
  private readonly pen = {
    createImageData: (width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(4 * width * height),
    }),
    putImageData: ({ data }: ImageData) => void (this.shown = data.slice()),
    getImageData: () => (readBack++, { data: this.shown.slice() }),
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fillRect() {},
  };
  readonly getContext = () => this.pen;
} as unknown as typeof OffscreenCanvas;

/** The Honorblade's sheet, with one pose of each clip. */
function blade() {
  const clips = 'idle walk draw sheathe quick light1 light2 light3 heavy sprint aerial'.split(' ');
  const each = <T>(value: T) => Object.fromEntries(clips.map((clip) => [clip, value]));
  const clock = { length: 400, hit: [0], miss: [0], impact: 0, contact: Array(8).fill([48, 40]) };
  const table = {
    first: { rows: each([0]), joins: {}, count: 1, hands: [] },
    third: { rows: each([0, 1]), joins: {}, walkIndex: [0], offsets: Array(8).fill([0, 0, 0]), mounts: [] },
    timing: { light1: clock },
    carry: {},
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
const { trooper } = await import('./trooper.ts');
const { loadBlade } = await import('../arms/blade.ts');
const { sent } = await import('../render/repainted.ts');

const g = { cam: { yaw: 0 }, dirty() {} } as unknown as G;
const look = {} as Look;
/** Which texel of `picture` its texture is sent a dot at, and whether the canvas was read back for it. */
function dot(picture: unknown) {
  readBack = 0;
  let at = -1;
  const writeTexture = ({ mipLevel }: { mipLevel: number }, texels: Uint32Array) => {
    if (!mipLevel) at = texels.findIndex((texel) => texel > 0);
  };
  sent({ writeTexture } as unknown as GPUQueue, picture as OffscreenCanvas, {} as GPUTexture);
  return { at, readBack };
}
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
  const actor = fieldActor();
  const turned = (yaw: number) => dot(actor(run(yaw, { gun: 'Crimson' }), look, false, false, 0, g));
  assert.deepEqual(
    [turned(0), turned(Math.PI)],
    [
      { at: 4, readBack: 0 },
      { at: 0, readBack: 0 },
    ],
  );
  const man = trooper(look, 'Crimson');
  const stance = { x: 0, y: 0, z: 0, yaw: 0 };
  assert.deepEqual(dot(man.picture(g, stance, 0, false)), { at: 4, readBack: 0 });
});

test('each of two soldiers with their blades out keeps their own picture', async () => {
  await loadBlade();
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
