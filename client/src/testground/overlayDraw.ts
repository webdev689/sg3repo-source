// The crosshair and the sights' marks as the GPU draws them: last in the scene's pass, over everything, each mark a
// quad shaded by its distance from the shape's edge (a disc, a ring or part of one, a bar), soft by its own measure and
// clipped to its ellipse where it has one. Laid in canvas pixels, so a CSS pixel's line stays that thin on any screen.
import { BUFFER_USAGE, SHADER_STAGE } from '../gpu/usage.ts';
import type { Drawn } from './crosshair.ts';

/** A mark's numbers: its kind, softness, two points (a middle, or a bar's ends; a ring's arc as the second), radius,
 *  width, colour and cover, then its clip (an ellipse's middle and half sides; none while its half width is 0). */
export const OVERLAY_FLOATS = 16;
const KINDS = { disc: 0, ring: 1, bar: 2 } as const;

/** `marks` as the shader reads them, one instance each. */
export function packOverlay(marks: readonly Drawn[]): Float32Array {
  const out = new Float32Array(marks.length * OVERLAY_FLOATS);
  marks.forEach((mark, index) => {
    const [first, second, radius, width] =
      mark.kind === 'bar'
        ? [mark.from, mark.to, 0, mark.width]
        : mark.kind === 'ring'
          ? [mark.at, mark.arc, mark.radius, mark.width]
          : [mark.at, [0, 1] as const, mark.radius, 0];
    out.set(
      [KINDS[mark.kind], mark.soft, ...first, ...second, radius, width, ...mark.colour, ...mark.clip],
      index * OVERLAY_FLOATS,
    );
  });
  return out;
}

export const SHADER = /* wgsl */ `
@group(0) @binding(0) var<uniform> canvas: vec4f;

struct Mark {
  @location(0) kind_soft: vec2f,
  @location(1) first: vec2f,
  @location(2) second: vec2f,
  @location(3) radius_width: vec2f,
  @location(4) colour: vec4f,
  @location(5) clip: vec4f,
}

struct Shaded {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(flat) kind_soft: vec2f,
  @location(1) @interpolate(flat) first: vec2f,
  @location(2) @interpolate(flat) second: vec2f,
  @location(3) @interpolate(flat) radius_width: vec2f,
  @location(4) @interpolate(flat) colour: vec4f,
  @location(5) @interpolate(flat) clip: vec4f,
}

const CORNERS = array<vec2f, 6>(vec2f(0, 0), vec2f(1, 0), vec2f(1, 1), vec2f(0, 0), vec2f(1, 1), vec2f(0, 1));
const TURN = 6.283185307;

@vertex fn overlay_vertex(mark: Mark, @builtin(vertex_index) corner: u32) -> Shaded {
  // The quad holds the whole shape and its soft edge, a pixel to spare.
  let reach = mark.radius_width.x + mark.radius_width.y * 0.5 + mark.kind_soft.y + 1.0;
  var low = mark.first - vec2f(reach);
  var high = mark.first + vec2f(reach);
  if (mark.kind_soft.x > 1.5) {
    low = min(mark.first, mark.second) - vec2f(reach);
    high = max(mark.first, mark.second) + vec2f(reach);
  }
  let at = mix(low, high, CORNERS[corner]);
  var out: Shaded;
  out.position = vec4f(at.x / canvas.x * 2.0 - 1.0, 1.0 - at.y / canvas.y * 2.0, 0.0, 1.0);
  out.kind_soft = mark.kind_soft;
  out.first = mark.first;
  out.second = mark.second;
  out.radius_width = mark.radius_width;
  out.colour = mark.colour;
  out.clip = mark.clip;
  return out;
}

@fragment fn overlay_texel(mark: Shaded) -> @location(0) vec4f {
  let at = mark.position.xy;
  let kind = mark.kind_soft.x;
  let from_middle = at - mark.first;
  var edge = length(from_middle) - mark.radius_width.x;
  if (kind > 0.5 && kind < 1.5) {
    edge = abs(length(from_middle) - mark.radius_width.x) - mark.radius_width.y * 0.5;
    // Turns clockwise from the top, the canvas's y running down; a part ring ends square, as a stroke's butt does.
    let turn = fract(atan2(from_middle.x, -from_middle.y) / TURN + 1.0);
    if (mark.second.y - mark.second.x < 1.0 && (turn < mark.second.x || turn > mark.second.y)) { discard; }
  } else if (kind > 1.5) {
    let way = mark.second - mark.first;
    let share = clamp(dot(from_middle, way) / max(dot(way, way), 1e-6), 0.0, 1.0);
    edge = length(from_middle - way * share) - mark.radius_width.y * 0.5;
  }
  if (mark.clip.z > 0.0) {
    let inside = (at - mark.clip.xy) / mark.clip.zw;
    if (dot(inside, inside) > 1.0) { discard; }
  }
  let cover = mark.colour.a * clamp(0.5 - edge / max(mark.kind_soft.y, 0.01), 0.0, 1.0);
  if (cover <= 0.0) { discard; }
  return vec4f(mark.colour.rgb * cover, cover);
}
`;

export class OverlayDraw {
  private buffer: GPUBuffer | null = null;
  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  private readonly group: GPUBindGroup;
  private readonly canvas: GPUBuffer;

  /** The overlay drawn into the scene's pass on `format`, whose depth (`depthFormat`) it neither tests nor writes. */
  static async create(device: GPUDevice, format: GPUTextureFormat, depthFormat: GPUTextureFormat) {
    const layout = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: SHADER_STAGE.vertex, buffer: {} }],
    });
    const module = device.createShaderModule({ code: SHADER });
    const blend = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } as const;
    const pipeline = await device.createRenderPipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      vertex: {
        module,
        entryPoint: 'overlay_vertex',
        buffers: [
          {
            arrayStride: OVERLAY_FLOATS * 4,
            stepMode: 'instance',
            attributes: [
              ...[0, 1, 2, 3].map((location) => ({
                shaderLocation: location,
                offset: location * 8,
                format: 'float32x2' as const,
              })),
              { shaderLocation: 4, offset: 32, format: 'float32x4' },
              { shaderLocation: 5, offset: 48, format: 'float32x4' },
            ],
          },
        ],
      },
      fragment: { module, entryPoint: 'overlay_texel', targets: [{ format, blend: { color: blend, alpha: blend } }] },
      depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'always' },
    });
    const canvas = device.createBuffer({ size: 16, usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination });
    const group = device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: canvas } }] });
    return new OverlayDraw(device, pipeline, group, canvas);
  }

  private constructor(device: GPUDevice, pipeline: GPURenderPipeline, group: GPUBindGroup, canvas: GPUBuffer) {
    [this.device, this.pipeline, this.group, this.canvas] = [device, pipeline, group, canvas];
  }

  /** Draws `marks` into `pass`, last, on a canvas `width` by `height` pixels. */
  draw(pass: GPURenderPassEncoder, marks: readonly Drawn[], width: number, height: number): void {
    if (marks.length === 0) return;
    const packed = packOverlay(marks);
    if (!this.buffer || this.buffer.size < packed.byteLength) {
      this.buffer?.destroy();
      const size = Math.max(1024, 2 ** Math.ceil(Math.log2(packed.byteLength)));
      this.buffer = this.device.createBuffer({ size, usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination });
    }
    this.device.queue.writeBuffer(this.buffer, 0, packed);
    this.device.queue.writeBuffer(this.canvas, 0, new Float32Array([width, height, 0, 0]));
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.group);
    pass.setVertexBuffer(0, this.buffer);
    pass.draw(6, marks.length);
  }
}
