// What the air and the eye do to the finished picture. Round a magnified scope the world is out of focus: the eye is on
// what the glass shows. Over a fire the hot air bends what is behind it. While either is so the world is drawn into a
// texture of its own, and one pass copies it to the screen, sharp in the glass and blurred into discs of light round
// it. The scope's painted frame hides where the two meet.
import { type Stamps, timing } from '../../gpu/gpuTimer.ts';
import { mipmapper } from '../../gpu/mipmaps.ts';
import { BUFFER_USAGE, TEXTURE_USAGE } from '../../gpu/usage.ts';
import type { Camera } from './g.ts';

export const FOCUS_SHADER = /* wgsl */ `
@group(0) @binding(0) var world: texture_2d<f32>;
@group(0) @binding(1) var blended: sampler;
struct Air { glass: vec4f, hot: array<vec4f,5>, clock: vec4f }
@group(0) @binding(2) var<uniform> air: Air;

@vertex fn corner(@builtin(vertex_index) id: u32) -> @builtin(position) vec4f {
  return vec4f(f32((id<<1u)&2u)*2.-1.,1.-f32(id&2u)*2.,0.,1.);
}

const TAPS = 64;
/** How far the hot air bends what is seen at at, a share of the screen. */
fn bent(at: vec2f, size: vec2f) -> vec2f {
  let uv=vec2f(at.x/size.x,1.-at.y/size.y); var bend=vec2f(0.);
  for (var i=0; i<5; i++) {
    let hot=air.hot[i]; if (hot.w<=0.) { break; }
    let away=(at-hot.xy)*vec2f(1.,.8)/clamp(hot.z,.04*size.y,.6*size.y);
    bend+=hot.w*exp(-dot(away,away))*vec2f(sin(uv.y*74.-air.clock.x*13.+sin(uv.x*31.)*2.),
      -.6*sin(uv.x*61.+uv.y*47.-air.clock.x*17.));
  }
  return bend*.0011;
}
@fragment fn focus(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let size=vec2f(textureDimensions(world)); let glass=air.glass;
  let seen=at.xy/size+bent(at.xy,size);
  let q=abs(at.xy-size*.5)-glass.xy+glass.z;
  if (length(max(q,vec2f(0.)))+min(max(q.x,q.y),0.)<=glass.z) { return textureSampleLevel(world,blended,seen,0.); }
  // Each sample is as wide as the gap between two, so that they leave no grain. Bright ones weigh more, as lights
  // do through a lens.
  let level=max(0.,log2(glass.w/5.));
  var sum=vec4f(0.);
  for (var i=0; i<TAPS; i++) {
    let r=glass.w*sqrt((f32(i)+.5)/f32(TAPS)); let turn=f32(i)*2.39996;
    let c=textureSampleLevel(world,blended,seen+r*vec2f(cos(turn),sin(turn))/size,level).rgb;
    sum+=vec4f(c,1.)*(.3+dot(c,c));
  }
  return vec4f(sum.rgb/sum.a,1.);
}
`;

/** Where the uniform holds the hot air: five places on the screen, in pixels, with how far it reaches and how strongly
 *  it bends; then the time. */
export const AIR = { at: 4, most: 5, clock: 24, floats: 28 } as const;
/** No scope is up: the whole picture is in its glass. */
const OPEN = [1e6, 1e6, 0, 0] as const;
/** The smaller copies the blur reads, the picture itself among them. */
const LEVELS = 4;

/** The pass for screens of `format`: `world` gives the texture to draw a frame into, and `draw` copies it across. */
export async function focuser(device: GPUDevice, format: GPUTextureFormat, stamps: Stamps) {
  const module = device.createShaderModule({ code: FOCUS_SHADER });
  const [pipeline, mipmaps] = await Promise.all([
    device.createRenderPipelineAsync({
      label: 'focus',
      layout: 'auto',
      vertex: { module, entryPoint: 'corner' },
      fragment: { module, entryPoint: 'focus', targets: [{ format }] },
    }),
    mipmapper(device, format),
  ]);
  const blended = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
  const uniform = new Float32Array(AIR.floats);
  let world: GPUTexture | undefined, glass: GPUBuffer, group: GPUBindGroup;
  return {
    world({ width, height }: GPUTexture): GPUTexture {
      if (world?.width === width && world.height === height) return world;
      world?.destroy();
      world = device.createTexture({
        size: [width, height],
        mipLevelCount: LEVELS,
        format,
        usage: TEXTURE_USAGE.renderAttachment | TEXTURE_USAGE.textureBinding,
      });
      glass ??= device.createBuffer({
        size: AIR.floats * 4,
        usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination,
      });
      const entries = [
        { binding: 0, resource: world.createView() },
        { binding: 1, resource: blended },
        { binding: 2, resource: { buffer: glass } },
      ];
      group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries });
      return world;
    },
    /** Copies the world across, through a scope's `shape` and through air as `hot` has it (`HOT`). */
    draw(encoder: GPUCommandEncoder, screen: GPUTexture, shape: Camera['glass'], hot?: Float32Array): void {
      uniform.fill(0);
      if (hot) uniform.set(hot, AIR.at);
      uniform.set(shape ?? OPEN);
      device.queue.writeBuffer(glass, 0, uniform);
      if (shape) mipmaps(encoder, world!, stamps);
      const pass = encoder.beginRenderPass({
        ...timing(stamps),
        colorAttachments: [{ view: screen.createView(), loadOp: 'clear', storeOp: 'store' }],
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.draw(3);
      pass.end();
    },
    /** Lets go of the picture the world is drawn into, until one is asked for again. */
    release(): void {
      world?.destroy();
      world = undefined;
    },
  };
}
