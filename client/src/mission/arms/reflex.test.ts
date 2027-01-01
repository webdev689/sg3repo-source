import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ArmoryState } from '../../platform/armory.ts';
import { active, loadFirearms, selectView } from './firearmAtlas.ts';
import { drawFirearm, scopeGlass } from './firearms.ts';
import type { SightOptions } from './sights.ts';

// Use the mission's loader and its mapping from fitting numbers to views (including Rouge's reordered glass).
function fixture(turns: boolean, sights: number[]) {
  const layer = (tile: number) => {
    const cel = [tile, 74, 32];
    return { held: cel, aim: cel, shot: [[cel], [cel]], poses: [cel] };
  };
  const load = { ms: [1500], total: 1500, cells: [0] };
  const pair = [[[0, 0]], [turns ? [-3, -8] : [1, -3]]];
  const views = sights.map((zoom, i) => ({
    ...layer(0),
    turns,
    zoom,
    glass: zoom > 2 ? [44, 44, 44] : undefined,
    icon: '',
    icon64: '',
    ms: [140],
    total: 140,
    optic: turns || i ? { ...layer(i + 2), aim: [i + 6, 74, 32] } : undefined,
    hands: [layer(1)],
    kick: [pair, pair],
    bursts: [[[null]], [[null]]],
    reload: [load, load],
  }));
  // Only the aimed fittings have a full window. Held tiles stay narrow to isolate selection.
  return { sheet: '', at: Array.from({ length: 10 }, (_, i) => [i, 0, i < 6 ? 2 : 44, 76]), views };
}

test('the live ADS sight follows recoil and replaces the embedded optic only while aimed', async (t) => {
  const table = { Rouge: fixture(false, [1, 2, 2.25, 1]), Marshal: fixture(true, [1, 1, 2]) };
  const sheet = { close() {} };
  const layers: number[] = [];
  const pen = {
    drawImage(from: unknown, x: number) {
      if (from === sheet) layers.push(x);
    },
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4).fill(22),
    }),
    putImageData() {},
    clearRect() {},
  };
  const originals = Object.entries({
    createImageBitmap: () => Promise.resolve(sheet),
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
  const transforms: number[][] = [],
    offsets: number[][] = [],
    radii: number[] = [],
    scales: number[] = [],
    lines: number[][] = [];
  const colours: string[] = [];
  const painted: unknown[] = [];
  const ctx = {
    save() {},
    restore() {},
    scale(x: number) {
      scales.push(x);
    },
    translate(x: number, y: number) {
      offsets.push([x, y]);
    },
    drawImage(from: unknown) {
      painted.push(from);
    },
    transform(...matrix: number[]) {
      transforms.push(matrix);
    },
    beginPath() {},
    moveTo(x: number, y: number) {
      lines.push([x, y]);
    },
    lineTo() {},
    arc(_x: number, _y: number, r: number) {
      radii.push(r);
    },
    closePath() {},
    stroke() {},
    fill() {},
    set strokeStyle(value: string) {
      colours.push(value);
    },
    set fillStyle(value: string) {
      colours.push(value);
    },
  } as unknown as OffscreenCanvasRenderingContext2D;
  for (const weapon of ['Rouge', 'Marshal']) {
    const turns = weapon === 'Marshal';
    const foundry = turns ? 'Dorset' : 'Crimson';
    selectView(weapon, 0);
    await new Promise((resolve) => setImmediate(resolve));
    function draw(sight: number, action = 'idle', aim = 1, steady = false, options?: SightOptions, power?: number) {
      offsets.length = 0;
      painted.length =
        transforms.length =
        radii.length =
        scales.length =
        colours.length =
        lines.length =
        layers.length =
          0;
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
      drawFirearm(
        ctx,
        { gun: foundry, aim, action, armory, steady, ...(power !== undefined && { power }) },
        0,
        'Idle',
        0,
        options,
      );
      return armory;
    }
    const home = [96, turns ? 62 : 54];
    for (const sight of turns ? [0, 1, 2] : [0, 1, 2, 3]) {
      draw(sight);
      assert.deepEqual(layers, [0, 1]);
      assert.equal(transforms.length, 1);
      assert.deepEqual(transforms[0]!.slice(4), home);
      assert.ok(colours.length > 0);
      if (sight) {
        const v = selectView(weapon, weapon === 'Rouge' ? [0, 3, 1, 2][sight]! : sight)!;
        const plate = active!.optics.get(v)!;
        assert.ok(plate);
        assert.deepEqual(painted.slice(-2), [plate.frame, plate.glass]);
        assert.deepEqual([plate.x, plate.y], [-22, turns ? -30 : -22]);
        assert.ok(colours.includes('#fffce7'), 'illuminated core');
        assert.ok(
          lines.some(([x, y]) => x === -0.32 && y === -0.32),
          'core sits on the aim ray',
        );
      }
      draw(sight, 'fire');
      const [a, b, , , x, y] = transforms[0]!;
      if (turns) assert.ok(a! > 1 && b! < 0 && x! < 96 && y! < 62, 'handgun tilts with the slide');
      else assert.deepEqual([a, b, x, y], [1, 0, 97, 51]);
      const arm = draw(sight, 'fire', 1, false, undefined, 0.8);
      const scale = scales[1]!;
      assert.ok(scale > 1);
      for (const i of [0, 1]) assert.ok(Math.abs(transforms[0]![4 + i]! * scale + offsets[1]![i]! - home[i]!) < 1e-8);
      if (weapon === 'Rouge' && sight === 3) {
        for (const height of [432, 502, 768]) {
          const rest = scopeGlass(foundry, arm, height, 1)!;
          const firing = scopeGlass(foundry, arm, height, 1, 0.8)!;
          for (const i of [0, 1, 2]) assert.ok(Math.abs(firing[i]! - rest[i]! * scale) < 1e-8);
          assert.equal(rest[3], firing[3]);
        }
      }
      draw(sight, 'fire', 1, true);
      assert.deepEqual(transforms[0]!.slice(4), home);
      draw(sight, 'idle', 1, false, { mark: 'ring', colour: '#ffe244', size: 1.25 });
      assert.ok(colours.includes('#ffe244') && radii.includes(3.55));
      assert.equal(scales.at(-1), 1.25);
      assert.deepEqual(transforms[0]!.slice(4), home);
    }
    for (const action of ['idle', 'fire', 'reload']) {
      draw(1, action, action === 'reload' ? 1 : 0);
      assert.deepEqual(layers, [0, turns ? 3 : 5, 1]);
      assert.equal(transforms.length, 0);
      assert.equal(colours.length, 0);
    }
  }
});
