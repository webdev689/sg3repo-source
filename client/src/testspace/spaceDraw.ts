// The testspace drawn on the GPU: the small view cleared to space, its flat things and its sprites drawn into it
// against one depth buffer, then laid on the canvas whole pixels at a time.
import type { ShipSheets } from '../forge/shipSheets.ts';
import { BUFFER_USAGE, SHADER_STAGE, TEXTURE_USAGE } from '../gpu/usage.ts';
import { type Flat, VERTEX_FLOATS } from './flat.ts';
import { LAY_SHADER, PAINT_FLOATS, SPACE_SHADER, SPRITE_FLOATS } from './spaceShader.ts';

const DEPTH_FORMAT: GPUTextureFormat = 'depth32float';
const SMALL_FORMAT: GPUTextureFormat = 'rgba8unorm';
/** Space's own colour, under everything: the darkest of the indigo ramp, close to black. */
const SPACE = { r: 0x06 / 255, g: 0x07 / 255, b: 0x0d / 255, a: 1 };

/** The small view's size, and how many canvas pixels each of its pixels spans. */
export interface Small {
  readonly width: number;
  readonly height: number;
  readonly scale: number;
}

/** The view for a canvas `width` by `height`: as near `tall` pixels down it as whole canvas pixels allow. */
export function smallFor(width: number, height: number, tall: number): Small {
  const scale = Math.max(1, Math.round(height / tall));
  return { width: Math.max(1, Math.ceil(width / scale)), height: Math.max(1, Math.ceil(height / scale)), scale };
}

/** What a frame draws: the view, the paint's uniform, the flat things, and the sprites (`SPRITE_FLOATS` each). */
export interface SpaceFrame {
  readonly small: Small;
  readonly paint: Float32Array;
  readonly flat: Flat;
  readonly sprites: Float32Array;
}

/** A vertex buffer holding `data`, grown when it outgrows the last. */
class Grown {
  private buffer: GPUBuffer | null = null;
  private readonly device: GPUDevice;

  constructor(device: GPUDevice) {
    this.device = device;
  }

  fill(data: Float32Array): GPUBuffer | null {
    if (data.length === 0) return null;
    if (!this.buffer || this.buffer.size < data.byteLength) {
      this.buffer?.destroy();
      const size = 2 ** Math.ceil(Math.log2(Math.max(data.byteLength, 256)));
      this.buffer = this.device.createBuffer({ size, usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination });
    }
    this.device.queue.writeBuffer(this.buffer, 0, data);
    return this.buffer;
  }
}

type Pipelines = Readonly<Record<'points' | 'lines' | 'triangles' | 'sprites' | 'lay', GPURenderPipeline>>;

export class SpaceDraw {
  private readonly device: GPUDevice;
  private readonly pipelines: Pipelines;
  private readonly uniform: GPUBuffer;
  private readonly layUniform: GPUBuffer;
  private readonly group: GPUBindGroup;
  private readonly buffers: { points: Grown; lines: Grown; triangles: Grown; sprites: Grown };
  private targets: { small: GPUTexture; depth: GPUTexture; lay: GPUBindGroup } | null = null;

