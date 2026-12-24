import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Camera, G } from './g.ts';
import { renderer } from './renderer.ts';
import { AT, FRAME_FLOATS } from './frameUniform.ts';
import { WORLD_SHADER } from './shader.ts';

/** A buffer, texture or pipeline the fake GPU made, and what was done with it. */
interface Buffer {
  readonly size: number;
  readonly data: Float32Array;
  destroyed: boolean;
}
interface Texture {
  readonly width: number;
  readonly height: number;
  readonly mipLevelCount: number;
  destroyed: boolean;
}
interface Pipeline {
  readonly desc: GPURenderPipelineDescriptor;
  readonly mode: number;
}
/** One thing a pass was asked to do. */
type Step =
  | { readonly pipeline: number }
  | { readonly group: number; readonly picture: unknown }
  | { readonly vertices: Buffer }
  | { readonly poses: Buffer }
  | { readonly instances: number; readonly start: number; readonly count: number }
  | { readonly draw: number; readonly first: number };

/** The frame's uniform, among the buffers `gpu` was asked for: the strikes make theirs first. */
const frameOf = (gpu: ReturnType<typeof recordingDevice>) => gpu.buffers.find(({ size }) => size === FRAME_FLOATS * 4);
/** A GPU that records what is asked of it: pipelines, buffers and their contents, textures, uploads, each frame pass's
 *  steps, the level each smaller-copy pass draws, samplers, and what each submit sent, in order. A bind group keeps
 *  the picture its texture last showed. */
function recordingDevice() {
  const pipelines: Pipeline[] = [],
    buffers: Buffer[] = [],
    textures: Texture[] = [],
    writes: [Buffer, number][] = [],
    uploads: [unknown, Texture][] = [],
    passes: Step[][] = [],
    drawnInto: GPURenderPassColorAttachment[] = [],
    copies: [Texture, number][] = [],
    samplers: GPUSamplerDescriptor[] = [],
    submitted: string[][] = [];
  let encoders = 0;
  const shows = new Map<Texture, unknown>();
  const device = {
    createShaderModule: () => ({}),
    createBindGroupLayout: () => ({}),
    createPipelineLayout: () => ({}),
    createRenderPipelineAsync: (desc: GPURenderPipelineDescriptor) => {
      const pipeline = { desc, mode: Number(desc.fragment?.constants?.['mode']), getBindGroupLayout: () => ({}) };
      pipelines.push(pipeline);
      return Promise.resolve(pipeline);
    },
    createBuffer: ({ size }: { size: number }) => {
      const buffer = { size, data: new Float32Array(size / 4), destroyed: false, destroy: () => undefined };
      buffer.destroy = () => void (buffer.destroyed = true);
      buffers.push(buffer);
      return buffer;
    },
    createTexture: ({ size, mipLevelCount = 1 }: { size: [number, number]; mipLevelCount?: number }) => {
      const texture = {
        width: size[0],
        height: size[1],
        depthOrArrayLayers: 1,
        mipLevelCount,
        destroyed: false,
        destroy: () => undefined,
      };
      texture.destroy = () => void (texture.destroyed = true);
      textures.push(texture);
      return Object.assign(texture, {
        createView: (view?: GPUTextureViewDescriptor) => ({ texture, level: view?.baseMipLevel ?? 0 }),
      });
    },
    createSampler: (desc: GPUSamplerDescriptor = {}) => (samplers.push(desc), desc),
    createBindGroup: ({ entries }: { entries: { resource: unknown }[] }) => ({ entries }),
    queue: {
      writeBuffer: (buffer: Buffer, offset: number, data: Float32Array, from = 0, count = data.length - from) => {
        buffer.data.set(data.subarray(from, from + count), offset / 4);
        writes.push([buffer, count]);
      },
      copyExternalImageToTexture: (from: { source: unknown }, to: { texture: Texture }) => {
        uploads.push([from.source, to.texture]);
        shows.set(to.texture, from.source);
      },
      submit: (sent: { name: string }[]) => void submitted.push(sent.map(({ name }) => name)),
    },
    createCommandEncoder: () => ({
      name: 'encoder ' + encoders++,
      beginRenderPass: (desc: GPURenderPassDescriptor) => {
        const steps: Step[] = [];
        // The frame's pass has depth; a smaller copy's draws into one level of a picture's texture.
        if (desc.depthStencilAttachment) {
          passes.push(steps);
          drawnInto.push([...desc.colorAttachments][0]!);
        } else {
          const { texture, level } = [...desc.colorAttachments][0]?.view as unknown as {
            texture: Texture;
            level: number;
          };
          copies.push([texture, level]);
        }
        return {
          setPipeline: (pipeline: Pipeline) => steps.push({ pipeline: pipeline.mode }),
          setBindGroup: (group: number, bound: { entries?: { resource: { texture?: Texture } }[] }) => {
            const texture = bound.entries?.[0]?.resource.texture;
            if (group === 1) steps.push({ group, picture: texture ? shows.get(texture) : undefined });
          },
          setVertexBuffer: (slot: number, vertices: Buffer) =>
            steps.push(slot === 1 ? { poses: vertices } : { vertices }),
          draw: (count: number, instances = 1, first = 0, start?: number) =>
            steps.push(start === undefined ? { draw: count, first } : { count, instances, start }),
          end: () => undefined,
        };
      },
      finish() {
        return { name: this.name };
      },
    }),
  };
  const gpu = device as unknown as GPUDevice;
  return { device: gpu, pipelines, buffers, textures, uploads, writes, passes, drawnInto, copies, samplers, submitted };
}

