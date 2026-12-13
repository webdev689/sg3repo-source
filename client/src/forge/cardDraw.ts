// A figure's card drawn on the GPU: the layers' strip textures bound beside one uniform that says where the card
// stands, which cell of each strip shows and what light a shot casts on it, and the stack shader does the rest, the
// palette bound beside the scene. A card stands in the world, or lies on the design screen, as first person's hands do.
import { BUFFER_USAGE, SHADER_STAGE, TEXTURE_USAGE } from '../gpu/usage.ts';
import { type CardLit, packPalette, PALETTE_FLOATS, UNLIT } from './cardLight.ts';
import type { Cell } from './looks.ts';
import type { Palette } from './palette.ts';
import type { SkinSwap } from './stack.ts';
import { CARD_FLOATS, MOST_LAYERS, STACK_SHADER } from './stackShader.ts';
import { PIXELS_PER_METRE } from './views.ts';

/** A layer as a card stacks it: its strips' texture (the colour, then the depth below it, `stripHeight` down), its
 *  cell in the move, its weights in depth units, and the mark of the texels whose skin is swapped (0 for none). */
export interface CardLayer {
  readonly texture: GPUTexture;
  readonly stripHeight: number;
  readonly cell: Cell;
  readonly order: number;
  readonly cover: number;
  readonly under: number;
  readonly skin: number;
}

/** One card: the box its layers fill about the root, the view and frame shown, whether mirrored, its layers bottom
 *  first, how a depth texel counts metres, the skin's swap, and the parts whose skin a worn layer hides (looks.ts
 *  `hiddenParts`; none where not given). */
export interface CardJob {
  readonly box: Cell;
  readonly view: number;
  readonly frame: number;
  readonly mirrored: boolean;
  readonly layers: readonly CardLayer[];
  readonly depth: { readonly base: number; readonly scale: number };
  readonly skin: SkinSwap;
  readonly hides?: number;
}

/** Where a card is drawn: standing on its feet in the world, turned to the eye; or on the design screen, the box's
 *  top left at `at` (design pixels) on a screen `design` big, nothing drawn inside the ellipse `cut` (its middle and
 *  half sizes, design pixels) where one is given. */
export type CardPlace =
  | {
      readonly kind: 'world';
      readonly feet: readonly [number, number, number];
      readonly eye: readonly [number, number];
    }
  | {
      readonly kind: 'screen';
      readonly at: readonly [number, number];
      readonly design: readonly [number, number];
      readonly cut?: readonly [number, number, number, number];
    };

/** The card's uniform for `job` drawn at `place`, lit by `lit` in the palette's `shot`th ramp, as the stack shader
 *  reads it. */
export function packCard(job: CardJob, place: CardPlace, lit: CardLit = UNLIT, shot = 0): Float32Array {
  const values = new Float32Array(CARD_FLOATS);
  const put = (row: number, ...four: number[]) => values.set(four, row * 4);
  const mirrored = job.mirrored ? 1 : 0;
  if (place.kind === 'world') {
    const [x, y, z] = place.feet;
    const [awayX, awayY] = [x - place.eye[0], y - place.eye[1]];
    const length = Math.hypot(awayX, awayY);
    const [towardX, towardY] = length > 1e-6 ? [awayX / length, awayY / length] : [0, -1];
    put(0, x, y, z, mirrored);
    put(1, -towardY, towardX, 0, 1 / PIXELS_PER_METRE);
    put(2, towardX, towardY, 0, job.hides ?? 0);
  } else {
    put(0, 0, 0, 0, mirrored);
    put(2, 0, 0, 0, job.hides ?? 0);
    put(5, place.at[0], place.at[1], place.design[0], place.design[1]);
    put(39 + MOST_LAYERS * 3, ...(place.cut ?? [0, 0, 0, 0]));
  }
  const layers = job.layers.slice(0, MOST_LAYERS);
  put(3, job.box.cell[0], job.box.cell[1], job.box.root[0], job.box.root[1]);
  put(4, job.depth.base, job.depth.scale, layers.length, job.view >= 2 ? 1 : 0);
  for (let rung = 0; rung < 16; rung++) {
    put(6 + rung, ...(job.skin.from[rung] ?? [0, 0, 0]), 0);
    put(22 + rung, ...(job.skin.to[rung] ?? [0, 0, 0]), 0);
  }
  layers.forEach((layer, index) => {
    const [width, height] = layer.cell.cell;
    const shift = [layer.cell.root[0] - job.box.root[0], layer.cell.root[1] - job.box.root[1]];
    const column = Math.min(job.frame, layer.cell.frames - 1) * width;
    const row = 38 + index * 3;
    put(row, width, height, shift[0] ?? 0, shift[1] ?? 0);
    put(row + 1, column, job.view * height, layer.stripHeight, layer.skin);
    put(row + 2, layer.order, layer.cover, layer.under, 0);
  });
  put(38 + MOST_LAYERS * 3, lit.lift, lit.tint, lit.flare, shot);
  return values;
}

/** Draws cards: one pipeline for the world, tested against the scene's depth, and one for the design screen, over
 *  everything. Both read the scene's view from the buffer the scene keeps (its first 64 bytes), and `palette`, its
 *  ramp `shot` the one a shot's light tints in. */
