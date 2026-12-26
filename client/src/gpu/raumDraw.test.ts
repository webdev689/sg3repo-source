import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync, gzipSync } from 'node:zlib';
import { ART, artAt } from '../platform/art.ts';
import { shipName, type City } from './raumData.ts';
import { carrierAtlas, raumDraw } from './raumDraw.ts';
import { approach, lens } from './raumPath.ts';
import { CLOUDS } from './raumShaders.ts';

const materials = { width: 1024, height: 1280 } as GPUTexture;
const atlas = () => ({ width: 1024, height: 512, data: new Uint8ClampedArray(1024 * 512 * 4) }) as ImageData;

test('Both carrier shots use the same fitted sheet, replacing only the carrier region on a registry change', () => {
  const uploads: unknown[] = [];
  const queue = {
    writeTexture(target: unknown, pixels: unknown, layout: unknown, size: unknown) {
      assert.deepEqual(target, { texture: materials, origin: [0, 768] });
      assert.deepEqual(layout, { bytesPerRow: 4096 });
      assert.deepEqual(size, { width: 1024, height: 512 });
      uploads.push(pixels);
    },
  };
  const rebakes: number[] = [];
  const fit = carrierAtlas(queue, materials, (sheet) => {
    assert.equal(sheet, materials);
    rebakes.push(uploads.length);
  });
  const commissioned = atlas();
  const pledged = atlas();
  for (const time of [3, 8, 12, 18]) {
    assert.ok(approach(time).hull);
    fit(commissioned);
  }
  fit(pledged);
  fit(pledged);
  fit(commissioned);
  assert.deepEqual(rebakes, [1, 2, 3]);
  assert.equal(uploads.length, 3);
  assert.equal(uploads[0], commissioned.data);
  assert.equal(uploads[1], pledged.data);
  assert.equal(uploads[2], commissioned.data);
});

test('An incompatible atlas cannot overwrite the city materials and a failed upload can retry', () => {
  const sheet = atlas();
  let attempts = 0;
  const queue = {
    writeTexture() {
      if (++attempts === 1) throw Error('Failed upload');
    },
  };
  let rebakes = 0;
  const rebake = () => rebakes++;
  const fit = carrierAtlas(queue, materials, rebake);
  assert.throws(() => fit({ ...sheet, height: 1024 }), /does not fit/);
  assert.throws(() => carrierAtlas(queue, { width: 1024, height: 1024 } as GPUTexture, rebake)(sheet), /does not fit/);
  assert.throws(() => fit(sheet), /Failed upload/);
  fit(sheet);
  fit(sheet);
  assert.equal(attempts, 2);
  assert.equal(rebakes, 1);
});

interface Drawn {
  readonly entry: string;
  readonly vertices: number;
}
interface Pass {
  readonly depth: GPURenderPassDepthStencilAttachment | undefined;
  readonly timed: boolean;
  readonly bound: unknown[];
  readonly draws: Drawn[];
}
/** The passes a frame of Sol Court makes of the GPU at `t`, its art one wall and plain sheets. */
async function court() {
  const { fetch: real } = globalThis;
  const wall = new Float32Array(36);
  wall.set([-3, 0, -9], 0);
  wall.set([3, 0, -9], 12);
  wall.set([0, 4, -9], 24);
  const names = ['glyph', 'fern.', 'mallow.', 'trailing.'].flatMap((kind) => [0, 1, 2, 3].map((i) => `${kind}${i}`));
  const text = Buffer.from(
    JSON.stringify({
      parts: [{ id: 'Wall', first: 0, count: 3, track: [], min: [-40, 0, -9], max: [40, 4, -9] }],
      tex: Object.fromEntries(names.map((name) => [name, [2, 2, 128, 128]])),
      ...{ lights: [], glows: [[[0, 3, -8], 1, [1, 1, 1], 1, null]], flora: [], movers: [], blocks: [], people: [] },
      cutData: { clips: [], periods: {}, aliases: {}, once: [], samples: '', poses: '' },
    }),
  );
  const head = Buffer.alloc(4 + Math.ceil(text.length / 4) * 4);
  head.writeUInt32LE(text.length);
  text.copy(head, 4);
  const scene = gzipSync(Buffer.concat([head, Buffer.from(wall.buffer)]));
  const sheet = (width: number, height: number) => ({ width, height, close: () => undefined });
  const pen = new Proxy({}, { get: (_pen, name) => () => (name === 'measureText' ? { width: 90 } : { data: [] }) });
  Object.assign(globalThis, {
    fetch: (url: string) => Promise.resolve(new Response(url === artAt('raum/scene') ? scene : 'picture')),
    createImageBitmap: () => Promise.resolve(sheet(2048, 2048)),
    OffscreenCanvas: class {
      getContext = () => pen;
      transferToImageBitmap = () => sheet(2048, 2048);
    },
  });
  const passes: Pass[] = [];
  const texture = ({ size, ...rest }: { size: number[]; sampleCount?: number }) => {
    const made = { width: size[0], height: size[1], depthOrArrayLayers: size[2] ?? 1, mipLevelCount: 1, ...rest };
    return { ...made, createView: () => made, destroy: () => undefined };
  };
  const device = {
    createShaderModule: () => ({}),
    createRenderPipelineAsync: (desc: GPURenderPipelineDescriptor) =>
      Promise.resolve({ desc, getBindGroupLayout: () => ({}) }),
    createTexture: texture,
    createBuffer: () => ({}),
    createSampler: () => ({}),
    createBindGroup: ({ entries }: { entries: { resource: unknown }[] }) => entries.map(({ resource }) => resource),
    queue: new Proxy({}, { get: () => () => undefined }),
    createCommandEncoder: () => ({
      copyTextureToTexture: () => undefined,
      finish: () => undefined,
      beginRenderPass({ depthStencilAttachment: depth, timestampWrites }: GPURenderPassDescriptor) {
        const pass: Pass = { depth, timed: !!timestampWrites, bound: [], draws: [] };
        passes.push(pass);
        let entry = '';
        return {
          setPipeline: ({ desc }: { desc: GPURenderPipelineDescriptor }) => {
            const blend = [...(desc.fragment?.targets ?? [])][0]?.blend;
            entry = (desc.fragment?.entryPoint ?? desc.vertex.entryPoint!) + (blend ? ' blended' : '');
          },
          setBindGroup: (_group: number, bound: unknown[]) => void pass.bound.splice(0, pass.bound.length, ...bound),
          setVertexBuffer: () => undefined,
          draw: (vertices: number) => pass.draws.push({ entry, vertices }),
          end: () => undefined,
        };
      },
    }),
  } as unknown as GPUDevice;
  try {
    const { draw } = await raumDraw(device, () => ({ querySet: {} as GPUQuerySet }));
    const screen = texture({ size: [768, 432] }) as unknown as GPUTexture;
    return (t: number) => {
      passes.length = 0;
      draw(screen, t, lens([0, 1.6, 0], 0, 0, 0, 1.1), -1, false, '', 0);
      return [...passes];
    };
  } finally {
    globalThis.fetch = real;
  }
}