/** The screen the world is drawn into. */
const screen = { width: 768, height: 432, format: 'bgra8unorm', createView: () => 'screen' } as unknown as GPUTexture;

/** A picture of `width` by `height`. */
const picture = (name: string, width = 4, height = 4) => ({ name, width, height }) as unknown as OffscreenCanvas;

const CAM: Camera = { x: 0, y: 1.6, z: -5, yaw: 0, pitch: 0, fov: 1.04 };

async function made() {
  const gpu = recordingDevice();
  const g: G = await renderer(gpu.device, () => screen);
  // The uniform buffer is the first buffer made.
  const frame = () => frameOf(gpu)?.data ?? new Float32Array(0);
  return { ...gpu, g, frame };
}

test('the sky skips depth, shapes, sprites and models write it, glow adds without writes', async () => {
  const { pipelines } = await made();
  const states = pipelines
    .filter(({ desc }) => !desc.label)
    .map(({ mode, desc }) => [
      mode,
      desc.depthStencil?.depthCompare,
      desc.depthStencil?.depthWriteEnabled,
      [...(desc.fragment?.targets ?? [])].some((target) => target?.blend),
      desc.primitive?.cullMode,
    ]);
  assert.deepEqual(states, [
    [4, 'always', false, false, 'none'],
    [0, 'greater-equal', true, false, 'none'],
    [1, 'greater-equal', true, false, 'none'],
    [2, 'greater-equal', true, false, 'none'],
    [5, 'greater-equal', false, true, 'none'],
    [6, 'greater-equal', true, false, 'none'],
    [3, 'greater-equal', false, true, 'none'],
  ]);
  const part = pipelines.find(({ mode }) => mode === 6)!.desc.vertex;
  assert.equal(part.entryPoint, 'model_vertex');
  const [, posing] = [...part.buffers!];
  assert.equal(posing!.stepMode, 'instance');
  assert.equal(posing!.arrayStride, 60);
  assert.deepEqual(
    [...posing!.attributes].map(({ offset }) => offset),
    [0, 12, 24, 36, 48],
  );
  assert.equal(pipelines[0]?.desc.vertex.entryPoint, 'sky_corner');
  assert.deepEqual(pipelines[4]?.desc.fragment?.targets, [
    {
      format: 'bgra8unorm',
      blend: { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } },
    },
  ]);
});

test("edges are smoothed: every colour pipeline takes four samples a pixel, which the frame's pass averages into its target", async () => {
  const { g, pipelines, drawnInto } = await made();
  g.begin(CAM, false);
  g.box(0, 0, -6, 1, 1, 1, '#808080');
  g.end();
  const world = pipelines.filter(({ desc }) => !desc.label);
  assert.deepEqual(
    world.map(({ desc }) => desc.multisample?.count),
    [4, 4, 4, 4, 4, 4, 4],
  );
  assert.equal(drawnInto[0]?.resolveTarget, 'screen');
  assert.notEqual(drawnInto[0]?.view, 'screen');
  assert.equal(drawnInto[0]?.storeOp, 'discard');
});

