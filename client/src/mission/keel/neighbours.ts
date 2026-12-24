// The other players' vessels around the planet, seen through the bridge's windows. Each is drawn once, as the hull is
// anywhere else, from where the bridge sees it, into a picture of its own; the deck's pass then hangs the pictures in
// its sky. So fifty cost little more than one, and none of them crawls as the eye moves.
import { ORBIT_PLACES } from '../../../../shared/rooms/roomNames.ts';
import { levels, mipmapper } from '../../gpu/mipmaps.ts';
import { SAMPLES } from '../../gpu/surface.ts';
import { BUFFER_USAGE, MAP_READ, TEXTURE_USAGE } from '../../gpu/usage.ts';
import type { RecruitFaction } from '../../../../shared/crew/recruitRoster.ts';
import { BRIDGE_Z } from '../../platform/vessel.ts';
import { type DeckCamera, look } from './frame.ts';
import { DECK_VIEW } from './shaders.ts';

/** Another player's vessel. */
export interface Neighbour {
  /** What tells it from the rest, for as long as it is there. */
  readonly id: string;
  /** Where it is from the middle of the bridge, metres: to the right, up, and astern. */
  readonly at: readonly [number, number, number];
  /** How far its bow is turned to the right of the player's own, radians. */
  readonly heading: number;
  readonly vessel: string;
  readonly livery: number;
  readonly modules: number;
  readonly pledge: RecruitFaction | null;
}

/** The most there are in one sky: an orbit's, less the player's own. */
const NEIGHBOURS_MOST = ORBIT_PLACES - 1;
/** A vessel's picture, pixels, and how far from the hull's middle it reaches to each side, metres: its length, with
 *  room for its drives' glow. */
export const PICTURE = { width: 512, height: 256 };
const REACH = 9.8;
/** From how far a vessel is drawn, at most, metres: past it the hull's far end is no smaller than its near one. */
const SITS_WITHIN = 90;
/** How long passes after one picture is drawn before the next, milliseconds, as each paints a hull's livery anew. */
const REST_MS = 50;
/** The bridge's middle, at a commander's eyes. */
export const MIDDLE = [0, 1.6, BRIDGE_Z] as const;

/** The camera that sees the hull, whose bow points to its own -x, as the bridge sees the vessel at `at`. */
export function sitting({ at: [x, y, z], heading }: Pick<Neighbour, 'at' | 'heading'>): DeckCamera {
  const far = Math.hypot(x, y, z);
  const near = Math.min(1, SITS_WITHIN / far);
  const [turn, along] = [Math.sin(heading) * near, Math.cos(heading) * near];
  return look({
    eye: [x * turn - z * along, -y * near, x * along + z * turn],
    target: [0, 0, 0],
    hfov: (Math.atan(REACH / (far * near)) * 360) / Math.PI,
  });
}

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
  position.z = position.w;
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

/** A vessel's picture, and what it was drawn of. */
interface Kept {
  readonly picture: GPUTexture;
  readonly group: GPUBindGroup;
  fit: string;
}

const far = ({ at }: Neighbour) => Math.hypot(...at);
const fitOf = ({ vessel, livery, modules, pledge }: Neighbour) => `${vessel}/${livery}/${modules}/${pledge}`;

/** The vessels a deck's sky holds, drawn into passes whose two targets are `scene`, seen by the scene's `view`, from
 *  pictures of `format`. */
export class Neighbours {
  /** Those the last picture read back showed some of, by their ids: the ship's own walls hide the rest. */
  seen: ReadonlySet<string> = new Set();
  /** What the deck's pass counts their pixels with. */
  readonly counts: GPUQuerySet;
  private readonly kept = new Map<string, Kept>();
  private readonly places: GPUBuffer;
  private readonly resolved: GPUBuffer;
  private readonly read: GPUBuffer;
  /** Those the pass being recorded counts, in order, and whether an earlier pass's counts are still being read. */
  private hung: string[] = [];
  private reading = false;
  /** When the last picture was drawn. */
  private drawnAt = -Infinity;
  private readonly device: GPUDevice;
  private readonly format: GPUTextureFormat;
  private readonly pipeline: GPURenderPipeline;
  private readonly group: (picture: GPUTexture) => GPUBindGroup;
  private readonly smaller: (encoder: GPUCommandEncoder, texture: GPUTexture) => void;

  static async prepare(device: GPUDevice, scene: GPUTextureFormat, format: GPUTextureFormat, view: GPUBuffer) {
    const module = device.createShaderModule({ code: KEEL_NEIGHBOURS });
    const over: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' };
    const target: GPUColorTargetState = { format: scene, blend: { color: over, alpha: over } };
    const places: GPUVertexBufferLayout = {
      arrayStride: 12,
      stepMode: 'instance',
      attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }],
    };
    const [pipeline, smaller] = await Promise.all([
      device.createRenderPipelineAsync({
        layout: 'auto',
        vertex: { module, entryPoint: 'hang', buffers: [places] },
        fragment: { module, entryPoint: 'shown', targets: [target, target] },
        depthStencil: { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'less-equal' },
        multisample: { count: SAMPLES },
      }),
      mipmapper(device, format),
    ]);
    return new Neighbours(device, format, pipeline, smaller, view);
  }

  private constructor(
    device: GPUDevice,
    format: GPUTextureFormat,
    pipeline: GPURenderPipeline,
    smaller: Neighbours['smaller'],
    view: GPUBuffer,
  ) {
    [this.device, this.format, this.pipeline, this.smaller] = [device, format, pipeline, smaller];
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

  /** Each frame: lets go of the pictures of those gone, and has `paint` draw the nearest of `ships` that lacks its own,
   *  once it has rested, by `now`, since the last. */
  sit(
    ships: readonly Neighbour[],
    paint: (ship: Neighbour, picture: GPUTexture) => void,
    now = () => performance.now(),
  ): void {
    const there = new Set(ships.map(({ id }) => id));
    for (const [id, { picture }] of this.kept) {
      if (there.has(id)) continue;
      picture.destroy();
      this.kept.delete(id);
    }
    if (now() - this.drawnAt < REST_MS) return;
    const lacking = ships.filter((ship) => this.kept.get(ship.id)?.fit !== fitOf(ship));
    const [next] = lacking.sort((one, other) => far(one) - far(other));
    if (!next) return;
    let kept = this.kept.get(next.id);
    if (!kept) {
      const picture = this.device.createTexture({
        size: PICTURE,
        format: this.format,
        mipLevelCount: levels(PICTURE.width, PICTURE.height),
        usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.renderAttachment,
      });
      kept = { picture, group: this.group(picture), fit: '' };
      this.kept.set(next.id, kept);
    }
    paint(next, kept.picture);
    kept.fit = fitOf(next);
    const encoder = this.device.createCommandEncoder();
    this.smaller(encoder, kept.picture);
    this.device.queue.submit([encoder.finish()]);
    this.drawnAt = now();
  }

  /** Hangs those of `ships` that have a picture in the sky of `pass`, the farthest first, once its walls are drawn. */
  hang(pass: GPURenderPassEncoder, ships: readonly Neighbour[]): void {
    const drawn = ships.filter(({ id }) => this.kept.has(id)).sort((one, other) => far(other) - far(one));
    this.hung = drawn.map(({ id }) => id);
    if (!drawn.length) return;
    this.device.queue.writeBuffer(this.places, 0, new Float32Array(drawn.flatMap(({ at }) => at)));
    pass.setPipeline(this.pipeline);
    pass.setVertexBuffer(0, this.places);
    drawn.forEach(({ id }, index) => {
      pass.setBindGroup(0, this.kept.get(id)!.group);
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
