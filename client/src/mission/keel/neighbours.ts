// The other players' vessels around the planet, seen through the bridge's windows: the deck's pass hangs their pictures
// in its sky.
import { factions } from '../../../../shared/crew/portrait.ts';
import { ORBIT_PLACES } from '../../../../shared/rooms/roomNames.ts';
import { SAMPLES } from '../../gpu/surface.ts';
import { BUFFER_USAGE, MAP_READ } from '../../gpu/usage.ts';
import { BRIDGE_Z } from '../../platform/vessel.ts';
import { far, HullPictures, type Neighbour, PICTURE, REACH } from './hullPictures.ts';
import { DECK_VIEW } from './shaders.ts';

/** No First Fleet uses a player's berth. Keep room for each flagship and its two escorts. */
export const UNION_PLACES = 56;
const NEIGHBOURS_MOST = ORBIT_PLACES - 1 + factions.length * 3 + UNION_PLACES;
/** The bridge's middle, at a commander's eyes. */
export const MIDDLE = [0, 1.6, BRIDGE_Z] as const;

export const KEEL_NEIGHBOURS = /* wgsl */ `
${DECK_VIEW}
@group(0) @binding(1) var picture: texture_2d<f32>;
@group(0) @binding(2) var blended: sampler;

struct Hung {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

/** A picture square to the bridge's middle, as far off as anything is: whatever of the ship is drawn there hides it. */
@vertex fn hang(@builtin(vertex_index) index: u32, @location(0) at: vec3f) -> Hung {
  let corner = array(vec2f(-1.0), vec2f(1.0, -1.0), vec2f(1.0), vec2f(-1.0), vec2f(1.0), vec2f(-1.0, 1.0))[index];
  let ahead = normalize(at);
  let across = normalize(cross(ahead, vec3f(0.0, 1.0, 0.0)));
  let up = cross(across, ahead);
  let half = vec2f(${REACH}, ${(REACH * PICTURE.height) / PICTURE.width}) * corner;
  var position = clipOf(vec3f(${MIDDLE.join(', ')}) + at + across * half.x + up * half.y);
  // Behind the deck and ahead of the Axis over the planet.
  position.z = .9996 * position.w;
  return Hung(position, vec2f(corner.x, -corner.y) * 0.5 + 0.5);
}

struct Lit {
  @location(0) sceneColour: vec4f,
  @location(1) emission: vec4f,
}

@fragment fn shown(hung: Hung) -> Lit {
  let ink = textureSample(picture, blended, hung.uv);
  if (ink.a < 0.02) {
    discard;
  }
  return Lit(ink, vec4f(0.0, 0.0, 0.0, ink.a));
}
`;

/** The vessels a deck's sky holds, drawn into passes whose two targets are `scene`, seen by the scene's `view`, from
 *  pictures of `format`. */
export class Neighbours {
  /** Those the last picture read back showed some of, by their ids: the ship's own walls hide the rest. */
  seen: ReadonlySet<string> = new Set();
  /** What the deck's pass counts their pixels with. */
  readonly counts: GPUQuerySet;
  readonly pictures: HullPictures;
  private readonly groups = new WeakMap<GPUTexture, GPUBindGroup>();
  private readonly places: GPUBuffer;
  private readonly resolved: GPUBuffer;
  private readonly read: GPUBuffer;
  /** Those the pass being recorded counts, in order, and whether an earlier pass's counts are still being read. */
  private hung: string[] = [];
  private reading = false;
  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  private readonly group: (picture: GPUTexture) => GPUBindGroup;

  static async prepare(device: GPUDevice, scene: GPUTextureFormat, format: GPUTextureFormat, view: GPUBuffer) {
    const module = device.createShaderModule({ code: KEEL_NEIGHBOURS });
    const over: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' };
    const target: GPUColorTargetState = { format: scene, blend: { color: over, alpha: over } };
    const places: GPUVertexBufferLayout = {
      arrayStride: 12,
      stepMode: 'instance',
      attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }],
    };
    const [pipeline, pictures] = await Promise.all([
      device.createRenderPipelineAsync({
        layout: 'auto',
        vertex: { module, entryPoint: 'hang', buffers: [places] },
        fragment: { module, entryPoint: 'shown', targets: [target, target] },
        depthStencil: { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'less-equal' },
        multisample: { count: SAMPLES },
      }),
      HullPictures.prepare(device, format),
    ]);
    return new Neighbours(device, pipeline, pictures, view);
  }

  private constructor(device: GPUDevice, pipeline: GPURenderPipeline, pictures: HullPictures, view: GPUBuffer) {
    [this.device, this.pipeline, this.pictures] = [device, pipeline, pictures];
    const buffer = (bytes: number, usage: number) => device.createBuffer({ size: NEIGHBOURS_MOST * bytes, usage });
    this.places = buffer(12, BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination);
    this.resolved = buffer(8, BUFFER_USAGE.queryResolve | BUFFER_USAGE.copySource);
    this.read = buffer(8, BUFFER_USAGE.mapRead | BUFFER_USAGE.copyDestination);
    this.counts = device.createQuerySet({ type: 'occlusion', count: NEIGHBOURS_MOST });
    const blended = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
    this.group = (picture) =>
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: view } },
          { binding: 1, resource: picture.createView() },
          { binding: 2, resource: blended },
        ],
      });
  }

  /** Hangs those of `ships` that have a picture in the sky of `pass`, the farthest first, once its walls are drawn. */
  hang(pass: GPURenderPassEncoder, ships: readonly Neighbour[]): void {
    const drawn = ships.filter((ship) => this.pictures.of(ship)).sort((one, other) => far(other) - far(one));
    this.hung = drawn.map(({ id }) => id);
    if (!drawn.length) return;
    this.device.queue.writeBuffer(this.places, 0, new Float32Array(drawn.flatMap(({ at }) => at)));
    pass.setPipeline(this.pipeline);
    pass.setVertexBuffer(0, this.places);
    drawn.forEach((ship, index) => {
      const picture = this.pictures.of(ship)!;
      if (!this.groups.has(picture)) this.groups.set(picture, this.group(picture));
      pass.setBindGroup(0, this.groups.get(picture)!);
      pass.beginOcclusionQuery(index);
      pass.draw(6, 1, 0, index);
      pass.endOcclusionQuery();
    });
  }

  /** After the pass, in the same `encoder`: has its counts read, unless an earlier pass's still are. Answers what to
   *  do once the encoder is handed over. */
  count(encoder: GPUCommandEncoder): () => void {
    const { hung, resolved, read } = this;
    if (!hung.length) this.seen = new Set();
    if (!hung.length || this.reading) return () => undefined;
    this.reading = true;
    encoder.resolveQuerySet(this.counts, 0, hung.length, resolved, 0);
    encoder.copyBufferToBuffer(resolved, 0, read, 0, hung.length * 8);
    return () => {
      read.mapAsync(MAP_READ).then(
        () => {
          const counted = new BigUint64Array(read.getMappedRange());
          this.seen = new Set(hung.filter((_id, index) => counted[index]! > 0n));
          read.unmap();
          this.reading = false;
        },
        // A device lost reads nothing more.
        () => undefined,
      );
    };
  }
}