test('Sol Court draws its city, then the sky past it, then what blends over both, and times every pass', async () => {
  const frame = await court();
  const passes = frame(70);
  assert.equal(passes.length, 3, 'the shadows of people, the court, the screen');
  assert.ok(passes.every(({ timed }) => timed));
  const order = passes[1]!.draws.map(({ entry }) => entry);
  const sky = order.indexOf('backdrop');
  assert.ok(sky > 0 && sky < order.length - 1);
  assert.ok(order.slice(0, sky).every((entry) => entry === 'colour'));
  assert.ok(order.slice(sky + 1).every((entry) => entry === 'colour blended'));
});

test("Sol Court keeps its scene's depth only while the way down through the clouds reads it", async () => {
  const frame = await court();
  const [from, until] = CLOUDS;
  for (const [t, kept] of [
    [from, false],
    [from + 0.01, true],
    [30, true],
    [until - 0.01, true],
    [until, false],
    [70, false],
  ] as const) {
    const [scene, screen] = frame(t).slice(-2) as [Pass, Pass];
    assert.equal(scene.depth!.depthStoreOp, kept ? 'store' : 'discard', `at ${t}`);
    const read = screen.bound.at(-1) as GPUTexture;
    assert.equal(read.sampleCount, 4);
    assert.equal(read === scene.depth!.view, kept, `at ${t}`);
    assert.equal(read.width, kept ? 768 : 1);
  }
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('The staged carrier is the commissioned Keel mesh and exclusively samples its fitted atlas', () => {
    const scene = gunzipSync(readFileSync(join(stage, ART['raum/scene'][0])));
    const length = scene.readUInt32LE();
    const { parts } = JSON.parse(scene.toString('utf8', 4, 4 + length)) as City;
    const start = 4 + Math.ceil(length / 4) * 4;
    const carrier = parts.find((part) => part.id === shipName);
    assert.ok(carrier);
    const tiles = readFileSync(join(stage, ART['raum/materials'][0]));
    assert.equal(tiles.readUInt32BE(16), materials.width);
    assert.equal(tiles.readUInt32BE(20), materials.height);
    type Group = { first: number; count: number; slot: string; tier: number };
    const { groups, atlas } = JSON.parse(readFileSync(join(stage, ART['mission/keel/hull-parts'][0]), 'utf8')) as {
      groups: Group[];
      atlas: { size: number[] };
    };
    assert.deepEqual(atlas.size, [1024, 512]);
    const hull = gunzipSync(readFileSync(join(stage, ART['mission/keel/hull'][0])));
    let index = 0;
    for (const group of groups) {
      if (group.slot !== 'fixed' && group.tier !== 1) continue;
      for (let i = 0; i < group.count; i++, index++) {
        const src = (group.first + i) * 20;
        const dst = start + (carrier.first + index) * 48;
        for (const offset of [0, 4, 8])
          assert.ok(Math.abs(scene.readFloatLE(dst + offset) - hull.readFloatLE(src + offset) * 19.5) < 0.00001);
        const hullU = hull.readUInt16LE(src + 12) / 65535;
        const hullV = hull.readUInt16LE(src + 14) / 65535;
        assert.ok(Math.abs(scene.readFloatLE(dst + 36) - hullU) < 1e-7);
        assert.ok(Math.abs(scene.readFloatLE(dst + 40) - (768 + 512 * hullV) / 1280) < 1e-7);
      }
    }
    assert.equal(index, carrier.count);
    for (const part of parts) {
      for (let i = 0; i < part.count; i++) {
        const material = scene.readFloatLE(start + (part.first + i) * 48 + 44);
        assert.equal(material === 21 || material === 22, part === carrier, part.id);
      }
    }
  });
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