test('a scope draws the world into a picture of its own, then once across the screen; no scope costs nothing', async () => {
  const gpu = recordingDevice();
  let view = screen;
  const g = await renderer(gpu.device, () => view);
  const paint = (glass?: Camera['glass']) => {
    g.begin({ ...CAM, ...(glass && { glass }) }, false);
    g.end();
    return gpu.drawnInto.at(-1)!.resolveTarget as unknown as string | { texture: Texture };
  };
  assert.equal(paint(), 'screen');
  // The bodies' shadow map, the frame's two and the blank one.
  assert.deepEqual([gpu.textures.length, gpu.buffers.length, gpu.copies.length], [4, 1, 0]);
  const scoped = paint([188, 188, 188, 14]);
  assert.ok(typeof scoped === 'object');
  const { texture } = scoped;
  assert.deepEqual([texture.width, texture.height], [768, 432]);
  // Its three smaller copies, then the screen.
  assert.deepEqual(gpu.copies, [
    [texture, 1],
    [texture, 2],
    [texture, 3],
    [undefined, undefined],
  ]);
  assert.deepEqual([...gpu.buffers.at(-1)!.data], [188, 188, 188, 14]);
  assert.deepEqual(paint([188, 188, 188, 7]), scoped, 'one picture for every frame of the aim');
  view = { ...screen, width: 1032 };
  const wide = paint([188, 188, 188, 14]);
  assert.ok(texture.destroyed);
  assert.equal(typeof wide === 'object' && wide.texture.width, 1032);
  assert.equal(paint(), 'screen');
});

test('poses from cached and moving models share one upload, one mesh draw per part, and one atlas', async () => {
  const { g, passes, uploads, writes, copies, submitted } = await made();
  const texture = picture('panther');
  const hull = { texture, vertices: new Float32Array(24).fill(1) };
  const mount = { texture, vertices: new Float32Array(48).fill(2) };
  const pose = (mesh: typeof hull, x: number) =>
    g.model(mesh, [0, 0, 1], [0, 1, 0], [-1, 0, 0], [x, 0, -149], [1, 0.5, 0.25]);
  const paint = (x: number) => {
    g.begin(CAM, true);
    g.cache('standing', () => pose(hull, 10));
    pose(mount, x);
    pose(hull, x);
    pose(hull, -x);
    g.glow(0, 1, -149, 1, '#ffbb77');
    g.end();
  };
  paint(4);
  assert.deepEqual(
    copies.map(([, level]) => level),
    [1, 2],
  );
  assert.ok(copies.every(([atlas]) => atlas === uploads[0]![1]));
  assert.equal(submitted[0]?.length, 2);
  const steps = passes[0]!;
  assert.deepEqual(
    steps.filter((s) => 'pipeline' in s).map((s) => s.pipeline),
    [4, 6, 5],
  );
  assert.deepEqual(
    steps.filter((s) => 'instances' in s),
    [
      { count: 3, instances: 3, start: 0 },
      { count: 6, instances: 1, start: 3 },
    ],
  );
  const poses = steps.find((s) => 'poses' in s)!.poses;
  assert.deepEqual([...poses.data.slice(0, 15)], [0, 0, 1, 0, 1, 0, -1, 0, 0, 10, 0, -149, 1, 0.5, 0.25]);
  const xs = () => [0, 1, 2, 3].map((i) => poses.data[15 * i + 9]);
  assert.deepEqual(xs(), [10, 4, -4, 4]);
  paint(9);
  assert.equal(copies.length, 2);
  assert.equal(submitted[1]?.length, 1);
  assert.deepEqual(xs(), [10, 9, -9, 9]);
  assert.equal(uploads.length, 1);
  assert.equal(writes.filter(([buffer]) => buffer === poses).length, 2);
  for (const mesh of [hull, mount]) {
    const part = steps.find((s) => 'vertices' in s && s.vertices.data[0] === mesh.vertices[0]);
    assert.ok(part && 'vertices' in part);
    assert.deepEqual(part.vertices.data, mesh.vertices);
    assert.equal(writes.filter(([buffer]) => buffer === part.vertices).length, 1);
  }
});

test('a growing formation replaces only its poses and releases hidden mesh buffers along with their textures', async () => {
  const { g, passes, uploads, writes } = await made();
  const mesh = { texture: picture('wheel'), vertices: new Float32Array(24) };
  const paint = (n: number) => {
    g.begin(CAM, true);
    for (let i = 0; i < n; i++) g.model(mesh, [1, 0, 0], [0, 1, 0], [0, 0, 1], [i, 0, -20], [1, 1, 1]);
    g.end();
    return passes.at(-1)!;
  };
  const a = paint(1);
  const b = paint(12);
  const part = a.find((s) => 'vertices' in s)!.vertices;
  const old = a.find((s) => 'poses' in s)!.poses;
  const current = b.find((s) => 'poses' in s)!.poses;
  assert.ok(old.destroyed);
  assert.equal(part, b.find((s) => 'vertices' in s)!.vertices);
  assert.deepEqual(
    b.find((s) => 'instances' in s),
    { count: 3, instances: 12, start: 0 },
  );
  paint(2);
  assert.deepEqual(
    writes.filter(([buffer]) => buffer === current).map(([, size]) => size),
    [180, 30],
  );
  for (let i = 0; i < 1200; i++) paint(0);
  assert.ok(!passes.at(-1)!.some((s) => 'instances' in s));
  assert.ok(part.destroyed);
  assert.ok(current.destroyed);
  assert.ok(uploads[0]![1].destroyed);
  const visible = paint(1);
  assert.notEqual(visible.find((s) => 'vertices' in s)!.vertices, part);
  assert.equal(uploads.length, 2);
});

