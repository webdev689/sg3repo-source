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
const ink: unknown[] = [];
const isolated: number[][] = [];
const sheet = { close() {} };
/** Notes each tile laid on the cel by its number, and each texel the strip puts out. */
const pen = {
  fillStyle: '',
  strokeStyle: '',
  globalCompositeOperation: 'source-over',
  fillRect: (...box: number[]) => laid.push([pen.fillStyle, ...box]),
  drawImage(from: unknown, tile: number, ...box: number[]) {
    if (from === sheet) laid.push(tile);
    if (this.globalCompositeOperation === 'copy' || (from !== sheet && box.length === 7)) isolated.push([tile, ...box]);
  },
  getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(22) }),
  createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  putImageData() {},
  clearRect() {},
  scale() {},
  translate() {},
  transform(a: number, b: number, _c: number, _d: number, x: number, y: number) {
    laid.push(['sight', a, b, x, y]);
  },
  save() {},
  restore() {},
  beginPath() {},
  closePath() {},
  moveTo(x: number, y: number) {
    ink.push(x, y);
  },
  lineTo(x: number, y: number) {
    ink.push(x, y);
  },
  stroke() {
    ink.push(pen.strokeStyle);
  },
  fill() {
    ink.push(pen.fillStyle);
  },
  arc() {},
};

/** All that drawing `view` puts on the cel, in turn. */
async function painted(view: object, over: object, armory = arm, hand = 0) {
  const at = Array.from({ length: 9 }, (_, i) => [i, 0, i === 8 ? 48 : 1, 108]);
  const table = { [armory.weapon]: { sheet: '', at, views: armory.sight ? [gun, view] : [view] } };
  Object.assign(globalThis, {
    createImageBitmap: () => Promise.resolve(sheet),
    fetch: () => Promise.resolve(Response.json(table)),
    OffscreenCanvas: class {
      width: number;
      height: number;
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
      }
      getContext = () => Object.assign(pen, { canvas: this });
      transferToImageBitmap = () => sheet;
    },
  });
  await loadFirearms();
  selectView(armory.weapon, armory.sight, armory.skin);
  await new Promise((done) => setImmediate(done));
  laid.length = ink.length = isolated.length = 0;
  const state = { gun: 'Jovian', action: 'fire', age: 0.05, aim: 1, armory, ...over };
  drawFirearm(pen as unknown as OffscreenCanvasRenderingContext2D, state, hand, 'Fire', 0.05);
  return [...laid];
}

test('Warden keeps its live charge indication without painting spent texels above the new iron mount', async () => {
  const strip = [64 * 192 + 96, 50, 0x010203, 82 * 192 + 96, 50, 0x040506];
  const view = { ...gun, turns: false, fluid: [[strip], [strip]] };
  const warden = { ...arm, weapon: 'Warden', sight: 0, variant: 6, shot: -1 };
  const draw = async (rounds: number) => {
    const layers = await painted(view, { action: 'idle' }, { ...warden, rounds });
    const sight = layers.findIndex((item) => Array.isArray(item) && item[0] === 'sight');
    assert.deepEqual(layers.slice(0, sight), [0, 2], 'only receiver and hand below the sight');
    return [...ink, ...layers.slice(sight)];
  };
  assert.notDeepEqual(await draw(0), await draw(6), 'the procedural gauge changes with the magazine');
  assert.deepEqual(await painted(view, { action: 'idle', aim: 0 }, { ...warden, rounds: 0 }), [
    0,
    ['#010203', 96, 64, 1, 1],
    ['#040506', 96, 82, 1, 1],
    2,
  ]);
});

test("a turned gun's strip goes dark but for a texel the bake gave no colour, and the shot is drawn whole", async () => {
  const strip = [20821, 103, null, 20822, 40, 0x10203, 20823, 30, 0xffffff];
  const fluid = [
    [[], strip],
    [[], strip],
  ];
  const spent = ['#010203', 20822 % 192, Math.floor(20822 / 192), 1, 1];
  const frames = await painted({ ...gun, fluid }, {});
  assert.deepEqual(frames.slice(0, -1), [4, 1, spent, 3], 'the flash, the gun, its strip, the arm');
  assert.equal((frames.at(-1) as unknown[])[0], 'sight');
});

