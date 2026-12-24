import { ACTOR_SHADOW_FORMAT } from './actorShadow.ts';
import { SHADER_STAGE } from './usage.ts';

export function shadowLayout(device: GPUDevice) {
  return device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: SHADER_STAGE.fragment, texture: { sampleType: 'depth' } },
      { binding: 1, visibility: SHADER_STAGE.fragment, sampler: { type: 'comparison' } },
    ],
  });
}

export function castPipeline(
  device: GPUDevice,
  module: GPUShaderModule,
  frame: GPUBindGroupLayout,
  pictures: GPUBindGroupLayout,
  vertices: GPUVertexBufferLayout,
) {
  // Keep the sampled map out of the caster layout while it is being written.
  return device.createRenderPipelineAsync({
    label: 'Cast actors',
    layout: device.createPipelineLayout({ bindGroupLayouts: [frame, pictures] }),
    vertex: { module, entryPoint: 'casterVertex', buffers: [vertices] },
    fragment: { module, entryPoint: 'casterFragment', targets: [] },
    depthStencil: { format: ACTOR_SHADOW_FORMAT, depthWriteEnabled: true, depthCompare: 'less' },
  });
}

/** How dark the ground is under a body: what every world's contact shadows read. */
export const MISSION_CONTACT = /* wgsl */ `
// The native cells have eight rows below the boot pivot. Sample the last
// two sole rows, leaving the rest of the leg and its neighbouring cells out.
fn bootAt(pixel:vec2i)->f32{
 return .68*textureLoad(tex,pixel,0).a+.32*textureLoad(tex,pixel-vec2i(0,1),0).a;
}
fn footShade(st:vec2f,source:vec3f)->f32{
 if(source.z<0.){
  let broad=max(0.,1.-dot(st,st));
  return source.x*broad*broad;
 }
 let at=vec2i(floor(source.yz+vec2f(st.x*21.,0.)));
 let side=vec2i(2,0);
 let sole=.5*bootAt(at)+.25*(bootAt(at-side)+bootAt(at+side));
 return source.x*actorContact(st,sole);
}
`;

export const MISSION_SHADOW = /* wgsl */ `
@group(2) @binding(0) var actors:texture_depth_2d;
@group(2) @binding(1) var compareActors:sampler_comparison;

struct Caster {
 @builtin(position) position:vec4f,
 @location(0) uv:vec2f,
 @location(1) @interpolate(flat) fall:f32,
}
fn keyDirection()->vec3f{
 // A steady overhead key on the conduit side. Sparks and gunfire light
 // the deck independently and should never swing all the shadows around.
 return select(normalize(vec3f(.48,1.,-.37)),moonSun,frame.day>.5);
}
@vertex fn casterVertex(@location(0) p:vec3f,@location(1) offset:vec3f,@location(2) uv:vec2f)->Caster{
 let light=keyDirection();
 // Eight-way atlas crops already face the light. Full cells (carry,
 // creatures and falls) have only the current visible cutout.
 let axis=select(actorRight(light),casterAxis(frame.R,light,offset.y),offset.z>.5);
 let v=p+axis*offset.x+vec3f(0.,offset.y,0.);
 return Caster(actorSunPos(v,frame.eye,light),uv,offset.z);
}
@fragment fn casterFragment(a:Caster){
 let size=vec2f(textureDimensions(tex));
 let pixel=textureLoad(tex,vec2i(min(a.uv*size,size-1.)),0);
 // Use the same colour separation as the Dorset landing contact.
 if(pixel.a<.43 || (a.fall>1.5 && pixel.r>1.3*pixel.b)){discard;}
}

fn castShade(p:vec3f)->vec3f{
 let blocked=1.-actorVisibility(p,frame.eye,keyDirection(),actors,compareActors);
 return 1.-blocked*mix(vec3f(.36,.32,.27),vec3f(.54,.49,.41),frame.day);
}
`;

export const CONTACT_BLEND: GPUBlendState = {
  color: { srcFactor: 'zero', dstFactor: 'one-minus-src-alpha' },
  alpha: { srcFactor: 'zero', dstFactor: 'one' },
};
