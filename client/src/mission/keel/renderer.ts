// The Keel's deck viewer (`gpuRenderer` in The Hollow Orbit's `assets/keel.js`), in WebGPU. Materials and the light
// bake are both stored in sRGB: no automatic colour conversion or face culling. Each frame draws the scene into a
// colour and a light target with depth, four samples a pixel, takes the light to quarter resolution, blurs it both
// ways and composites the two into the texture it is given.
import { prepareBridge } from '../../gpu/bridge.ts';
import type { CourtFigure } from '../../gpu/courtFigures.ts';
import { mipmapper } from '../../gpu/mipmaps.ts';
import { SAMPLES, slotsOf } from '../../gpu/surface.ts';
import type { Slot } from './pixels.ts';
import { BUFFER_USAGE, TEXTURE_USAGE } from '../../gpu/usage.ts';
import { unstamped } from '../../gpu/gpuTimer.ts';
import { windowAxis } from './axis.ts';
import { prepareAboard } from './aboard.ts';
import { culled, type DeckCamera, type Group, shown, type Tiers, VERTEX, viewOf } from './frame.ts';
import { type Neighbour, PICTURE } from './hullPictures.ts';
import { Neighbours } from './neighbours.ts';
import { KEEL_BLUR, KEEL_COMPOSITE, KEEL_REDUCE, KEEL_SCENE } from './shaders.ts';

/** Pixels to write over a part of a sheet, from `x`, `y`. */
export interface Patch {
  readonly x: number;
  readonly y: number;
  readonly image: ImageData;
}

/** A ship as the renderer draws it: outside or in, its groups, its vertices and its painted atlas. */
export interface Ship {
  ext: boolean;
  groups: readonly Group[];
  buffer: ArrayBuffer;
  texture: ImageData;
  /** Where each tile of the atlas sits, each two pixels clear of the next. */
  atlas: { readonly tiles: Readonly<Record<string, Slot>> };
  /** The livery's paint, red, green and blue from 0 to 1. */
  paint: readonly number[];
  /** The light of the lamps inside, red, green and blue. */
  lamps?: readonly number[];
  /** Changed material slots, including the two-pixel gutter. Consumed on upload. */
  updates?: readonly Patch[];
  /** The same of the bridge's own sheet, with its gutter. */
  bridge?: readonly Patch[];
}

/** Draws `scene` from `cam`, fitted out as `state`, into `target`, at the target's size, with `aboard` on its deck,
 *  `ships` out of its windows and the vehicles `parked` in its hangar. */
export type Draw = (
  scene: Ship,
  cam: DeckCamera,
  state: Tiers,
  target: GPUTexture,
  aboard?: readonly CourtFigure[],
  ships?: readonly Neighbour[],
  parked?: Ship,
) => void;

/** What a ship keeps on the GPU: its vertices, its atlas, and their camera binding. */
interface Held {
  vbo: GPUBuffer;
  atlas: GPUTexture;
  image: ImageData;
  plain: GPUBindGroup;
}

