import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ArmoryState } from '../../platform/armory.ts';
import { loadFirearms, selectView } from './firearmAtlas.ts';
import { drawFirearm } from './firearms.ts';

const arm: ArmoryState = {
  foundry: 'Jovian',
  variant: 8,
  sight: 1,
  weapon: 'Undertow',
  mag: 6,
  interval: 0.6,
  reload: 1.8,
  commit: 1.2,
  rounds: 2,
  loadedRounds: 2,
  reserve: 30,
  heat: 0,
  pressure: 1,
  damage: 75,
  rpm: 100,
  range: 31,
  capacity: 80,
  shot: 0.05,
};
const cel = (tile: number) => [tile, 0, 0];
/** A layer whose resting picture is `tile`, and the one exposure of its shot the tile after it. */
const layer = (tile: number) => ({
  held: cel(tile),
  aim: cel(tile),
  shot: [[cel(tile + 1)], [cel(tile + 1)]],
  poses: [cel(tile)],
});
const unseen = { held: null, aim: null, shot: [[null], [null]], poses: [null] };
const still = [[0, 0]];
const rests = [still, still];
const load = { ms: [1800], total: 1800, cells: [0] };
/** A gun that turns as it kicks: its own tiles are 0 and 1, the arm's 2 and 3, its flash 4. */
const gun = {
  ...layer(0),
  ...{ icon: '', icon64: '', zoom: 1, ms: [320], total: 320, turns: true, port: [still[0], still[0]] },
  ...{ kick: [rests, rests], bursts: [[[cel(4)]], [[cel(4)]]], reload: [load, load], hands: [layer(2)] },
};

const laid: unknown[] = [];
const sheet = { close() {} };
/** Notes each tile laid on the cel by its number, and each texel the strip puts out. */
const pen = {
  fillStyle: '',
  fillRect: (...box: number[]) => laid.push([pen.fillStyle, ...box]),
  drawImage: (from: unknown, tile: number) => void (from === sheet && laid.push(tile)),
  getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  putImageData() {},
  clearRect() {},
  scale() {},
  translate() {},
};

/** All that drawing `view` puts on the cel, in turn. */
async function painted(view: object, over: object, armory = arm) {
  const table = { Undertow: { sheet: '', at: Array.from({ length: 9 }, (_, i) => [i, 0, 1, 1]), views: [view] } };
  Object.assign(globalThis, {
    createImageBitmap: () => Promise.resolve(sheet),
    fetch: () => Promise.resolve(Response.json(table)),
    OffscreenCanvas: class {
      getContext = () => pen;
      transferToImageBitmap = () => sheet;
    },
  });
  await loadFirearms();
  selectView('Undertow', 1, armory.skin);
  await new Promise((done) => setImmediate(done));
  laid.length = 0;
  const state = { gun: 'Jovian', action: 'fire', age: 0.05, aim: 1, armory, ...over };
  drawFirearm(pen as unknown as OffscreenCanvasRenderingContext2D, state, 0, 'Fire', 0.05);
  return [...laid];
}

test("a turned gun's strip goes dark but for a texel the bake gave no colour, and the shot is drawn whole", async () => {
  const strip = [20821, 103, null, 20822, 40, 0x10203, 20823, 30, 0xffffff];
  const fluid = [
    [[], strip],
    [[], strip],
  ];
  const spent = ['#010203', 20822 % 192, Math.floor(20822 / 192), 1, 1];
  assert.deepEqual(await painted({ ...gun, fluid }, {}), [4, 1, spent, 3], 'the flash, the gun, its strip, the arm');
});

test('a handgun aimed through glass that hides it kicks with the glass', async () => {
  const strip = [0, 100, 0x10203];
  const fluid = [
    [strip, strip],
    [strip, strip],
  ];
  const hidden = { ...gun, ...unseen, hands: [unseen], optic: layer(5), fluid };
  assert.deepEqual(await painted(hidden, {}), [4, 6], "the flash, then the glass's own picture of the shot");
  assert.deepEqual(await painted(hidden, { steady: true }), [4, 5], 'with reduced motion it stays where it rests');
  assert.deepEqual(await painted({ ...hidden, optic: undefined }, {}), [4], 'and nothing else stands in for it');
});

test("what a skinned gun's strip puts out takes the skin, and a glass sight stays lit over it", async () => {
  const strip = [0, 40, 0x203040, 1, 30, 0xffffff];
  const view = { ...gun, optic: layer(5), fluid: [[strip], [strip]] };
  const held = { action: 'idle', aim: 0 };
  const quiet = { ...arm, shot: -1 };
  const paint = async (skin?: 'solar') => painted(view, held, skin ? { ...quiet, skin } : quiet);
  assert.deepEqual(await paint(), [0, ['#203040', 0, 0, 1, 1], 5, 2]);
  assert.deepEqual(await paint('solar'), [0, ['#513622', 0, 0, 1, 1], 5, 2]);
  assert.ok(!('filter' in pen), 'Safari has no filter on a canvas');
});

test('a primary reflects the room lamp on the gun before the glass and skin, without painting another sheet', async () => {
  const view = { ...gun, optic: layer(5) };
  const light = { action: 'idle', aim: 0, spill: [1, 0.4, 0.2] };
  assert.deepEqual(await painted(view, light, { ...arm, shot: -1 }), [0, ['#f63', 0, 0, 1, 1], 5, 2]);
  assert.deepEqual(await painted(view, { ...light, action: 'reload' }, { ...arm, shot: -1 }), [
    0,
    ['#f63', 0, 0, 1, 1],
    5,
    2,
  ]);
});