test('turning away culls all model traffic, including cached poses, and turning back restores just the visible parts', async () => {
  const { g, passes, buffers, uploads, writes } = await made();
  const mesh = { texture: picture('barrel'), vertices: new Float32Array(24) };
  // The third column points down -X so a 2m barrel can enter from outside the frame.
  mesh.vertices[2] = 2;
  const paint = (yaw: number) => {
    g.begin({ ...CAM, yaw }, true);
    const place = (x: number, z: number) => g.model(mesh, [0, 0, 1], [0, 1, 0], [-1, 0, 0], [x, 0, z], [1, 1, 1]);
    g.cache('wrecks', () => {
      place(0, -15);
      place(12, -15);
      place(14, -15);
    });
    place(-30, -15);
    place(5, -820);
    g.end();
    return passes.at(-1)!;
  };
  assert.ok(!paint(Math.PI).some((s) => 'instances' in s));
  assert.equal(uploads.length, 0);
  assert.equal(buffers.length, 1, 'only frame uniforms');
  const front = paint(0);
  assert.deepEqual(
    front.find((s) => 'instances' in s),
    { count: 3, instances: 2, start: 0 },
  );
  const buffer = front.find((s) => 'poses' in s)!.poses;
  assert.deepEqual([buffer.data[9], buffer.data[24]], [0, 12]);
  assert.ok(!paint(Math.PI).some((s) => 'instances' in s));
  assert.deepEqual(
    paint(-Math.PI / 2).find((s) => 'instances' in s),
    { count: 3, instances: 1, start: 0 },
  );
  assert.equal(buffer.data[9], -30);
  assert.equal(uploads.length, 1);
  assert.deepEqual(
    writes.filter(([b]) => b === buffer).map(([, size]) => size),
    [30, 15],
  );
});

test('model culling accounts for wide phone and tall tablet projections at the same camera pose', async () => {
  const { device, passes } = recordingDevice();
  let view = screen;
  const g = await renderer(device, () => view);
  const mesh = { texture: picture('turret'), vertices: new Float32Array(24) };
  const paint = (width: number, height: number) => {
    view = { ...screen, width, height };
    g.begin(CAM, true);
    for (const [x, y] of [
      [0, 1.6],
      [12, 1.6],
      [0, 8.25],
      [0, -5.1],
      [0, 11],
    ] as const)
      g.model(mesh, [1, 0, 0], [0, 1, 0], [0, 0, 1], [x, y, -15], [1, 1, 1]);
    g.end();
    return passes.at(-1)!.find((s) => 'instances' in s)?.instances;
  };
  assert.equal(paint(768, 432), 1);
  assert.equal(paint(932, 432), 2);
  assert.equal(paint(768, 576), 3);
});

test('a frame draws the sky, then every batch without its glow in the order named, the frame last, then the glows', async () => {
  const { g, passes } = await made();
  const [one, two] = [picture('one'), picture('two')];
  g.begin(CAM, false);
  g.glow(0, 1, -8, 1, '#ffffff');
  g.cache('walls', () => {
    g.glow(0, 2, -9, 1, '#ffffff');
    g.sprite(one, 0, 0, -9, 1, 1);
    g.tri([0, 0, -9], [1, 0, -9], [0, 1, -9], '#808080');
  });
  g.tile(two, [0, 0, -7], [1, 0, -7], [1, 1, -7], [0, 1, -7]);
  g.box(0, 0, -6, 1, 1, 1, '#808080');
  g.end();
  const steps = passes[0] ?? [];
  const [cached, dynamic] = steps.flatMap((step) => ('vertices' in step ? [step.vertices] : []));
  assert.notEqual(cached, dynamic);
  assert.deepEqual(steps, [
    { group: 1, picture: undefined },
    { pipeline: 4 },
    { draw: 3, first: 0 },
    { vertices: cached },
    { pipeline: 0 },
    { draw: 3, first: 0 },
    { group: 1, picture: one },
    { pipeline: 2 },
    { draw: 6, first: 3 },
    { vertices: dynamic },
    { pipeline: 0 },
    { draw: 36, first: 0 },
    { group: 1, picture: two },
    { pipeline: 1 },
    { draw: 6, first: 36 },
    { vertices: cached },
    { pipeline: 5 },
    { draw: 6, first: 9 },
    { vertices: dynamic },
    { pipeline: 5 },
    { draw: 6, first: 42 },
  ]);
});

