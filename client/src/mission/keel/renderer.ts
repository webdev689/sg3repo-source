// The Keel's deck viewer (`gpuRenderer` in The Hollow Orbit's `assets/keel.js`), in WebGPU. Materials and the light
// bake are both stored in sRGB: no atlas filtering, mipmaps, automatic colour conversion or face culling. Each frame
// draws the scene into a colour and a light target with depth, takes the light to quarter resolution, blurs it both
// ways and composites the two into the texture it is given.
import { BUFFER_USAGE, TEXTURE_USAGE } from '../../gpu/usage.ts';
import { unstamped } from '../../gpu/gpuTimer.ts';
import { culled, type DeckCamera, type Group, shown, type Tiers, VERTEX, viewOf } from './frame.ts';
import { KEEL_BLUR, KEEL_COMPOSITE, KEEL_REDUCE, KEEL_SCENE } from './shaders.ts';

/** A ship as the renderer draws it: outside or in, its groups, its vertices and its painted atlas. */
export interface Ship {
  ext: boolean;
  groups: readonly Group[];
  buffer: ArrayBuffer;
  texture: ImageData;
  /** Changed material slots, including the two-pixel gutter. Consumed on upload. */
  updates?: readonly { x: number; y: number; image: ImageData }[];
}

/** Draws `scene` from `cam`, fitted out as `state`, into `target`, at the target's size. */
export type Draw = (scene: Ship, cam: DeckCamera, state: Tiers, target: GPUTexture) => void;

/** What a ship keeps on the GPU: its vertices, its atlas, and the bindings of each with the camera, plain and spun. */
interface Held {
  vbo: GPUBuffer;
  atlas: GPUTexture;
  image: ImageData;
  plain: GPUBindGroup;
  spun: GPUBindGroup;
}

/** The textures each picture size needs, and the bindings of the passes that read them. */
interface Targets {
  width: number;
  height: number;
  full: GPUTexture;
  lights: GPUTexture;
  depth: GPUTexture;
  ping: GPUTexture;
  pong: GPUTexture;
  reduce: GPUBindGroup;
  across: GPUBindGroup;
  down: GPUBindGroup;
  finish: GPUBindGroup;
}

const COLOUR = 'rgba8unorm';
/** Bytes of the scene shader's `View`. */
const VIEW_BYTES = 80;