export class CardDraw {
  readonly device: GPUDevice;
  readonly cardLayout: GPUBindGroupLayout;
  readonly sceneGroup: GPUBindGroup;
  readonly world: GPURenderPipeline;
  readonly screen: GPURenderPipeline;
  /** What stands in for a layer a card does not stack. */
  readonly blank: GPUTexture;
  /** The palette's ramp a shot's light tints in, by its place among the ramps. */
  readonly shot: number;

  static async create(
    device: GPUDevice,
    format: GPUTextureFormat,
    depthFormat: GPUTextureFormat,
    scene: GPUBuffer,
    palette: Palette,
    shot: string,
  ): Promise<CardDraw> {
    const sceneLayout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: SHADER_STAGE.vertex | SHADER_STAGE.fragment, buffer: {} },
        { binding: 1, visibility: SHADER_STAGE.fragment, buffer: {} },
      ],
    });
    const colours = device.createBuffer({
      size: PALETTE_FLOATS * 4,
      usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination,
    });
    device.queue.writeBuffer(colours, 0, packPalette(palette));
    const texture = { visibility: SHADER_STAGE.fragment, texture: { sampleType: 'unfilterable-float' as const } };
    const cardLayout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: SHADER_STAGE.vertex | SHADER_STAGE.fragment, buffer: {} },
        ...Array.from({ length: MOST_LAYERS }, (_unused, index) => ({ binding: index + 1, ...texture })),
      ],
    });
    const layout = device.createPipelineLayout({ bindGroupLayouts: [sceneLayout, cardLayout] });
    const module = device.createShaderModule({ code: STACK_SHADER });
    const pipeline = (vertex: string, fragment: string, depthWrite: boolean) =>
      device.createRenderPipelineAsync({
        layout,
        vertex: { module, entryPoint: vertex },
        fragment: { module, entryPoint: fragment, targets: [{ format }] },
        depthStencil: {
          format: depthFormat,
          depthWriteEnabled: depthWrite,
          depthCompare: depthWrite ? 'less' : 'always',
        },
      });
    const [world, screen] = await Promise.all([
      pipeline('card_in_world', 'card_in_world_texel', true),
      pipeline('card_on_screen', 'card_on_screen_texel', false),
    ]);
    const sceneGroup = device.createBindGroup({
      layout: sceneLayout,
      entries: [
        { binding: 0, resource: { buffer: scene } },
        { binding: 1, resource: { buffer: colours } },
      ],
    });
    const ramp = Math.max(0, [...palette.keys()].indexOf(shot));
    return new CardDraw(device, cardLayout, sceneGroup, world, screen, ramp);
  }

  private constructor(
    device: GPUDevice,
    cardLayout: GPUBindGroupLayout,
    sceneGroup: GPUBindGroup,
    world: GPURenderPipeline,
    screen: GPURenderPipeline,
    shot: number,
  ) {
    [this.device, this.cardLayout, this.sceneGroup, this.world, this.screen, this.shot] = [
      device,
      cardLayout,
      sceneGroup,
      world,
      screen,
      shot,
    ];
    this.blank = device.createTexture({
      size: [1, 1],
      format: 'rgba8unorm',
      usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination,
    });
  }
}

/** Ids that tell textures apart, so a card's binding is made again only when its textures change. */
const IDS = new WeakMap<GPUTexture, number>();
let lastId = 0;
const idOf = (texture: GPUTexture): number => {
  let id = IDS.get(texture);
  if (id === undefined) IDS.set(texture, (id = ++lastId));
  return id;
};

/** One card drawn each frame, with its own uniform: two cards drawn in one frame need two slots. */
export class CardSlot {
  private readonly draw: CardDraw;
  private readonly uniform: GPUBuffer;
  private group: GPUBindGroup | null = null;
  private key = '';

  constructor(draw: CardDraw) {
    this.draw = draw;
    this.uniform = draw.device.createBuffer({
      size: CARD_FLOATS * 4,
      usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination,
    });
  }

  /** Draws `job` at `place` into `pass`, lit by `lit`. */
  drawn(pass: GPURenderPassEncoder, job: CardJob, place: CardPlace, lit: CardLit = UNLIT): void {
    const { device, blank, cardLayout, sceneGroup } = this.draw;
    device.queue.writeBuffer(this.uniform, 0, packCard(job, place, lit, this.draw.shot));
    const textures = Array.from({ length: MOST_LAYERS }, (_unused, index) => job.layers[index]?.texture ?? blank);
    const key = textures.map(idOf).join();
    if (!this.group || key !== this.key) {
      const entries = textures.map((texture, index) => ({ binding: index + 1, resource: texture.createView() }));
      this.group = device.createBindGroup({
        layout: cardLayout,
        entries: [{ binding: 0, resource: { buffer: this.uniform } }, ...entries],
      });
      this.key = key;
    }
    pass.setPipeline(place.kind === 'world' ? this.draw.world : this.draw.screen);
    pass.setBindGroup(0, sceneGroup);
    pass.setBindGroup(1, this.group);
    pass.draw(6);
  }
}