test('a cached batch is built once, and drawn only on the frames that name it', async () => {
  const { g, passes } = await made();
  let built = 0;
  const walls = () => {
    built++;
    g.box(0, 0, -6, 1, 1, 1, '#808080');
  };
  for (const named of [true, false, true]) {
    g.begin(CAM, false);
    if (named) g.cache('walls', walls);
    g.end();
  }
  assert.equal(built, 1);
  const draws = passes.map((steps) => steps.filter((step) => 'draw' in step).length);
  assert.deepEqual(draws, [2, 1, 2], 'the sky, and the walls when named');
});

test('the last light of a frame lights all of it, the frame before any light has none', async () => {
  const { g, frame } = await made();
  g.begin(CAM, true);
  g.light(1, 2, 3, '#ff0000', 2, 5);
  g.light(4, 5, 6, '#00ff00', 0.5, 7);
  g.end();
  const at = (field: keyof typeof AT, count: number) => [...frame().subarray(AT[field], AT[field] + count)];
  assert.deepEqual(at('flashPoint', 3), [4, 5, 6]);
  assert.deepEqual(at('flashTint', 3), [0, 0.5, 0]);
  assert.deepEqual(at('flashRange', 1), [7]);
  g.begin(CAM, true);
  g.end();
  assert.deepEqual(at('flashRange', 1), [0], 'begin puts the light out');
});

test("the frame's uniforms: the camera, outdoors or in, the sky's time and the vault's tint, -1 without one", async () => {
  const { g, frame } = await made();
  const at = (field: keyof typeof AT, count: number) => [...frame().subarray(AT[field], AT[field] + count)];
  g.begin({ ...CAM, skyTime: 3, vault: [0.5, 0.25, 0.125] }, true);
  g.end();
  assert.deepEqual(at('eye', 3), [0, Math.fround(1.6), -5]);
  assert.deepEqual([...at('farZ', 1), ...at('day', 1), ...at('skyTime', 1), ...at('height', 1)], [680, 1, 3, 432]);
  assert.deepEqual(
    at('haze', 3),
    [0xda, 0xc1, 0x9b].map((x) => Math.fround(x / 255)),
  );
  assert.deepEqual(at('vault', 3), [0.5, 0.25, 0.125]);
  g.begin(CAM, false);
  g.end();
  assert.deepEqual([...at('farZ', 1), ...at('day', 1), ...at('skyTime', 1)], [36, 0, 0]);
  assert.deepEqual(
    at('zenith', 3),
    [0x11, 0x18, 0x22].map((x) => Math.fround(x / 255)),
  );
  assert.deepEqual(at('vault', 3), [-1, 0, 0]);
});

test('each frame is drawn at the size its target has as it begins, the projection narrowed to its shape', async () => {
  const gpu = recordingDevice();
  let target = screen;
  const g = await renderer(gpu.device, () => target);
  const at = (field: keyof typeof AT) => frameOf(gpu)?.data[AT[field]] ?? NaN;
  g.begin(CAM, true);
  g.end();
  assert.deepEqual([at('zoomX'), at('zoomY'), at('height')], [1, 1, 432], 'the reference at 16∶9');
  target = { ...screen, width: 1024, height: 432 };
  g.begin(CAM, true);
  g.end();
  assert.deepEqual([at('zoomX'), at('zoomY'), at('height')], [0.75, 1, 432], 'wider: the same vertical field of view');
  assert.equal(g.project(0, 1.6, -15).x, 512, "ahead is the wider screen's middle");
  target = { ...screen, width: 576, height: 432 };
  g.begin(CAM, true);
  g.end();
  assert.deepEqual([at('zoomX'), at('zoomY'), at('height')], [1, 0.75, 432], 'narrower: the same horizontal one');
});

test("the frame's vertices reuse one buffer until they outgrow it, when it is replaced", async () => {
  const { g, buffers } = await made();
  const frameOf = (boxes: number) => {
    g.begin(CAM, false);
    for (let i = 0; i < boxes; i++) g.box(0, 0, -6 - i, 1, 1, 1, '#808080');
    g.end();
  };
  const before = buffers.length;
  frameOf(1);
  frameOf(1);
  assert.equal(buffers.length, before + 1, 'one buffer for both frames');
  frameOf(3);
  assert.equal(buffers.length, before + 2);
  assert.equal(buffers[before]?.destroyed, true);
  assert.equal(buffers[before + 1]?.size, 3 * 36 * 32);
  frameOf(2);
  assert.equal(buffers.length, before + 2, 'a smaller frame keeps it');
});

