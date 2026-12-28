import { smokeTiles } from './smokeTiles.ts';
// The strikes on the GPU: the batches of cards their picture is made of each frame, the uniform and the scars the
// ground reads, and the player's vessel in the sky. `ordnance/` fills them; nothing is drawn in a frame that gave
// nothing.
import { BUFFER_USAGE, SHADER_STAGE, TEXTURE_USAGE } from '../../gpu/usage.ts';
import { type Stamps, timing } from '../../gpu/gpuTimer.ts';
import { levels, mipmapper } from '../../gpu/mipmaps.ts';
import { SAMPLES } from '../../gpu/surface.ts';
import { AIR } from './focus.ts';
import type { Basis, modelPlanes } from './geometry.ts';
import type { Point } from './g.ts';
import { MOST, SCAR_SIDE, SCAR_STRIDE, STRIKE_AT, STRIKE_FLOATS } from './strikeGround.ts';
import {
  DUST_FLOATS,
  DUST_SHADER,
  FLAME_FLOATS,
  FLAME_SHADER,
  JET_SHADER,
  HULL_SHADER,
  SKY_FLOATS,
  SKY_SHADER,
} from './strikeShader.ts';

/** One batch: instances of so many floats each, written from the start every frame. */
export class Cards {
  readonly floats: number;
  data: Float32Array<ArrayBuffer>;
  count = 0;
  private readonly most: number;

  constructor(floats: number, most: number) {
    this.floats = floats;
    this.most = most;
    this.data = new Float32Array(floats * 256);
  }
  /** Where the next instance goes, or -1 once the batch is full. */
  next(): number {
    if (this.count >= this.most) return -1;
    const at = this.count++ * this.floats;
    if (at + this.floats > this.data.length) {
      const grown = new Float32Array(this.data.length * 2);
      grown.set(this.data);
      this.data = grown;
    }
    return at;
  }
}

/** Where the frame is seen from: the eye, the way its right, its top and its middle point, and how many metres a pixel
 *  spans for each metre of depth. */
export interface StrikeView {
  readonly sides?: () => ReturnType<typeof modelPlanes>;
  readonly visibility?: number;
  readonly eye: Point;
  readonly right: Point;
  readonly up: Point;
  readonly ahead: Point;
  readonly pixel: number;
}

/** What a body went through: how far it has charred, whether it burns, how much of it is left, 1 to 0, and how far it
 *  has turned over, radians. */
export type Went = readonly [char: number, burns: number, left: number, turned: number];

/** What a strike's picture is made of. */
export interface StrikeLayer {
  readonly view: StrikeView;
  /** Solid shards, which hide what is behind them; then smoke, dust, sparks and jets; what burns; and what comes from
   *  the sky. */
  readonly shards: Cards;
  readonly dust: Cards;
  readonly flames: Cards;
  /** The lengths of a flamethrower's jet, and how many of the flames lie behind it. */
  readonly jet: Cards & { behind: number };
  readonly sky: Cards;
  /** The uniform, by the places in `STRIKE_AT`. */
  readonly uniform: Float32Array;
  /** The scars, two floats a texel, as the texture holds them. */
  readonly scars: Float32Array<ArrayBuffer>;
  /** Uploads one dirty rectangle in the wrapping texture. */
  scarred(top: number, rows: number, left: number, width: number): void;
  /** The vessel's pictures: its hull and its lit ports. Nothing is drawn of it until it has them. */
  vessel(hull: ImageBitmap, lamps: ImageBitmap): void;
  /** The frame's hot air, as `AIR` lays it out (`focus.ts`), from its first place. */
  readonly air: Float32Array;
  /** Set each frame there are strikes to show: the vessel is in the sky, and the uniform is this frame's. */
  shown: boolean;
}

