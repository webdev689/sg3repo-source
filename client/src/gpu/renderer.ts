import type { View } from '../platform/messages.ts';
import { BUFFER_USAGE } from './usage.ts';

/** A body the game holds, where it is in the world: one world unit from the canvas's centre is `Look.unit` CSS
 *  pixels, x to the right and y up. */
export interface Body {
  readonly x: number;
  readonly y: number;
}

/** How bodies are drawn: the ground behind them, each body's marker as a disc of a colour and a radius in CSS pixels,
 *  and the CSS pixels a world unit spans. Colours are red, green and blue from 0 to 1. */
export interface Look {
  readonly ground: readonly [number, number, number];
  readonly marker: readonly [number, number, number];
  readonly markerRadius: number;
  readonly unit: number;
}

// Each body is one instance of a square of two triangles, its corners from the vertex's index, cut to a disc.
export const SHADER = /* wgsl */ `
struct Drawn {
  half_view: vec2f,
  unit: f32,
  radius: f32,
  color: vec4f,
}
@group(0) @binding(0) var<uniform> drawn: Drawn;

var<private> corners: array<vec2f, 6> = array(
  vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0),
  vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0),
);

struct Corner {
  @builtin(position) position: vec4f,
  @location(0) offset: vec2f,
}

@vertex fn at_corner(@builtin(vertex_index) index: u32, @location(0) body: vec2f) -> Corner {
  let corner = corners[index];
  let pixels = body * drawn.unit + corner * drawn.radius;
  return Corner(vec4f(pixels / drawn.half_view, 0.0, 1.0), corner);
}

@fragment fn in_disc(corner: Corner) -> @location(0) vec4f {
  if (dot(corner.offset, corner.offset) > 1.0) {
    discard;
  }
  return drawn.color;
}
`;

/** Bytes of the shader's `Drawn`: two halves of the view, the unit, the radius and a colour of four. */
const DRAWN_BYTES = 32;
/** Bytes of one body: its x and y. */
const BODY_BYTES = 8;

/** Draws the bodies the game holds, each as a marker, over a plain ground, in one pass of one draw. */
export class Renderer {
  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  private readonly look: Look;
  private readonly drawn: GPUBuffer;
  private readonly binding: GPUBindGroup;
  /** The bodies' places as last written, and the buffer the GPU reads them from, grown as the bodies grow. */
  private places = new Float32Array(0);
  private bodies: GPUBuffer | null = null;
  /** The view the shader's `Drawn` was last written for. */
  private viewWritten: View | null = null;

  /** A renderer on `device`, drawing into textures of `format`; its pipeline made without stalling the thread. */
  static async create(device: GPUDevice, format: GPUTextureFormat, look: Look): Promise<Renderer> {
    const module = device.createShaderModule({ code: SHADER });
    const pipeline = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: {
        module,
        entryPoint: 'at_corner',
        buffers: [
          {
            arrayStride: BODY_BYTES,
            stepMode: 'instance',
            attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }],
          },
        ],
      },
      fragment: { module, entryPoint: 'in_disc', targets: [{ format }] },
    });
    return new Renderer(device, pipeline, look);
  }

  private constructor(device: GPUDevice, pipeline: GPURenderPipeline, look: Look) {
    [this.device, this.pipeline, this.look] = [device, pipeline, look];
    this.drawn = device.createBuffer({ size: DRAWN_BYTES, usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination });
    this.binding = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: this.drawn } }],
    });
  }

  /** Draws `bodies` into `target`, sized as `view`; the pass is timed where `timestamps` are given. */
  draw(
    target: GPUTexture,
    bodies: readonly Body[],
    view: View,
    timestamps: GPURenderPassTimestampWrites | undefined,
  ): void {
    if (view !== this.viewWritten) this.writeDrawn(view);
    const buffer = this.placed(bodies);
    const [red, green, blue] = this.look.ground;
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: target.createView(),
          clearValue: { r: red, g: green, b: blue, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
      ...(timestamps && { timestampWrites: timestamps }),
    });
    if (buffer) {
      pass.setPipeline(this.pipeline);
      pass.setBindGroup(0, this.binding);
      pass.setVertexBuffer(0, buffer);
      pass.draw(6, bodies.length);
    }
    pass.end();
    this.device.queue.submit([encoder.finish()]);
  }

  /** Writes where the shader places things for `view`: device pixels from the centre to the view's edge, and a unit
   *  and a radius in device pixels. */
  private writeDrawn(view: View): void {
    const [red, green, blue] = this.look.marker;
    const { unit, markerRadius } = this.look;
    const values = [view.width / 2, view.height / 2, unit * view.ratio, markerRadius * view.ratio, red, green, blue, 1];
    this.device.queue.writeBuffer(this.drawn, 0, new Float32Array(values));
    this.viewWritten = view;
  }

  /** The buffer holding `bodies`' places, written this frame; null with no bodies. Grown to twice what is needed when
   *  too small, so a growing list is not given a new buffer each frame. */
  private placed(bodies: readonly Body[]): GPUBuffer | null {
    if (bodies.length === 0) return null;
    if (this.places.length < bodies.length * 2) {
      this.places = new Float32Array(bodies.length * 4);
      this.bodies?.destroy();
      this.bodies = this.device.createBuffer({
        size: this.places.byteLength,
        usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination,
      });
    }
    bodies.forEach((body, index) => {
      this.places[index * 2] = body.x;
      this.places[index * 2 + 1] = body.y;
    });
    const buffer = this.bodies;
    if (buffer) this.device.queue.writeBuffer(buffer, 0, this.places, 0, bodies.length * 2);
    return buffer;
  }
}