test('a picture is uploaded the first time it is drawn and again only after dirty; resized, it gets a new texture', async () => {
  const { g, uploads, textures } = await made();
  const art = picture('art', 8, 8);
  const frameWith = (before: () => void) => {
    g.begin(CAM, false);
    before();
    g.sprite(art, 0, 0, -4, 1, 1);
    g.sprite(art, 1, 0, -4, 1, 1);
    g.end();
  };
  frameWith(() => undefined);
  frameWith(() => undefined);
  assert.equal(uploads.length, 1, 'uploaded once');
  frameWith(() => g.dirty(art));
  assert.equal(uploads.length, 2, 'uploaded again once dirty, once a frame');
  const first = uploads[0]?.[1];
  assert.equal(uploads[1]?.[1], first, 'into the same texture');
  Object.assign(art, { width: 16 });
  frameWith(() => g.dirty(art));
  assert.equal(uploads.length, 3);
  assert.notEqual(uploads[2]?.[1], first);
  assert.equal(first?.destroyed, true);
  assert.deepEqual(textures.at(-1) && [textures.at(-1)?.width, textures.at(-1)?.height], [16, 8]);
});

test("a picture's smaller copies are drawn level by level as it is uploaded, sent before the frame that shows it", async () => {
  const { g, copies, submitted, textures } = await made();
  const art = picture('art', 8, 4);
  const frame = () => {
    g.begin(CAM, false);
    g.sprite(art, 0, 0, -4, 1, 1);
    g.end();
  };
  frame();
  const texture = textures.at(-1);
  assert.equal(texture?.mipLevelCount, 4, '8, 4, 2 and 1 pixels wide');
  assert.deepEqual(
    copies.map(([copy, level]) => [copy === texture, level]),
    [
      [true, 1],
      [true, 2],
      [true, 3],
    ],
  );
  assert.equal(submitted.at(-1)?.length, 2, 'the copies, then the frame');
  frame();
  assert.equal(copies.length, 3, 'not drawn again until the picture changes');
  assert.equal(submitted.at(-1)?.length, 1);
  g.dirty(art);
  frame();
  assert.equal(copies.length, 6);
});

test('every picture is read through one filtering sampler: a read at the nearest pixel crawls', async () => {
  const { samplers } = await made();
  assert.ok(samplers.every(({ magFilter }) => magFilter !== 'nearest'));
  assert.ok(samplers.some(({ mipmapFilter }) => mipmapFilter === 'linear'));
});

test('a picture not drawn for 600 frames lets its texture go, and is uploaded again if drawn again', async () => {
  const { g, uploads } = await made();
  const [dropped, kept] = [picture('dropped'), picture('kept')];
  const frameWith = (...drawn: OffscreenCanvas[]) => {
    g.begin(CAM, false);
    for (const c of drawn) g.sprite(c, 0, 0, -4, 1, 1);
    g.end();
  };
  frameWith(dropped, kept);
  const textureOf = (c: OffscreenCanvas) => uploads.findLast(([source]) => source === c)?.[1];
  const [gone, held] = [textureOf(dropped), textureOf(kept)];
  for (let frame = 0; frame < 2 * 600; frame++) frameWith(kept);
  assert.equal(gone?.destroyed, true, 'let go');
  assert.equal(held?.destroyed, false, 'drawn each frame, kept');
  assert.equal(uploads.length, 2);
  frameWith(dropped);
  assert.equal(uploads.length, 3, 'uploaded again');
  assert.notEqual(textureOf(dropped), gone);
});

test('a grounded sprite adds the strip below its deck, drawn at the depth where the eye meets the deck', async () => {
  const { g, passes } = await made();
  const art = picture('art');
  const vertices = (deck?: number) => {
    g.begin(CAM, false);
    g.sprite(art, 0, -0.2, -4, 2, 4, deck);
    g.end();
    const steps = passes.at(-1) ?? [];
    const buffer = steps.flatMap((step) => ('vertices' in step ? [step.vertices] : []))[0];
    const count = steps.flatMap((step) => ('draw' in step && step.first === 0 && step.draw !== 3 ? [step.draw] : []));
    return { data: [...(buffer?.data ?? [])], count };
  };
  assert.deepEqual(vertices().count, [6]);
  assert.deepEqual(vertices(5).count, [6], 'a deck above the sprite');
  const { data, count } = vertices(0.125);
  assert.deepEqual(count, [12]);
  const split = 1 - (0.125 + 0.2) / 4,
    near = (1.6 + 0.2) / (1.6 - 0.125);
  const strip = [0, split, 1, split, 1, 1, 0, split, 1, 1, 0, 1];
  for (let k = 0; k < 6; k++) {
    const t = strip[2 * k + 1]!;
    const want = [0, -0.2, -4, 2, 4, t === 1 ? near : 1, strip[2 * k]!, t].map(Math.fround);
    assert.deepEqual(data.slice((k + 6) * 8, (k + 7) * 8), want);
  }
});

