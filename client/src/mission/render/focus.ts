// What the air and the eye do to the finished picture. Round a magnified scope the world is out of focus: the eye is on
// what the glass shows. Over a fire the hot air bends what is behind it. While either is so the world is drawn into a
// texture of its own, and one pass copies it to the screen, sharp in the glass and blurred into discs of light round
// it. The scope's painted frame hides where the two meet.
import { type Stamps, timing } from '../../gpu/gpuTimer.ts';
import { mipmapper } from '../../gpu/mipmaps.ts';
import { BUFFER_USAGE, TEXTURE_USAGE } from '../../gpu/usage.ts';
import type { FieldG } from './g.ts';
import { STRIKE_AT } from './strikeGround.ts';

export const FOCUS_SHADER = /* wgsl */ `
@group(0) @binding(0) var world: texture_2d<f32>;
@group(0) @binding(1) var blended: sampler;
struct Air { glass: vec4f, hot: array<vec4f,5>, clock: vec4f, pulse: vec4f }
@group(0) @binding(2) var<uniform> air: Air;

@vertex fn corner(@builtin(vertex_index) id: u32) -> @builtin(position) vec4f {
  return vec4f(f32((id<<1u)&2u)*2.-1.,1.-f32(id&2u)*2.,0.,1.);
}


/** How far the hot air bends what is seen at at, a share of the screen. */
fn bent(at: vec2f, size: vec2f) -> vec2f {
  let uv=vec2f(at.x/size.x,1.-at.y/size.y); var bend=vec2f(0.);
  for (var i=0; i<5; i++) {
    let hot=air.hot[i]; if (hot.w<=0.) { break; }
    let away=(at-hot.xy)*vec2f(1.,.8)/clamp(hot.z,.04*size.y,.6*size.y);
    let d2=dot(away,away);
    if(d2>=5.){continue;}
    bend+=hot.w*exp(-d2)*vec2f(sin(uv.y*74.-air.clock.x*13.+sin(uv.x*31.)*2.),
      -.6*sin(uv.x*61.+uv.y*47.-air.clock.x*17.));
  }
  // Refract a narrow band at the leading edge of an actual pressure wave, seen through heated air.
  if(air.pulse.w>0.){
    let radial=(at-air.pulse.xy)/air.pulse.z;
    let edge=dot(radial,radial)-1.;
    let lip=1.-smoothstep(.01,.44,abs(edge));
    bend+=air.pulse.w*lip*radial*vec2f(size.y/size.x,1.)*1.65;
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
  let taps=air.clock.y;
  let level=max(0.,log2(glass.w*1.6/sqrt(taps)));
  var sum=vec4f(0.);
  for (var i=0; i<i32(taps); i++) {
    let r=glass.w*sqrt((f32(i)+.5)/taps); let turn=f32(i)*2.39996;
    let c=textureSampleLevel(world,blended,seen+r*vec2f(cos(turn),sin(turn))/size,level).rgb;
    sum+=vec4f(c,1.)*(.3+dot(c,c));
  }
  return vec4f(sum.rgb/sum.a,1.);
}
`;

/** Where the uniform holds the hot air: five places on the screen, in pixels, with how far it reaches and how strongly
 *  it bends, the time, blur sample count and a projected blast. */
export const AIR = { at: 4, most: 5, clock: 24, pulse: 28, floats: 32 } as const;
/** Drop a heat-only pass entirely if its sources cannot reach the view. */
export function visibleHeat(g: FieldG, { width, height }: GPUTexture, hot?: Float32Array) {
  if (!hot || g.cam.steadyLeaves || g.cam.visualTier === 0) return;
  for (let i = 0; i < AIR.most * 4 && hot[i + 3]! > 0; i += 4) {
    const x = hot[i]!,
      y = hot[i + 1]!;
    const radius = Math.sqrt(5) * Math.min(height * 0.6, Math.max(height * 0.04, hot[i + 2]!));
    if (x >= -radius && x <= width + radius && y >= -radius * 1.25 && y <= height + radius * 1.25) return hot;
  }
  return undefined;
}

/** A shock stores only XZ. Draw its ring only if the same blast is still supplying the height. */
function pulseAt(g: FieldG, uniform: Float32Array) {
  const data = g.strikes?.uniform;
  const { shock, blasts, scorch, misc } = STRIKE_AT;
  if (!data || data[misc]! > 0 || data[shock + 3]! <= 0 || data[shock + 2]! <= 0) return;
  for (let i: number = blasts; i < scorch; i += 4) {
    if (data[i + 3]! <= 0 || data[i] !== data[shock] || data[i + 2] !== data[shock + 1]) continue;
    const { x, y, depth, k } = g.project(data[i]!, data[i + 1]!, data[i + 2]!);
    const radius = k * data[shock + 2]!;
    if (depth > 1 && radius > 2) uniform.set([x, y, radius, data[shock + 3]!], AIR.pulse);
    return;
  }
}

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
        size: uniform.byteLength,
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
    draw(encoder: GPUCommandEncoder, screen: GPUTexture, g: FieldG, hot?: Float32Array): void {
      const shape = g.cam.glass;
      uniform.fill(0);
      if (hot) {
        uniform.set(hot, AIR.at);
        pulseAt(g, uniform);
      }
      uniform[AIR.clock + 1] = 16 << (g.cam.visualTier ?? 2);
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
