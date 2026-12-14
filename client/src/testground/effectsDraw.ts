// The swings' arcs and the shots' marks (tracers and the rifle's flash) as the GPU draws them, in the world after the
// figure: tested against the scene's depth, so the striker's own figure hides what passes behind it, and writing none.
// An arc is pixel art in four hard stops of its ramp, as No Shores' `SWING_WGSL` draws it: whole figure pixels, a
// dithered tail, no blend between stops. A mark is a solid triangle, laid over what is behind or added to it as light.
import { BUFFER_USAGE, SHADER_STAGE } from '../gpu/usage.ts';
import type { Rgb } from '../forge/palette.ts';
import { SWING_FLOATS } from './swingArc.ts';

/** A mark's numbers: x, y, z, then red, green, blue and its cover (below 0: light added, that much). */
export const MARK_FLOATS = 7;

/** The shader, the arc's four stops from dark to white-hot in its second uniform. */
export const EFFECTS_SHADER = /* wgsl */ `
struct Scene { view_projection: mat4x4f }
@group(0) @binding(0) var<uniform> scene: Scene;
// The arc's four stops, dark to white-hot: red, green and blue, and a w nothing reads.
@group(0) @binding(1) var<uniform> swing_ramp: array<vec4f, 4>;

const SWING_ORDER = array<f32, 16>(0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
// How much of a band's lane each of its stops covers, dark to light.
const SWING_COVER = array<f32, 3>(0.4, 0.75, 1.0);

struct SwingOut {
  @builtin(position) position: vec4f,
  @location(0) shape: vec4f,
  @location(1) extra: vec2f,
}

@vertex fn swing_vertex(@location(0) world: vec3f, @location(1) shape: vec4f, @location(2) extra: vec2f) -> SwingOut {
  return SwingOut(scene.view_projection * vec4f(world, 1.0), shape, extra);
}

fn swing_hash(value: f32) -> f32 {
  return fract(sin(value * 127.1 + 311.7) * 43758.5453);
}

// The ordered dither's threshold at a fragment, its cells a figure pixel ('per' screen pixels) across.
fn swing_dither(position: vec2f, per: f32) -> f32 {
  let cell = vec2u(floor(position / max(per, 1.0))) % 4u;
  return (SWING_ORDER[cell.y * 4u + cell.x] + 0.5) / 16.0;
}

// A streak's tail: whole up to its oldest fifth, then thinning to nothing.
fn swing_tail(age: f32) -> f32 {
  return select(1.0, (1.0 - age) / 0.2, age > 0.8);
}

// The blade's band (stop, cover): the cutting edge, the dark rim past it, and the body's lanes.
fn swing_band(age: f32, across: f32, speed: f32, cells: f32) -> vec2f {
  if (speed < 0.08) { return vec2f(-1.0, 0.0); }
  let column = floor(min(across, 0.999) * cells);
  let at = (column + 0.5) / cells;
  if (at > 0.94) { return vec2f(select(-1.0, 0.0, age < 0.5), 1.0); }
  if (at > 0.86) { return vec2f(select(select(1.0, 2.0, age < 0.6), 3.0, age < 0.3), swing_tail(age)); }
  if (at < 0.3) { return vec2f(-1.0, 0.0); }
  let reach = mix(0.3, 1.0, swing_hash(column));
  let lit = 1.0 - age / max(reach, 0.05);
  if (lit <= 0.0) { return vec2f(-1.0, 0.0); }
  let stop = floor(lit * 2.99);
  return vec2f(stop, SWING_COVER[u32(stop)] * swing_tail(age));
}

// A strip across the tip's path or a thrust's streak (stop, cover): hottest along its middle, dark at its edges.
fn swing_strip(age: f32, across: f32, speed: f32, cells: f32) -> vec2f {
  if (speed < 0.08) { return vec2f(-1.0, 0.0); }
  let column = floor(min(across, 0.999) * cells);
  let middle = 1.0 - abs((column + 0.5) / cells * 2.0 - 1.0);
  var stop = select(-1.0, 0.0, age < 0.55);
  if (middle > 0.7) { stop = select(select(1.0, 2.0, age < 0.6), 3.0, age < 0.3); }
  else if (middle > 0.25) { stop = select(select(0.0, 1.0, age < 0.6), 2.0, age < 0.25); }
  return vec2f(stop, swing_tail(age));
}

// A flare in whole cells (its corner 0 to 1, 'cells' across): a star of four rays and a short cross, its rays as long
// as its strength.
fn swing_flare(corner: vec2f, cells: f32, strength: f32) -> f32 {
  let count = 2.0 * floor(cells / 2.0) + 1.0;
  let half = (count - 1.0) / 2.0;
  let cell = abs(floor(clamp(corner, vec2f(0.0), vec2f(0.999)) * count) - half);
  let far = max(cell.x, cell.y);
  let reach = max(half, 1.0) * clamp(0.5 + 0.5 * strength, 0.4, 1.0);
  if (cell.x + cell.y <= max(reach * 0.18, 0.5)) { return 3.0; }
  if (min(cell.x, cell.y) < 0.5 && far <= reach) {
    return select(select(1.0, 2.0, far < reach * 0.6), 3.0, far < reach * 0.3);
  }
  if (cell.x == cell.y && far <= reach * 0.3) { return 2.0; }
  return -1.0;
}

// Each part cut into whole figure pixels and lit in one stop; a stronger arc burns a stop hotter, a dim one darker.
@fragment fn swing_texel(in: SwingOut) -> @location(0) vec4f {
  let part = u32(round(in.shape.w));
  let strength = in.extra.x;
  let cells = max(in.extra.y, 1.0);
  // Screen pixels to a figure pixel here, measured before any branch.
  let per = 1.0 / max(fwidth(in.shape.y) * cells, 1e-3);
  var shown = vec2f(-1.0, 0.0);
  if (part == 0u) { shown = swing_band(in.shape.x, in.shape.y, in.shape.z, cells); }
  else if (part == 1u) { shown = swing_strip(in.shape.x, in.shape.y, in.shape.z, cells); }
  else { shown = vec2f(swing_flare(in.shape.xy, cells, strength), 1.0); }
  var stop = shown.x;
  if (stop >= 0.0) { stop = min(3.0, stop + clamp(round((strength - 1.0) * 2.0), -3.0, 2.0)); }
  if (stop < 0.0 || swing_dither(in.position.xy, per) >= shown.y) { discard; }
  return vec4f(swing_ramp[u32(stop)].rgb, 1.0);
}

struct MarkOut { @builtin(position) position: vec4f, @location(0) colour: vec4f }

@vertex fn mark_vertex(@location(0) world: vec3f, @location(1) colour: vec4f) -> MarkOut {
  return MarkOut(scene.view_projection * vec4f(world, 1.0), colour);
}

// Laid over what is behind at its cover, or added to it as light: blended as premultiplied colour.
@fragment fn mark_texel(in: MarkOut) -> @location(0) vec4f {
  if (in.colour.a < 0.0) { return vec4f(in.colour.rgb * -in.colour.a, 0.0); }
  return vec4f(in.colour.rgb * in.colour.a, in.colour.a);
}
`;

