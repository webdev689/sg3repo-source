// The vessels in orbit over a mission: their pictures hung in the sky, as far off as the renderer draws it, so whatever
// stands on the ground hides them, and the clouds thin them as they do the moons.
import { SAMPLES } from '../../gpu/surface.ts';
import { BUFFER_USAGE } from '../../gpu/usage.ts';
import type { Overhead } from './g.ts';

/** Their part of the field's shader (`shader.ts`): a picture square to the eye, behind everything. */
export const OVERHEAD = /* wgsl */ `
struct Hung { @builtin(position) position: vec4f, @location(0) uv: vec2f, @location(1) way: vec3f }
@vertex fn overhead_vertex(@builtin(vertex_index) id: u32, @location(0) at: vec3f, @location(1) half: f32) -> Hung {
  let corner=array(vec2f(-1.),vec2f(1.,-1.),vec2f(1.),vec2f(-1.),vec2f(1.),vec2f(-1.,1.))[id];
  let ahead=normalize(at); let across=normalize(cross(ahead,vec3f(0.,1.,0.)));
  let way=at+half*(across*corner.x+cross(across,ahead)*corner.y*.5);
  let far=dot(way,frame.F);
  return Hung(vec4f(dot(way,frame.R)*frame.scale*.5625*frame.zoomX,dot(way,frame.U)*frame.scale*frame.zoomY,0.,far),
    vec2f(corner.x,-corner.y)*.5+.5,way);
}
// The sky behind shows through it as the air between has its color, and it is never lost in a cloud or a storm.
@fragment fn overhead_fragment(hung: Hung) -> @location(0) vec4f {
  let ink=textureSample(tex,blended,hung.uv);
  let ray=normalize(hung.way);
  let clouds=cloudsAt(ray,grainAt(ray));
  // The ground below lights the side it shows.
  let lit=ink.rgb*1.35+frame.haze*ink.a*.12;
  return vec4f(lit,ink.a)*max(.62,(1.-.4*clouds.cover)*(1.-.3*clouds.front));
}`;

/** The most a mission's sky holds: an orbit's vessels. */
const most = 64;
/** The middle of a picture from the eye, and half its width. */
const place: GPUVertexBufferLayout = {
  arrayStride: 16,
  stepMode: 'instance',
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },
    { shaderLocation: 1, offset: 12, format: 'float32' },
  ],
};

export async function overhead(
  device: GPUDevice,
  module: GPUShaderModule,
  layout: GPUPipelineLayout,
  picture: (view: GPUTexture) => GPUBindGroup,
  targets: { format: GPUTextureFormat; depth: GPUTextureFormat },
) {
  const over: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' };
  const pipeline = await device.createRenderPipelineAsync({
    layout,
    vertex: { module, entryPoint: 'overhead_vertex', buffers: [place] },
    fragment: {
      module,
      entryPoint: 'overhead_fragment',
      targets: [{ format: targets.format, blend: { color: over, alpha: over } }],
    },
    multisample: { count: SAMPLES },
    depthStencil: { format: targets.depth, depthWriteEnabled: false, depthCompare: 'greater-equal' },
  });
  const places = device.createBuffer({
    size: most * place.arrayStride,
    usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination,
  });
  const groups = new WeakMap<GPUTexture, GPUBindGroup>();
  /** Hangs `ships` in the sky of `pass`, the farthest first. */
  return (pass: GPURenderPassEncoder, ships: readonly Overhead[]) => {
    const drawn = ships.slice(0, most).sort((a, b) => Math.hypot(...b.at) - Math.hypot(...a.at));
    if (!drawn.length) return;
    device.queue.writeBuffer(places, 0, new Float32Array(drawn.flatMap(({ at, half }) => [...at, half])));
    pass.setPipeline(pipeline);
    pass.setVertexBuffer(0, places);
    drawn.forEach(({ picture: view }, i) => {
      let group = groups.get(view);
      if (!group) groups.set(view, (group = picture(view)));
      pass.setBindGroup(1, group);
      pass.draw(6, 1, 0, i);
    });
  };
}
