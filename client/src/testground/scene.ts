// The testground's world drawn: the sky, then the field and the course's blocks against a depth buffer, which the
// figure's card is drawn into after them, each of its texels at its own depth. The scene's uniform also holds the
// view the card is drawn by.
import { rampOf, type Palette } from '../forge/palette.ts';
import { BUFFER_USAGE, SHADER_STAGE, TEXTURE_USAGE } from '../gpu/usage.ts';
import type { Seen } from './camera.ts';
import { SCENE_FLOATS, SCENE_SHADER } from './sceneShader.ts';
import type { Block } from '../rules/walker.ts';

/** The scene's depth buffer's format, which the card draws into too. */
export const DEPTH_FORMAT: GPUTextureFormat = 'depth32float';
/** The way toward the one light: from in front of the course (south of it), a little east, and above. */
const LIGHT = (() => {
  const way = [0.25, 0.6, 1];
  const length = Math.hypot(...way);
  return way.map((part) => part / length);
})();
/** Floats a vertex: its place, its face's normal, and whether it is the floor (0) or a block (1). */
const VERTEX_FLOATS = 7;

/** The floor, `field` metres each way from the course, and the blocks' faces but their undersides, as triangles. */
export function solids(blocks: readonly Block[], field: number): Float32Array {
  const vertices: number[] = [];
  const face = (corners: readonly (readonly [number, number, number])[], normal: readonly number[], kind: number) => {
    for (const corner of [0, 1, 2, 0, 2, 3]) vertices.push(...(corners[corner] ?? [0, 0, 0]), ...normal, kind);
  };
  face(
    [
      [-field, -field, 0],
      [field, -field, 0],
      [field, field, 0],
      [-field, field, 0],
    ],
    [0, 0, 1],
    0,
  );
  for (const { minX: west, minY: north, maxX: east, maxY: south, top, bottom: low } of blocks) {
    face(
      [
        [west, north, top],
        [east, north, top],
        [east, south, top],
        [west, south, top],
      ],
      [0, 0, 1],
      1,
    );
    face(
      [
        [west, north, low],
        [east, north, low],
        [east, north, top],
        [west, north, top],
      ],
      [0, -1, 0],
      1,
    );
    face(
      [
        [west, south, low],
        [east, south, low],
        [east, south, top],
        [west, south, top],
      ],
      [0, 1, 0],
      1,
    );
    face(
      [
        [west, north, low],
        [west, south, low],
        [west, south, top],
        [west, north, top],
      ],
      [-1, 0, 0],
      1,
    );
    face(
      [
        [east, north, low],
        [east, south, low],
        [east, south, top],
        [east, north, top],
      ],
      [1, 0, 0],
      1,
    );
  }
  return new Float32Array(vertices);
}

/** The scene's uniform for the view `seen` on a canvas `aspect` wide for its height, the ramps from `palette`. */
export function packScene(seen: Seen, aspect: number, palette: Palette): Float32Array {
  const values = new Float32Array(SCENE_FLOATS);
  values.set(seen.matrix, 0);
  const tall = Math.tan(seen.fov / 2);
  values.set([...seen.eye, 0, ...seen.forward, tall, ...seen.right, tall * aspect, ...seen.up, 0, ...LIGHT, 0], 16);
  ['indigo', 'slate', 'gunmetal'].forEach((name, ramp) =>
    rampOf(palette, name).forEach((rgb, step) =>
      values.set([...rgb.map((part) => part / 255), 1], 36 + (ramp * 16 + step) * 4),
    ),
  );
  return values;
}

export class SceneDraw {
  readonly buffer: GPUBuffer;
  private readonly device: GPUDevice;
  private readonly sky: GPURenderPipeline;
  private readonly solid: GPURenderPipeline;
  private readonly group: GPUBindGroup;
  private readonly vertices: GPUBuffer;
  private readonly count: number;
  private depth: GPUTexture | null = null;

  static async create(device: GPUDevice, format: GPUTextureFormat, blocks: readonly Block[], field: number) {
    const module = device.createShaderModule({ code: SCENE_SHADER });
    const layout = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: SHADER_STAGE.vertex | SHADER_STAGE.fragment, buffer: {} }],
    });
    const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] });
    const attributes: GPUVertexAttribute[] = [
      { shaderLocation: 0, offset: 0, format: 'float32x3' },
      { shaderLocation: 1, offset: 12, format: 'float32x3' },
      { shaderLocation: 2, offset: 24, format: 'float32' },
    ];
    const [sky, solid] = await Promise.all([
      device.createRenderPipelineAsync({
        layout: pipelineLayout,
        vertex: { module, entryPoint: 'sky_vertex' },
        fragment: { module, entryPoint: 'sky_texel', targets: [{ format }] },
        depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'always' },
      }),
      device.createRenderPipelineAsync({
        layout: pipelineLayout,
        vertex: { module, entryPoint: 'solid_vertex', buffers: [{ arrayStride: VERTEX_FLOATS * 4, attributes }] },
        fragment: { module, entryPoint: 'solid_texel', targets: [{ format }] },
        depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'less' },
      }),
    ]);
    return new SceneDraw(device, layout, sky, solid, solids(blocks, field));
  }

  private constructor(
    device: GPUDevice,
    layout: GPUBindGroupLayout,
    sky: GPURenderPipeline,
    solid: GPURenderPipeline,
    mesh: Float32Array,
  ) {
    [this.device, this.sky, this.solid] = [device, sky, solid];
    this.buffer = device.createBuffer({
      size: SCENE_FLOATS * 4,
      usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination,
    });
    this.group = device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: this.buffer } }] });
    this.vertices = device.createBuffer({
      size: mesh.byteLength,
      usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination,
    });
    device.queue.writeBuffer(this.vertices, 0, mesh);
    this.count = mesh.length / VERTEX_FLOATS;
  }

  /** Begins the frame's pass into `target`, the view written from `scene`, and draws the world: the pass is left
   *  open for the figure. */
  begin(encoder: GPUCommandEncoder, target: GPUTexture, scene: Float32Array): GPURenderPassEncoder {
    this.device.queue.writeBuffer(this.buffer, 0, scene);
    const depth = this.depthFor(target);
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        { view: target.createView(), clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' },
      ],
      depthStencilAttachment: {
        view: depth.createView(),
        depthClearValue: 1,
        depthLoadOp: 'clear',
        depthStoreOp: 'store',
      },
    });
    pass.setBindGroup(0, this.group);
    pass.setPipeline(this.sky);
    pass.draw(3);
    pass.setPipeline(this.solid);
    pass.setVertexBuffer(0, this.vertices);
    pass.draw(this.count);
    return pass;
  }

  /** The depth buffer, made again whenever the canvas's size changes. */
  private depthFor(target: GPUTexture): GPUTexture {
    const kept = this.depth;
    if (kept && kept.width === target.width && kept.height === target.height) return kept;
    kept?.destroy();
    this.depth = this.device.createTexture({
      size: [target.width, target.height],
      format: DEPTH_FORMAT,
      usage: TEXTURE_USAGE.renderAttachment,
    });
    return this.depth;
  }
}
