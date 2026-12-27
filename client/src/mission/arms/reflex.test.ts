import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ArmoryState } from '../../platform/armory.ts';
import { loadFirearms, selectView } from './firearmAtlas.ts';
import { drawFirearm } from './firearms.ts';

// Leave the actual loader, sight selection, motion, layer order and post drawing in the path.
function fixture(turns: boolean, sights: number[]) {
  const cel = [0, 74, 32];
  const layer = { held: cel, aim: cel, shot: [[cel], [cel]], poses: [cel] };
  const load = { ms: [1500], total: 1500, cells: [0] };
  const pair = [[[0, 0]], [turns ? [-3, -8] : [1, -3]]];
  const views = sights.map((zoom) => ({
    ...layer,
    turns,
    zoom,
    icon: '',
    icon64: '',
    ms: [140],
    total: 140,
    optic: layer,
    hands: [layer],
    kick: [pair, pair],
    bursts: [[[null]], [[null]]],
    reload: [load, load],
  }));
  return { sheet: '', at: [[0, 0, 48, 56]], views };
}

test('only the fitted 1× sight draws posts, following both kinds of kick and retaining translucent glass', async (t) => {
  const table = { Rouge: fixture(false, [1, 2, 2.25, 1]), Marshal: fixture(true, [1, 1, 2]) };
  let reads = 0;
  const strokes: number[][] = [];
  const positions: number[][] = [];
  const calls: string[] = [];
  const pen = {
    getImageData() {
      const turned = ++reads === 4;
      const data = new Uint8ClampedArray(12 * 12 * 4);
      for (let i = 0; i < data.length; i += 4) data.set([94, 33, 51, 22], i);
      for (const y of turned ? [2, 3, 4] : [5, 6])
        for (const x of turned ? [4, 5, 6] : [5, 6]) data.set([198, 57, 61, 255], 4 * (y * 12 + x));
      return { data, width: 12, height: 12 };
    },
    putImageData({ data }: ImageData) {
      for (let i = 0; i < data.length; i += 4) assert.deepEqual([...data.slice(i, i + 4)], [94, 33, 51, 22]);
    },
    drawImage() {},
    clearRect() {},
  };
  const originals = Object.entries({
    createImageBitmap: () => Promise.resolve({ close() {} }),
    OffscreenCanvas: class {
      getContext = () => pen;
    },
  }).map(([name, value]) => {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    return () => (old ? Object.defineProperty(globalThis, name, old) : Reflect.deleteProperty(globalThis, name));
  });
  t.after(() => originals.forEach((restore) => restore()));
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json(table)));
  await loadFirearms();
  const ctx = {
    save() {},
    restore() {},
    scale() {},
    translate: (x: number, y: number) => positions.push([x, y]),
    drawImage: () => calls.push('gun'),
    beginPath() {},
    moveTo: (x: number, y: number) => strokes.push([x, y]),
    lineTo: (x: number, y: number) => strokes.push([x, y]),
    stroke: () => calls.push('posts'),
  } as unknown as OffscreenCanvasRenderingContext2D;
  for (const weapon of ['Rouge', 'Marshal']) {
    const turns = weapon === 'Marshal';
    const foundry = turns ? 'Dorset' : 'Crimson';
    selectView(weapon, 0);
    await new Promise((resolve) => setImmediate(resolve));
    function draw(sight: number, action = 'idle', aim = 1, steady = false) {
      calls.length = strokes.length = positions.length = 0;
      const armory: ArmoryState = {
        weapon,
        foundry,
        variant: turns ? 8 : 4,
        tuning: {},
        sight,
        shot: action === 'fire' ? 0.02 : -1,
        interval: 0.5,
        reload: 1.5,
        rounds: 5,
        mag: 6,
        commit: 1,
        loadedRounds: 6,
        reserve: 24,
        heat: 0,
        pressure: 1,
        damage: 75,
        rpm: 120,
        range: 30,
        capacity: 60,
      };
      drawFirearm(ctx, { gun: foundry, aim, action, armory, steady }, 0, 'Idle', 0);
    }
    draw(1);
    assert.deepEqual(calls, ['gun', 'posts', 'posts']);
    assert.deepEqual(positions.at(-1), [96, turns ? 62 : 54]);
    assert.deepEqual(strokes, [
      [-10, 0],
      [-4, 0],
      [4, 0],
      [10, 0],
      [0, 4],
      [0, 7.5],
    ]);
    draw(1, 'fire');
    assert.deepEqual(positions.at(-1), turns ? [92.5, 51.5] : [97, 51]);
    draw(1, 'fire', 1, true);
    assert.deepEqual(positions.at(-1), [96, turns ? 62 : 54]);
    for (const sight of [0, 2, 3, 9]) {
      draw(sight);
      assert.deepEqual(calls, ['gun']);
    }
    draw(1, 'idle', 0);
    assert.deepEqual(calls, ['gun']);
    draw(1, 'reload');
    assert.deepEqual(calls, ['gun']);
  }
  assert.equal(reads, 4, 'only the two aimed cels per gun are sampled, once on decode');
});