test('a handgun aimed through glass that hides it kicks with the glass', async () => {
  const strip = [0, 100, 0x10203];
  const fluid = [
    [strip, strip],
    [strip, strip],
  ];
  const hidden = { ...gun, ...unseen, hands: [unseen], optic: layer(5), fluid };
  const fired = await painted(hidden, {});
  assert.equal(fired.length, 2, 'flash and sight alone');
  assert.equal(fired[0], 4);
  const [name, a, b, x, y] = fired[1] as [string, number, number, number, number];
  assert.equal(name, 'sight');
  assert.ok(a > 1 && b < 0 && x < 96 && y < 62);
  assert.deepEqual(await painted(hidden, { steady: true }), [4, ['sight', 1, 0, 96, 62]]);
  assert.deepEqual(await painted({ ...hidden, optic: undefined }, {}), fired, 'no baked layer needed');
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
  assert.deepEqual(await painted(view, light, { ...arm, shot: -1 }), [0, ['#f63', 0, 0, 1, 108], 5, 2]);
  assert.deepEqual(await painted(view, { ...light, action: 'reload' }, { ...arm, shot: -1 }), [
    0,
    ['#f63', 0, 0, 1, 108],
    5,
    2,
  ]);
});

test('the lamp and the shade on a gun reach the metal of its sight, and never its mark or its lights', async () => {
  const view = { ...gun, optic: { ...layer(5), aim: [8, 72, 0] } };
  const inks = async (over: object) => {
    const layers = await painted(view, { action: 'idle', ...over }, { ...arm, shot: -1 });
    // Room light is now applied to the separated housing with source-atop.
    const coats = layers.filter((item) => Array.isArray(item) && item[3] === 96 && item[4] === 216);
    return { coats, mark: ink.filter((one) => typeof one === 'string') };
  };
  const dry = { wet: 0, grit: 0, frost: 0, iron: 0, drift: 0, flash: 0, slight: false };
  const plain = await inks({});
  assert.ok(plain.mark.includes('#ff654b') && plain.mark.includes('#fffce7'));
  assert.deepEqual(plain.coats, []);
  for (const over of [{ spill: [1, 0.4, 0.2] }, { finish: { ...dry, shade: 0.46 } }]) {
    const lit = await inks(over);
    assert.equal(lit.coats.length, 1);
    assert.deepEqual(lit.mark, plain.mark);
  }
  assert.deepEqual(await inks({ finish: { ...dry, shade: 0 } }), plain, 'daylight leaves the approved metal alone');
});

test('room shade and reflected light stay inside a moving hand over the receiver and glass', async () => {
  const hand = { ...layer(2), poses: [[2, 34, 7]] };
  const view = { ...gun, optic: layer(5), hands: [hand] };
  const held = { action: 'reload', aim: 0 };
  const dry = { wet: 0, grit: 0, frost: 0, iron: 0, drift: 0, flash: 0, slight: false };
  const idle = { ...arm, shot: -1 };
  const shade = { finish: { ...dry, shade: 0.38 } };
  const spill = [1, 0.4, 0.2];
  for (const light of [shade, { ...shade, spill }, { finish: { ...dry, shade: 0 }, spill }]) {
    const layers = await painted(view, { ...held, ...light }, idle);
    assert.deepEqual(isolated, [
      [2, 0, 1, 108, 0, 0, 1, 108],
      [0, 0, 1, 108, 34, 7, 1, 108],
    ]);
    assert.ok(layers.indexOf(5) < layers.indexOf(2));
    if ('spill' in light) assert.deepEqual(layers.at(-1), ['#f63', 0, 74, 1, 34]);
    else assert.deepEqual(layers.at(-1), ['#101b2a', 0, 0, 1, 108]);
  }
  assert.deepEqual(await painted(view, held, idle), [0, 5, 2]);
  assert.deepEqual(isolated, []);
  const steel = { ...unseen, poses: [[8, 34, 7]] };
  const metal = { ...view, hands: [...Array<unknown>(6).fill(hand), steel] };
  const lit = await painted(metal, { ...held, ...shade, spill }, idle, 6);
  assert.deepEqual(isolated, [
    [0, 0, 96, 216, 0, 0, 96, 216],
    [0, 0, 96, 216, 34, 7, 48, 108],
  ]);
  assert.deepEqual(lit.at(-1), ['#f63', 0, 148, 96, 68]);
});