/** The layer's own side, which only the renderer calls. */
export interface StrikePasses extends StrikeLayer {
  readonly layout: GPUBindGroupLayout;
  readonly group: GPUBindGroup;
  /** Takes the frame's eye. */
  see(
    eye: { x: number; y: number; z: number },
    basis: Basis,
    pixel: number,
    planes: () => ReturnType<typeof modelPlanes>,
    visibility: number,
  ): void;
  /** Takes in what a body the frame draws went through, and says its place, from 1: 0 once there are too many. */
  went(body: Went): number;
  /** Uploads the frame's cards, once they are all in. */
  upload(): void;
  /** Gathers a jet's heat for a frame of this shape, before the world's own pass. */
  heat(encoder: GPUCommandEncoder, group: GPUBindGroup, wide: number, high: number): void;
  /** The frame's hot air, if it has any. */
  hot(): Float32Array | undefined;
  /** Draws the vessel, behind everything on the ground, and says whether it did: it binds groups of its own. */
  behind(pass: GPURenderPassEncoder): boolean;
  /** Draws the rest, over what is on the ground, and empties the batches. */
  over(pass: GPURenderPassEncoder): void;
}

/** A jet's picture is so many pixels high, and holds its heat and how near it is. */
const JET_ROWS = 240;
const JET_FORMAT = 'rg16float';
const HOTTEST: GPUBlendComponent = { operation: 'max', srcFactor: 'one', dstFactor: 'one' };

const BLEND: GPUBlendState = {
  color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
  alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
};