/** The textures each picture size needs, and the bindings of the passes that read them. */
interface Targets {
  width: number;
  height: number;
  /** The colour, the light and the depth at each sample, the first two resolved into `full` and `lights`. */
  samples: GPUTexture;
  glints: GPUTexture;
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
/** The atlas and its smaller copies: a tile's gutter keeps its pixels apart from the next one's this far down. */
const COPIES = 3;
/** Bytes of the scene shader's `View`. */
const VIEW_BYTES = 80;

/** The Keel's renderer on `device`, its pictures drawn into textures of `format`, and the pictures of others' vessels
 *  that hang in its deck's sky. */
export async function gpuRenderer(
  device: GPUDevice,
  format: GPUTextureFormat,
  pane: Slot,
  stamps = unstamped,
): Promise<{ draw: Draw; neighbours: Neighbours }> {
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
  const uniform = (size: number) =>
    device.createBuffer({ size, usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination });
  const plainView = uniform(VIEW_BYTES);
  const axis = windowAxis();
  const [scenePass, down, blur, finish, bridge, mipmaps, company, neighbours] = await Promise.all([
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: surface, entryPoint: 'place', buffers: [VERTEX] },
      fragment: { module: surface, entryPoint: 'surface', targets: [{ format: COLOUR }, { format: COLOUR }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
      multisample: { count: SAMPLES },
    }),
    covered(reduce, 'reduce', COLOUR),
    covered(gaussian, 'blur', COLOUR),
    covered(composite, 'finish', format),
    prepareBridge(device, COLOUR, pane),
    mipmapper(device, COLOUR),
    prepareAboard(device, COLOUR, plainView),
    Neighbours.prepare(device, COLOUR, format, plainView),
  ]);
  const filtered = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const blended = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
  const texture = (width: number, height: number, fmt: GPUTextureFormat = COLOUR, sampleCount = 1) =>
    device.createTexture({
      size: { width, height },
      format: fmt,
      sampleCount,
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
        mipLevelCount: COPIES,
        usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination | TEXTURE_USAGE.renderAttachment,
      });
      const tiles = Object.values(scene.atlas.tiles).map(({ x, y, w, h }) => [x, y, x + w, y + h] as const);
      const slots = slotsOf(device, width, height, tiles).createView();
      const plain = bind(scenePass, { buffer: plainView }, atlas.createView(), blended, slots);
      item = { vbo, atlas, image: scene.texture, plain };
      cache.set(scene.buffer, item);
      upload(item.atlas, [{ x: 0, y: 0, image: scene.texture }]);
    } else if (item.image !== scene.texture) {
      item.image = scene.texture;
      upload(item.atlas, [{ x: 0, y: 0, image: scene.texture }]);
    }
    if (scene.updates) {
      upload(item.atlas, scene.updates);
      delete scene.updates;
    }
    if (scene.bridge) {
      upload(bridge.sheet, scene.bridge);
      delete scene.bridge;
    }
    return item;
  }
  /** Writes `parts` into the atlas, then its smaller copies again. */
  function upload(atlas: GPUTexture, parts: NonNullable<Ship['updates']>) {
    for (const { x, y, image } of parts) {
      // The first row in the byte stream is the top row of the atlas.
      const { width, height, data } = image;
      const layout = { bytesPerRow: width * 4 };
      device.queue.writeTexture({ texture: atlas, origin: [x, y] }, data, layout, { width, height });
    }
    const encoder = device.createCommandEncoder();
    mipmaps(encoder, atlas);
    device.queue.submit([encoder.finish()]);
  }

  /** The screen's targets, and those of a vessel's picture, which the frames between two of them would else make
   *  anew. */
  const sizes: { screen?: Targets; picture?: Targets } = {};
  function targetsOf(w: number, h: number): Targets {
    const size = w === PICTURE.width && h === PICTURE.height ? 'picture' : 'screen';
    const before = sizes[size];
    if (before?.width === w && before.height === h) return before;
    if (before) {
      const { samples, glints, full, lights, depth, ping, pong } = before;
      for (const old of [samples, glints, full, lights, depth, ping, pong]) old.destroy();
    }
    return (sizes[size] = sized(w, h));
  }
  function sized(w: number, h: number): Targets {
    const qw = Math.ceil(w / 4),
      qh = Math.ceil(h / 4);
    const [full, lights, ping, pong] = [texture(w, h), texture(w, h), texture(qw, qh), texture(qw, qh)];
    const [samples, glints] = [texture(w, h, COLOUR, SAMPLES), texture(w, h, COLOUR, SAMPLES)];
    const depth = texture(w, h, 'depth24plus', SAMPLES);
    const [acrossStep, downStep] = [uniform(8), uniform(8)];
    device.queue.writeBuffer(acrossStep, 0, new Float32Array([1 / qw, 0]));
    device.queue.writeBuffer(downStep, 0, new Float32Array([0, 1 / qh]));
    return {
      width: w,
      height: h,
      samples,
      glints,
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
  /** A target drawn at each sample and averaged into `picture`. */
  const sampled = (each: GPUTexture, picture: GPUTexture, clearValue: GPUColor): GPURenderPassColorAttachment => ({
    view: each.createView(),
    resolveTarget: picture.createView(),
    loadOp: 'clear',
    clearValue,
    storeOp: 'discard',
  });
  function pass(encoder: GPUCommandEncoder, target: GPUTexture, pipeline: GPURenderPipeline, source: GPUBindGroup) {
    const timed = stamps();
    const run = encoder.beginRenderPass({
      ...(timed && { timestampWrites: timed }),
      // A vessel's picture has smaller copies, which a pass cannot draw into together.
      colorAttachments: [
        { view: target.createView({ mipLevelCount: 1 }), loadOp: 'clear', clearValue: space, storeOp: 'store' },
      ],
    });
    run.setPipeline(pipeline);
    run.setBindGroup(0, source);
    run.draw(3);
    run.end();
  }
  const draw: Draw = (scene, cam, state, target, aboard = [], ships = [], parked = undefined) => {
    const w = target.width,
      h = target.height;
    if (!w || !h) return;
    const targets = targetsOf(w, h);
    const { samples, glints, full, lights, depth, ping, pong } = targets;
    const item = bindScene(scene);
    const atmospheric = scene.ext ? 0 : 1;
    const view = viewOf(cam, w, h, atmospheric, scene.lamps);
    device.queue.writeBuffer(plainView, 0, view);
    const encoder = device.createCommandEncoder();
    const timed = stamps();
    const run = encoder.beginRenderPass({
      ...(timed && { timestampWrites: timed }),
      colorAttachments: [sampled(samples, full, scene.ext ? space : inside), sampled(glints, lights, space)],
      depthStencilAttachment: {
        view: depth.createView(),
        depthLoadOp: 'clear',
        depthClearValue: 1,
        depthStoreOp: 'discard',
      },
      ...(ships.length && { occlusionQuerySet: neighbours.counts }),
    });
    if (cam.preview) run.setViewport(0, h / 4, w / 2, h / 2, 0, 1);
    run.setPipeline(scenePass);
    for (const ship of parked ? [scene, parked] : [scene]) {
      const { vbo, plain } = bindScene(ship);
      run.setVertexBuffer(0, vbo);
      run.setBindGroup(0, plain);
      for (const g of ship.groups) {
        if (!shown(g, state)) continue;
        if (culled(g, cam, w / h)) continue;
        run.draw(g.count, 1, g.first, g.slide ?? 0);
      }
    }
    if (cam.orbit)
      bridge.draw(
        run,
        view,
        item.atlas,
        scene.paint,
        cam.orbit,
        scene.ext,
        scene.ext ? undefined : axis(cam.orbit, view),
      );
    if (!scene.ext) {
      neighbours.hang(run, ships);
      company(run, aboard);
    }
    run.end();
    const counted = scene.ext ? null : neighbours.count(encoder);
    pass(encoder, ping, down, targets.reduce);
    pass(encoder, pong, blur, targets.across);
    pass(encoder, ping, blur, targets.down);
    pass(encoder, target, finish, targets.finish);
    device.queue.submit([encoder.finish()]);
    counted?.();
  };
  return { draw, neighbours };
}