/** The Keel's renderer on `device`, its pictures drawn into textures of `format`. */
export async function gpuRenderer(device: GPUDevice, format: GPUTextureFormat, stamps = unstamped): Promise<Draw> {
  const covered = (shader: GPUShaderModule, entryPoint: string, target: GPUTextureFormat) =>
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: shader, entryPoint: 'cover' },
      fragment: { module: shader, entryPoint, targets: [{ format: target }] },
    });
  const surface = device.createShaderModule({ code: KEEL_SCENE });
  const reduce = device.createShaderModule({ code: KEEL_REDUCE });
  const gaussian = device.createShaderModule({ code: KEEL_BLUR });
  const composite = device.createShaderModule({ code: KEEL_COMPOSITE });
  const [scenePass, down, blur, finish] = await Promise.all([
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: surface, entryPoint: 'place', buffers: [VERTEX] },
      fragment: { module: surface, entryPoint: 'surface', targets: [{ format: COLOUR }, { format: COLOUR }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
    }),
    covered(reduce, 'reduce', COLOUR),
    covered(gaussian, 'blur', COLOUR),
    covered(composite, 'finish', format),
  ]);
  const nearest = device.createSampler({ magFilter: 'nearest', minFilter: 'nearest' });
  const filtered = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const uniform = (size: number) =>
    device.createBuffer({ size, usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination });
  const [plainView, spunView, acrossStep, downStep] = [
    uniform(VIEW_BYTES),
    uniform(VIEW_BYTES),
    uniform(8),
    uniform(8),
  ];
  const texture = (width: number, height: number, fmt: GPUTextureFormat = COLOUR) =>
    device.createTexture({
      size: { width, height },
      format: fmt,
      usage: TEXTURE_USAGE.renderAttachment | TEXTURE_USAGE.textureBinding,
    });
  const bind = (pipeline: GPURenderPipeline, ...resources: GPUBindingResource[]) =>
    device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: resources.map((resource, binding) => ({ binding, resource })),
    });

  const cache = new WeakMap<ArrayBuffer, Held>();
  function bindScene(scene: Ship): Held {
    let item = cache.get(scene.buffer);
    if (!item) {
      const vbo = device.createBuffer({
        size: scene.buffer.byteLength,
        usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination,
      });
      device.queue.writeBuffer(vbo, 0, scene.buffer);
      const { width, height } = scene.texture;
      const atlas = device.createTexture({
        size: { width, height },
        format: COLOUR,
        usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination,
      });
      const plain = bind(scenePass, { buffer: plainView }, atlas.createView(), nearest);
      const spun = bind(scenePass, { buffer: spunView }, atlas.createView(), nearest);
      item = { vbo, atlas, image: scene.texture, plain, spun };
      cache.set(scene.buffer, item);
      upload(item.atlas, scene.texture);
    } else if (item.image !== scene.texture) {
      item.image = scene.texture;
      upload(item.atlas, scene.texture);
    }
    if (scene.updates) {
      for (const { x, y, image } of scene.updates) upload(item.atlas, image, x, y);
      delete scene.updates;
    }
    return item;
  }
  function upload(atlas: GPUTexture, image: ImageData, x = 0, y = 0) {
    // The first row in the byte stream is the top row of the atlas.
    const { width, height, data } = image;
    device.queue.writeTexture({ texture: atlas, origin: [x, y] }, data, { bytesPerRow: width * 4 }, { width, height });
  }

  let targets: Targets | null = null;
  function resize(w: number, h: number): Targets {
    if (targets)
      for (const old of [targets.full, targets.lights, targets.depth, targets.ping, targets.pong]) old.destroy();
    const qw = Math.ceil(w / 4),
      qh = Math.ceil(h / 4);
    const [full, lights, ping, pong] = [texture(w, h), texture(w, h), texture(qw, qh), texture(qw, qh)];
    const depth = texture(w, h, 'depth24plus');
    device.queue.writeBuffer(acrossStep, 0, new Float32Array([1 / qw, 0]));
    device.queue.writeBuffer(downStep, 0, new Float32Array([0, 1 / qh]));
    return {
      width: w,
      height: h,
      full,
      lights,
      depth,
      ping,
      pong,
      reduce: bind(down, lights.createView(), filtered),
      across: bind(blur, ping.createView(), filtered, { buffer: acrossStep }),
      down: bind(blur, pong.createView(), filtered, { buffer: downStep }),
      finish: bind(finish, full.createView(), filtered, ping.createView()),
    };
  }
  const space = { r: 0, g: 0, b: 0, a: 0 },
    inside = { r: 5 / 255, g: 9 / 255, b: 19 / 255, a: 1 };
  function pass(encoder: GPUCommandEncoder, target: GPUTexture, pipeline: GPURenderPipeline, source: GPUBindGroup) {
    const timed = stamps();
    const run = encoder.beginRenderPass({
      ...(timed && { timestampWrites: timed }),
      colorAttachments: [{ view: target.createView(), loadOp: 'clear', clearValue: space, storeOp: 'store' }],
    });
    run.setPipeline(pipeline);
    run.setBindGroup(0, source);
    run.draw(3);
    run.end();
  }
  return function draw(scene, cam, state, target) {
    const w = target.width,
      h = target.height;
    if (!w || !h) return;
    if (w !== targets?.width || h !== targets.height) targets = resize(w, h);
    const { full, lights, depth, ping, pong } = targets;
    const item = bindScene(scene);
    const atmospheric = scene.ext ? 0 : 1;
    device.queue.writeBuffer(plainView, 0, viewOf(cam, w, h, atmospheric, [0, 0]));
    const encoder = device.createCommandEncoder();
    const timed = stamps();
    const run = encoder.beginRenderPass({
      ...(timed && { timestampWrites: timed }),
      colorAttachments: [
        { view: full.createView(), loadOp: 'clear', clearValue: scene.ext ? space : inside, storeOp: 'store' },
        { view: lights.createView(), loadOp: 'clear', clearValue: space, storeOp: 'store' },
      ],
      depthStencilAttachment: {
        view: depth.createView(),
        depthLoadOp: 'clear',
        depthClearValue: 1,
        depthStoreOp: 'discard',
      },
    });
    if (cam.preview) run.setViewport(0, h / 4, w / 2, h / 2, 0, 1);
    run.setPipeline(scenePass);
    run.setVertexBuffer(0, item.vbo);
    for (const g of scene.groups) {
      if (!shown(g, state)) continue;
      if (culled(g, cam, w / h)) continue;
      const turn = g.name === 'Chart projection' && cam.rotation;
      if (turn) device.queue.writeBuffer(spunView, 0, viewOf(cam, w, h, atmospheric, [Math.sin(turn), Math.cos(turn)]));
      run.setBindGroup(0, turn ? item.spun : item.plain);
      run.draw(g.count, 1, g.first);
    }
    run.end();
    pass(encoder, ping, down, targets.reduce);
    pass(encoder, pong, blur, targets.across);
    pass(encoder, ping, blur, targets.down);
    pass(encoder, target, finish, targets.finish);
    device.queue.submit([encoder.finish()]);
  };
}