  static async create(device: GPUDevice, format: GPUTextureFormat, sheets: ShipSheets | null): Promise<SpaceDraw> {
    const module = device.createShaderModule({ code: SPACE_SHADER });
    const layModule = device.createShaderModule({ code: LAY_SHADER });
    const group = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: SHADER_STAGE.vertex | SHADER_STAGE.fragment, buffer: {} },
        {
          binding: 1,
          visibility: SHADER_STAGE.fragment,
          texture: { viewDimension: '2d-array', sampleType: 'unfilterable-float' },
        },
        {
          binding: 2,
          visibility: SHADER_STAGE.fragment,
          texture: { viewDimension: '2d-array', sampleType: 'unfilterable-float' },
        },
      ],
    });
    const layout = device.createPipelineLayout({ bindGroupLayouts: [group] });
    const depthStencil: GPUDepthStencilState = {
      format: DEPTH_FORMAT,
      depthWriteEnabled: true,
      depthCompare: 'less-equal',
    };
    const flat = (topology: GPUPrimitiveTopology) =>
      device.createRenderPipelineAsync({
        layout,
        vertex: {
          module,
          entryPoint: 'flat_vertex',
          buffers: [
            {
              arrayStride: VERTEX_FLOATS * 4,
              attributes: [
                { shaderLocation: 0, offset: 0, format: 'float32x2' },
                { shaderLocation: 1, offset: 8, format: 'float32' },
                { shaderLocation: 2, offset: 12, format: 'float32x3' },
              ],
            },
          ],
        },
        fragment: { module, entryPoint: 'flat_texel', targets: [{ format: SMALL_FORMAT }] },
        primitive: { topology },
        depthStencil,
      });
    const [points, lines, triangles, sprites, lay] = await Promise.all([
      flat('point-list'),
      flat('line-list'),
      flat('triangle-list'),
      device.createRenderPipelineAsync({
        layout,
        vertex: {
          module,
          entryPoint: 'sprite_vertex',
          buffers: [
            {
              arrayStride: SPRITE_FLOATS * 4,
              stepMode: 'instance',
              attributes: [
                { shaderLocation: 0, offset: 0, format: 'float32x4' },
                { shaderLocation: 1, offset: 16, format: 'float32x4' },
                { shaderLocation: 2, offset: 32, format: 'float32x4' },
              ],
            },
          ],
        },
        fragment: { module, entryPoint: 'sprite_texel', targets: [{ format: SMALL_FORMAT }] },
        primitive: { topology: 'triangle-strip' },
        depthStencil,
      }),
      device.createRenderPipelineAsync({
        layout: 'auto',
        vertex: { module: layModule, entryPoint: 'lay_vertex' },
        fragment: { module: layModule, entryPoint: 'lay_texel', targets: [{ format }] },
      }),
    ]);
    const pages = sheets ?? {
      colour: device.createTexture({ size: [1, 1, 1], format: 'rgba8unorm', usage: TEXTURE_USAGE.textureBinding }),
      depth: device.createTexture({ size: [1, 1, 1], format: 'rgba8unorm', usage: TEXTURE_USAGE.textureBinding }),
    };
    return new SpaceDraw(device, group, pages, { points, lines, triangles, sprites, lay });
  }

  private constructor(device: GPUDevice, groupLayout: GPUBindGroupLayout, pages: ShipSheets, pipelines: Pipelines) {
    [this.device, this.pipelines] = [device, pipelines];
    const uniform = (floats: number) =>
      device.createBuffer({ size: floats * 4, usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination });
    [this.uniform, this.layUniform] = [uniform(PAINT_FLOATS), uniform(4)];
    this.group = device.createBindGroup({
      layout: groupLayout,
      entries: [
        { binding: 0, resource: { buffer: this.uniform } },
        { binding: 1, resource: pages.colour.createView({ dimension: '2d-array' }) },
        { binding: 2, resource: pages.depth.createView({ dimension: '2d-array' }) },
      ],
    });
    const grown = () => new Grown(device);
    this.buffers = { points: grown(), lines: grown(), triangles: grown(), sprites: grown() };
  }

  /** Draws `frame` into the canvas's texture `target`. */
  draw(encoder: GPUCommandEncoder, target: GPUTexture, frame: SpaceFrame): void {
    const { small } = frame;
    const targets = this.targetsFor(small);
    this.device.queue.writeBuffer(this.uniform, 0, frame.paint);
    const offset = [(target.width - small.width * small.scale) / 2, (target.height - small.height * small.scale) / 2];
    this.device.queue.writeBuffer(this.layUniform, 0, new Float32Array([small.scale, ...offset.map(Math.floor), 0]));
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view: targets.small.createView(), clearValue: SPACE, loadOp: 'clear', storeOp: 'store' }],
      depthStencilAttachment: {
        view: targets.depth.createView(),
        depthClearValue: 1,
        depthLoadOp: 'clear',
        depthStoreOp: 'discard',
      },
    });
    pass.setBindGroup(0, this.group);
    for (const kind of ['points', 'lines', 'triangles'] as const) {
      const count = frame.flat[kind].count;
      const buffer = this.buffers[kind].fill(frame.flat[kind].take());
      if (!buffer) continue;
      pass.setPipeline(this.pipelines[kind]);
      pass.setVertexBuffer(0, buffer);
      pass.draw(count);
    }
    const sprites = this.buffers.sprites.fill(frame.sprites);
    if (sprites) {
      pass.setPipeline(this.pipelines.sprites);
      pass.setVertexBuffer(0, sprites);
      pass.draw(4, frame.sprites.length / SPRITE_FLOATS);
    }
    pass.end();
    const lay = encoder.beginRenderPass({
      colorAttachments: [
        { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' },
      ],
    });
    lay.setPipeline(this.pipelines.lay);
    lay.setBindGroup(0, targets.lay);
    lay.draw(3);
    lay.end();
  }

  /** The small view and its depth, made again whenever its size changes. */
  private targetsFor(small: Small) {
    const kept = this.targets;
    if (kept && kept.small.width === small.width && kept.small.height === small.height) return kept;
    kept?.small.destroy();
    kept?.depth.destroy();
    const texture = (format: GPUTextureFormat, usage: number) =>
      this.device.createTexture({ size: [small.width, small.height], format, usage });
    const view = texture(SMALL_FORMAT, TEXTURE_USAGE.renderAttachment | TEXTURE_USAGE.textureBinding);
    const lay = this.device.createBindGroup({
      layout: this.pipelines.lay.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.layUniform } },
        { binding: 1, resource: view.createView() },
      ],
    });
    this.targets = { small: view, depth: texture(DEPTH_FORMAT, TEXTURE_USAGE.renderAttachment), lay };
    return this.targets;
  }
}