/** The layer on `device`, drawing into a pass of `format` and `depth`, its frame bound as `frame` lays out. */
export async function strikeLayer(
  device: GPUDevice,
  format: GPUTextureFormat,
  depth: GPUTextureFormat,
  frame: GPUBindGroupLayout,
  stamps: Stamps,
): Promise<StrikePasses> {
  const both = SHADER_STAGE.vertex | SHADER_STAGE.fragment;
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: both, buffer: {} },
      { binding: 1, visibility: SHADER_STAGE.fragment, texture: { sampleType: 'unfilterable-float' } },
      { binding: 2, visibility: SHADER_STAGE.fragment, texture: {} },
    ],
  });
  const hullLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: SHADER_STAGE.fragment, texture: {} },
      { binding: 1, visibility: SHADER_STAGE.fragment, texture: {} },
      { binding: 2, visibility: SHADER_STAGE.fragment, sampler: {} },
    ],
  });
  const jetLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: SHADER_STAGE.fragment, texture: { sampleType: 'unfilterable-float' } }],
  });
  /** A pipeline of `name`'s entry points: solid shards, blended cards, or a jet's heat, which has a pass of its own. */
  const made = (
    module: GPUShaderModule,
    name: string,
    sizes: readonly number[],
    kind: 'solid' | 'cards' | 'heat' = 'cards',
    more: readonly GPUBindGroupLayout[] = [],
  ) => {
    const [solid, heat] = [kind === 'solid', kind === 'heat'];
    let offset = 0;
    const attributes = sizes.map((size, shaderLocation) => {
      const at = offset;
      offset += size * 4;
      return { shaderLocation, offset: at, format: size === 3 ? ('float32x3' as const) : ('float32x4' as const) };
    });
    return device.createRenderPipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [frame, layout, ...more] }),
      vertex: {
        module,
        entryPoint: name + '_vertex',
        buffers: sizes.length ? [{ arrayStride: offset, stepMode: 'instance', attributes }] : [],
      },
      fragment: {
        module,
        entryPoint: name + '_fragment',
        targets: [
          heat
            ? { format: JET_FORMAT, blend: { color: HOTTEST, alpha: HOTTEST } }
            : { format, ...(!solid && { blend: BLEND }) },
        ],
      },
      primitive: { topology: solid ? 'triangle-list' : 'triangle-strip', cullMode: 'none' },
      ...(!heat && {
        multisample: { count: SAMPLES },
        depthStencil: { format: depth, depthWriteEnabled: solid, depthCompare: 'greater-equal' },
      }),
    });
  };
  const debris = device.createShaderModule({ code: DUST_SHADER });
  const burning = device.createShaderModule({ code: JET_SHADER });
  const [shard, dust, flame, sky, hull, heat, laid, mipmaps] = await Promise.all([
    made(debris, 'shard', [3, 3, 3, 4, 3], 'solid'),
    made(debris, 'dust', [3, 3, 3, 4, 3]),
    made(device.createShaderModule({ code: FLAME_SHADER }), 'flame', [3, 4, 4]),
    made(device.createShaderModule({ code: SKY_SHADER }), 'sky', [3, 3, 3, 4, 4]),
    made(device.createShaderModule({ code: HULL_SHADER }), 'hull', [], 'cards', [hullLayout]),
    made(burning, 'heat', [3, 4, 4], 'heat'),
    made(burning, 'jet', [], 'cards', [jetLayout]),
    mipmapper(device, 'rgba8unorm'),
  ]);

  const uniform = new Float32Array(STRIKE_FLOATS);
  const reached = new Float32Array(MOST.bodies * 4);
  const uniforms = device.createBuffer({
    size: uniform.byteLength,
    usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination,
  });
  const scars = new Float32Array(SCAR_SIDE * SCAR_SIDE * 2);
  // Keep row padding out of the browser's upload copy, especially on a phone. writeTexture
  // snapshots its input, so the same 128 KiB staging area serves every dirty cell.
  const patch = new Float32Array(SCAR_STRIDE * SCAR_STRIDE * 2);
  const smoke = device.createTexture({
    size: [128, 32],
    format: 'r8unorm',
    usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination,
  });
  device.queue.writeTexture({ texture: smoke }, smokeTiles(), { bytesPerRow: 128 }, [128, 32]);
  const scarred = device.createTexture({
    size: [SCAR_SIDE, SCAR_SIDE],
    format: 'rg32float',
    usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination,
  });
  const group = device.createBindGroup({
    layout,
    entries: [
      { binding: 0, resource: { buffer: uniforms } },
      { binding: 1, resource: scarred.createView() },
      { binding: 2, resource: smoke.createView() },
    ],
  });
  const batches = [
    { cards: new Cards(DUST_FLOATS, 1600), pipeline: shard, corners: 24 },
    { cards: new Cards(DUST_FLOATS, 9000), pipeline: dust, corners: 4 },
    { cards: new Cards(FLAME_FLOATS, 2600), pipeline: flame, corners: 4 },
    { cards: new Cards(SKY_FLOATS, 400), pipeline: sky, corners: 4 },
    { cards: new Cards(FLAME_FLOATS, 700), pipeline: heat, corners: 4 },
  ].map((batch) => ({ ...batch, buffer: null as GPUBuffer | null }));
  /** The jet's small picture, made again when the screen's shape changes. */
  let small: { wide: number; view: GPUTextureView; group: GPUBindGroup; texture: GPUTexture } | null = null;
  const smooth = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
  let ship: { readonly group: GPUBindGroup; readonly textures: readonly GPUTexture[] } | null = null;

  /** A picture of the vessel on the GPU, with its smaller copies. */
  function picture(source: ImageBitmap): GPUTexture {
    const { width, height } = source;
    const texture = device.createTexture({
      size: [width, height],
      mipLevelCount: levels(width, height),
      format: 'rgba8unorm',
      usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination | TEXTURE_USAGE.renderAttachment,
    });
    device.queue.copyExternalImageToTexture({ source }, { texture, premultipliedAlpha: true }, [width, height]);
    const encoder = device.createCommandEncoder();
    mipmaps(encoder, texture);
    device.queue.submit([encoder.finish()]);
    return texture;
  }

  const [shards, clouds, flames, streaks, lengths] = batches.map(({ cards }) => cards) as [
    Cards,
    Cards,
    Cards,
    Cards,
    Cards,
  ];
  const jet = Object.assign(lengths, { behind: 0 });
  /** The ground as it is with no strike on it: no scorch, and the full light of day. */
  function rest(): void {
    uniform.fill(0);
    uniform.fill(-1, STRIKE_AT.scorch, STRIKE_AT.decks);
    uniform[STRIKE_AT.misc + 3] = 1;
  }
  rest();
  let sailing = false;
  let bodies = 0;
  const layer: StrikePasses & { view: StrikeView } = {
    view: { eye: [0, 0, 0], right: [1, 0, 0], up: [0, 1, 0], ahead: [0, 0, -1], pixel: 0.002 },
    layout,
    group,
    shards,
    dust: clouds,
    flames,
    sky: streaks,
    jet,
    uniform,
    scars,
    shown: false,
    air: new Float32Array(AIR.floats - AIR.at),
    // The strength of the first place: the rest follow it.
    hot: () => (sailing && layer.air[3]! > 0 ? layer.air : undefined),
    see({ x, y, z }, { R, U, F }, pixel, planes, visibility) {
      // All but the farthest plane: the field goes on past it, until haze hides its ground at `visibility`.
      const sides = () => planes().slice(0, 5);
      layer.view = { eye: [x, y, z], right: R, up: U, ahead: F, pixel, sides, visibility };
    },
    scarred(top, rows, left, width) {
      const stride = width * 2;
      for (let j = 0; j < rows; j++) {
        const at = ((top + j) * SCAR_SIDE + left) * 2;
        patch.set(scars.subarray(at, at + stride), j * stride);
      }
      device.queue.writeTexture(
        { texture: scarred, origin: [left, top] },
        patch.subarray(0, stride * rows),
        { bytesPerRow: width * 8 },
        [width, rows],
      );
    },
    vessel(hullPicture, lamps) {
      const textures = [picture(hullPicture), picture(lamps)];
      const entries = [...textures.map((texture) => texture.createView()), smooth].map((resource, binding) => ({
        binding,
        resource,
      }));
      for (const old of ship?.textures ?? []) old.destroy();
      ship = { textures, group: device.createBindGroup({ layout: hullLayout, entries }) };
    },
    went(body) {
      if (bodies === MOST.bodies) return 0;
      reached.set(body, bodies * 4);
      return ++bodies;
    },
    upload() {
      sailing = layer.shown;
      layer.shown = false;
      if (!sailing) rest();
      uniform.set(reached, STRIKE_AT.bodies);
      bodies = 0;
      device.queue.writeBuffer(uniforms, 0, uniform);
      for (const batch of batches) {
        const { cards } = batch;
        if (!cards.count) continue;
        if (!batch.buffer || batch.buffer.size < cards.data.byteLength) {
          batch.buffer?.destroy();
          batch.buffer = device.createBuffer({
            size: cards.data.byteLength,
            usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination,
          });
        }
        device.queue.writeBuffer(batch.buffer, 0, cards.data, 0, cards.count * cards.floats);
      }
    },
    heat(encoder, frameGroup, width, height) {
      const { buffer } = batches.at(-1)!;
      if (!jet.count || !buffer) return;
      const wide = Math.ceil((JET_ROWS * width) / height);
      if (small?.wide !== wide) {
        small?.texture.destroy();
        const texture = device.createTexture({
          size: [wide, JET_ROWS],
          format: JET_FORMAT,
          usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.renderAttachment,
        });
        const view = texture.createView();
        const entries = [{ binding: 0, resource: view }];
        small = { wide, texture, view, group: device.createBindGroup({ layout: jetLayout, entries }) };
      }
      const pass = encoder.beginRenderPass({
        ...timing(stamps),
        colorAttachments: [{ view: small.view, loadOp: 'clear', clearValue: [0, 0, 0, 0], storeOp: 'store' }],
      });
      pass.setPipeline(heat);
      pass.setBindGroup(0, frameGroup);
      pass.setBindGroup(1, group);
      pass.setVertexBuffer(0, buffer);
      pass.draw(4, jet.count);
      pass.end();
    },
    behind(pass) {
      if (!sailing || !ship) return false;
      pass.setPipeline(hull);
      pass.setBindGroup(1, group);
      pass.setBindGroup(2, ship.group);
      pass.draw(4);
      return true;
    },
    over(pass) {
      pass.setBindGroup(1, group);
      for (const { cards, buffer, pipeline, corners } of batches) {
        // The jet goes in among the flames, over those behind it.
        const parted = cards === flames && jet.count > 0;
        const first = parted ? Math.min(jet.behind, cards.count) : cards.count;
        const some = (from: number, to: number) => {
          if (cards === jet || to <= from || !buffer) return;
          pass.setPipeline(pipeline);
          pass.setVertexBuffer(0, buffer);
          pass.draw(corners, to - from, 0, from);
        };
        some(0, first);
        if (parted && small) {
          pass.setPipeline(laid);
          pass.setBindGroup(2, small.group);
          pass.draw(4);
        }
        some(first, cards.count);
        cards.count = 0;
      }
    },
  };
  return layer;
}