test("the shader's Frame is laid out as the renderer writes it", () => {
  const sizes: Record<string, [number, number]> = { f32: [4, 4], vec3f: [12, 16] };
  const fields = /struct Frame \{([^}]*)\}/.exec(WORLD_SHADER)?.[1] ?? '';
  let [end, widest] = [0, 0];
  const offsets: Record<string, number> = {};
  for (const [, name, type] of fields.matchAll(/(\w+):\s*(\w+)/g)) {
    const [size, align] = sizes[type ?? ''] ?? [Number.NaN, 1];
    end = Math.ceil(end / align) * align;
    offsets[name ?? ''] = end / 4;
    end += size;
    widest = Math.max(widest, align);
  }
  assert.deepEqual(offsets, AT);
  assert.equal(Math.ceil(end / widest) * widest, FRAME_FLOATS * 4);
});

test('an impact replaces only its terrain buffer and keeps atlas crop coordinates intact', async () => {
  const { g, passes } = await made();
  const atlas = picture('atlas');
  let built = 0;
  for (const key of ['clear', 'clear', 'strike', 'clear']) {
    g.begin(CAM, true);
    g.cache(
      'terrain',
      () => {
        built++;
        g.tile(atlas, [0, 0, -1], [1, 0, -1], [1, 0, 0], [0, 0, 0], [0.25, 0.5, 0.75, 1]);
      },
      key,
    );
    g.end();
  }
  assert.equal(built, 3);
  const frames = passes.map((steps) => steps.find((step) => 'vertices' in step)!.vertices);
  assert.equal(frames[0], frames[1]);
  assert.deepEqual(
    frames.map((b) => b.destroyed),
    [true, true, true, false],
  );
  assert.deepEqual(
    Array.from(frames[3]!.data.slice(0, 48)).filter((_, i) => i % 8 >= 6),
    [0.25, 0.5, 0.75, 0.5, 0.75, 1, 0.25, 0.5, 0.75, 1, 0.25, 1],
  );
});

test('the field light window stays fixed through head turns and selects distinct colour and shadow batches', async () => {
  const gpu = recordingDevice(),
    g = await renderer(gpu.device, () => screen, undefined, true);
  const atmosphere = {
    haze: 0xb49388,
    zenith: 0x718392,
    water: 0x438392,
    visibility: 1000,
    front: 0.3,
    moons: [],
    sunKey: 'briar-1',
    terrainKey: 'briar',
  };
  function paint(x: number, yaw: number, sunKey = 'briar-1', terrainKey = 'briar') {
    const start = gpu.passes.length;
    g.begin({ ...CAM, x, yaw, atmosphere: { ...atmosphere, sunKey, terrainKey } }, true);
    const quad = () => g.quad([-1, 0, -1], [-1, 0, 1], [1, 0, 1], [1, 0, -1], 0x948276);
    g.cache('ops-cell0', quad, terrainKey, 'both');
    g.cache('ops-cell1', quad, terrainKey, 'visible');
    g.cache('ops-cell2', quad, terrainKey, 'light');
    g.end();
    return gpu.passes.slice(start);
  }
  const passes = paint(0, 0);
  assert.equal(passes.length, 2);
  const drawn = (p: Step[]) => {
    let bound: Buffer | undefined;
    const buffers: Buffer[] = [];
    for (const step of p) {
      if ('vertices' in step) bound = step.vertices;
      if ('draw' in step && bound) buffers.push(bound);
    }
    return buffers;
  };
  const cast = drawn(passes[0]!),
    seen = drawn(passes[1]!);
  assert.equal(cast.length, 2);
  assert.equal(seen.length, 2);
  assert.equal(cast[0], seen[0]);
  assert.notEqual(cast[1], seen[1]);
  const centre = () => frameOf(gpu)!.data[AT.sunX]!;
  const x = centre();
  assert.equal(paint(0.01, Math.PI).length, 1);
  assert.equal(centre(), x);
  assert.equal(paint(20, Math.PI).length, 2);
  assert.equal(centre(), x + 20);
  assert.equal(paint(20, 1, 'briar-2').length, 2);
  assert.ok(cast.every((b) => !b.destroyed));
  assert.equal(paint(20, 1, 'mire-1', 'mire').length, 2);
  assert.ok([...cast, ...seen].every((b) => b.destroyed));
});