/** A vertex buffer kept from frame to frame, grown when a frame lays more. */
class Kept {
  private buffer: GPUBuffer | null = null;
  count = 0;

  set(device: GPUDevice, vertices: Float32Array, floats: number): void {
    this.count = vertices.length / floats;
    if (this.count === 0) return;
    if (!this.buffer || this.buffer.size < vertices.byteLength) {
      this.buffer?.destroy();
      const size = Math.max(4096, 2 ** Math.ceil(Math.log2(vertices.byteLength)));
      this.buffer = device.createBuffer({ size, usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination });
    }
    device.queue.writeBuffer(this.buffer, 0, vertices);
  }

  draw(pass: GPURenderPassEncoder, pipeline: GPURenderPipeline): void {
    if (!this.buffer || this.count === 0) return;
    pass.setPipeline(pipeline);
    pass.setVertexBuffer(0, this.buffer);
    pass.draw(this.count);
  }
}

export class EffectsDraw {
  private readonly arcs = new Kept();
  private readonly marks = new Kept();
  private readonly device: GPUDevice;
  private readonly group: GPUBindGroup;
  private readonly swing: GPURenderPipeline;
  private readonly mark: GPURenderPipeline;

  /** The arcs and marks drawn into the scene's pass on `format`, against its depth (`depthFormat`), reading the view
   *  from `scene`'s buffer; an arc burning in `ramp`'s four stops. */
  static async create(
    device: GPUDevice,
    format: GPUTextureFormat,
    depthFormat: GPUTextureFormat,
    scene: GPUBuffer,
    ramp: readonly Rgb[],
  ): Promise<EffectsDraw> {
    const layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: SHADER_STAGE.vertex, buffer: {} },
        { binding: 1, visibility: SHADER_STAGE.fragment, buffer: {} },
      ],
    });
    const module = device.createShaderModule({ code: EFFECTS_SHADER });
    const blend = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } as const;
    const pipeline = (vertex: string, fragment: string, buffers: GPUVertexBufferLayout[]) =>
      device.createRenderPipelineAsync({
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
        vertex: { module, entryPoint: vertex, buffers },
        fragment: { module, entryPoint: fragment, targets: [{ format, blend: { color: blend, alpha: blend } }] },
        depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'less' },
      });
    const [swing, mark] = await Promise.all([
      pipeline('swing_vertex', 'swing_texel', [
        {
          arrayStride: SWING_FLOATS * 4,
          attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x3' },
            { shaderLocation: 1, offset: 12, format: 'float32x4' },
            { shaderLocation: 2, offset: 28, format: 'float32x2' },
          ],
        },
      ]),
      pipeline('mark_vertex', 'mark_texel', [
        {
          arrayStride: MARK_FLOATS * 4,
          attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x3' },
            { shaderLocation: 1, offset: 12, format: 'float32x4' },
          ],
        },
      ]),
    ]);
    // Four stops of four floats.
    const inks = device.createBuffer({ size: 64, usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination });
    device.queue.writeBuffer(inks, 0, new Float32Array(ramp.flatMap((rgb) => [...rgb.map((part) => part / 255), 1])));
    const entries = [scene, inks].map((buffer, binding) => ({ binding, resource: { buffer } }));
    const group = device.createBindGroup({ layout, entries });
    return new EffectsDraw(device, group, swing, mark);
  }

  private constructor(device: GPUDevice, group: GPUBindGroup, swing: GPURenderPipeline, mark: GPURenderPipeline) {
    [this.device, this.group, this.swing, this.mark] = [device, group, swing, mark];
  }

  /** Draws this frame's arcs and marks into `pass`, the scene's, after the figure. */
  draw(pass: GPURenderPassEncoder, arcs: Float32Array, marks: Float32Array): void {
    this.arcs.set(this.device, arcs, SWING_FLOATS);
    this.marks.set(this.device, marks, MARK_FLOATS);
    pass.setBindGroup(0, this.group);
    this.arcs.draw(pass, this.swing);
    this.marks.draw(pass, this.mark);
  }
}
