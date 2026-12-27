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

test("a turned gun's strip goes dark but for a texel the bake gave no colour, and the shot is drawn whole", async (context) => {
  const cel = [0, 0, 0];
  const layer = { held: cel, aim: cel, shot: [[cel], [cel]], poses: [cel] };
  const load = { ms: [1800], total: 1800, cells: [0] };
  const still = [[0, 0]];
  const strip = [20821, 103, null, 20822, 40, 0x10203, 20823, 30, 0xffffff];
  const view = {
    ...layer,
    ...{ icon: '', icon64: '', zoom: 1, ms: [320], total: 320, turns: true, port: [still[0], still[0]] },
    ...{
      kick: [
        [still, still],
        [still, still],
      ],
      bursts: [[[cel]], [[cel]]],
      reload: [load, load],
      hands: [layer],
    },
    fluid: [
      [strip, strip],
      [strip, strip],
    ],
  };
  const filled: unknown[] = [];
  let over = 0;
  const pen = {
    fillStyle: '',
    fillRect: (...box: number[]) => filled.push([pen.fillStyle, ...box]),
    drawImage: () => void over++,
    clearRect() {},
    scale() {},
    translate() {},
  };
  const kept = Object.entries({
    createImageBitmap: () => Promise.resolve({ close() {} }),
    OffscreenCanvas: class {
      getContext = () => pen;
    },
  }).map(([name, value]) => {
    const own = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    return () => (own ? Object.defineProperty(globalThis, name, own) : Reflect.deleteProperty(globalThis, name));
  });
  context.after(() => kept.forEach((back) => back()));
  const table = { Undertow: { sheet: '', at: [[0, 0, 1, 1]], views: [view] } };
  context.mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json(table)));
  await loadFirearms();
  selectView('Undertow', 1);
  await new Promise((done) => setImmediate(done));
  const state = { gun: 'Jovian', action: 'fire', age: 0.05, aim: 1, armory: arm };
  drawFirearm(pen as unknown as OffscreenCanvasRenderingContext2D, state, 0, 'Fire', 0.05);
  assert.deepEqual(filled, [['#010203', 20822 % 192, Math.floor(20822 / 192), 1, 1]]);
  assert.equal(over, 4, 'the burst, the gun, the hand, and the whole of it over the scene');
});