test('field sprite edges preserve partial colour coverage without changing opaque depth or the regular renderer', async () => {
  for (const field of [false, true]) {
    const gpu = recordingDevice();
    await renderer(gpu.device, () => screen, undefined, field);
    for (const mode of [0, 1, 2, 6]) {
      const { desc } = gpu.pipelines.find((p) => p.mode === mode)!;
      const target = [...desc.fragment!.targets][0]!;
      assert.equal(desc.multisample?.count, 4);
      assert.equal(desc.depthStencil?.depthWriteEnabled, true);
      if (field && mode === 2) {
        assert.deepEqual(target.blend?.color, { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' });
        assert.deepEqual(target.blend?.alpha, { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' });
      } else assert.equal(target.blend, undefined);
    }
  }
});

test('only the active crops enter the light map, sharing the body upload and clearing on an empty frame', async () => {
  const { g, passes, frame, uploads, pipelines, drawnInto } = await made();
  const atlas = picture('patrol');
  const pipeline = pipelines.find(({ desc }) => desc.label === 'Cast actors')!.desc;
  assert.equal(pipeline.depthStencil?.depthCompare, 'less');
  assert.equal(pipeline.depthStencil?.format, 'depth16unorm');
  assert.deepEqual(pipeline.fragment?.targets, []);
  g.begin(CAM, true);
  g.cast(atlas, 2, -0.25, -8, 3, 2.5, [0.125, 0.25, 0.25, 0.5]);
  g.cast(atlas, 3, -0.25, -9, 3, 2.5, [0.625, 0.5, 0.75, 0.75]);
  g.sprite(atlas, 2, -0.25, -8, 3, 2.5);
  g.contact(2, 0.02, -8, 0.5, 0.25);
  g.end();
  assert.equal(uploads.length, 1);
  assert.equal(frame()[AT.hasActors], 1);
  assert.equal(passes.length, 2);
  assert.equal(drawnInto[0], undefined);
  const light = passes[0]!;
  assert.deepEqual(
    light.filter((step) => 'draw' in step),
    [{ draw: 12, first: 12 }],
  );
  const vertices = light.find((step) => 'vertices' in step)!.vertices;
  assert.deepEqual([...vertices.data.slice(12 * 8, 13 * 8)], [2, -0.25, -8, -1.5, 2.5, 0, 0.125, 0.25]);
  assert.deepEqual(
    passes[1]!.flatMap((s) => ('pipeline' in s ? [s.pipeline] : [])),
    [4, 2, 3],
  );
  g.begin(CAM, false);
  g.end();
  assert.equal(frame()[AT.hasActors], 0);
  assert.equal(passes.length, 3);
});

test('a contact shadow over uneven ground lies on it at every corner, and over level ground is one flat quad', async () => {
  const { g, passes } = await made();
  const rise = (x: number, z: number) => 0.2 * x - 0.1 * z;
  for (const over of [undefined, rise]) {
    g.begin(CAM, true);
    g.contact(2, 0.02, -8, 0.6, 0.3, 1, undefined, over);
    g.end();
    const { vertices } = passes.at(-1)!.find((step) => 'vertices' in step)!;
    const { draw } = passes.at(-1)!.find((step) => 'draw' in step && step.draw !== 3) as { draw: number };
    assert.equal(draw, over ? 6 * 4 * 4 : 6);
    for (let i = 0; i < draw * 8; i += 8) {
      const [x, y, z] = vertices.data.slice(i, i + 3);
      assert.ok(Math.abs(y! - 0.02 - (over?.(x!, z!) ?? 0)) < 1e-6);
    }
  }
});

test('a falling soldier casts the full cell with the spray filter enabled', async () => {
  const { g, passes } = await made();
  g.begin(CAM, false);
  g.cast(picture('fall'), 1, 0, -3, 4, 2, 'fall');
  g.end();
  const vertices = passes[0]!.find((step) => 'vertices' in step)!.vertices;
  assert.deepEqual([...vertices.data.slice(0, 8)], [1, 0, -3, -2, 2, 2, 0, 0]);
  assert.deepEqual([...vertices.data.slice(16, 24)], [1, 0, -3, 2, 0, 2, 1, 1]);
});
