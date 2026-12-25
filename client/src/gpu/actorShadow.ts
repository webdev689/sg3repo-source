// A light-space depth map for moving cutouts only. Both worlds render into
// this from the active pose and read it on their own opaque scenery.
import { TEXTURE_USAGE } from './usage.ts';

export const ACTOR_SHADOW_SIZE = 1024;
export const ACTOR_SHADOW_FORMAT = 'depth16unorm';

export function actorDepth(device: GPUDevice) {
  return device.createTexture({
    label: 'Actor shadows',
    size: [ACTOR_SHADOW_SIZE, ACTOR_SHADOW_SIZE],
    format: ACTOR_SHADOW_FORMAT,
    usage: TEXTURE_USAGE.renderAttachment | TEXTURE_USAGE.textureBinding,
  });
}

export function actorSampler(device: GPUDevice) {
  return device.createSampler({ compare: 'less-equal', minFilter: 'linear', magFilter: 'linear' });
}

export const ACTOR_SHADOW = /* wgsl */ `
const actorTexel=1./${ACTOR_SHADOW_SIZE}.;
// Broad occlusion remains between steps. The darker, tighter part
// follows just the portion of the sole bearing weight in this cel.
fn actorContact(st:vec2f,sole:f32)->f32 {
 let broad=max(0.,1.-dot(st,st));
 let close=max(0.,1.-st.y*st.y*3.);
 return .31*broad*broad+.49*sole*close*close;
}
fn actorRight(light:vec3f)->vec3f{
 return normalize(vec3f(light.z,0.,-light.x));
}
// An actor with a single visible cutout must stay attached to its real
// boots, even with the light behind the camera or edge-on to the sprite.
// Turn the upper body toward the light along the shorter arc.
fn casterAxis(side:vec3f,light:vec3f,rise:f32)->vec3f{
 let axis=actorRight(light);
 return mix(side,select(-axis,axis,dot(axis,side)>=0.),smoothstep(.04,.86,rise));
}
// One metre on the ground spans fewer texels along a low sun's rays.
// Snap the window to the light's texel grid so a static pose never swims.
fn actorSunPos(p:vec3f,eye:vec3f,light:vec3f)->vec4f{
 let right=actorRight(light);
 let up=cross(light,right);
 let extent=vec2f(28.,17.);
 let stride=2.*extent*actorTexel;
 let centre=round(vec2f(dot(eye,right),dot(eye,up))/stride)*stride;
 let xy=(vec2f(dot(p,right),dot(p,up))-centre)/extent;
 return vec4f(xy,.5-dot(p-eye,light)/128.,1.);
}
fn actorVisibility(p:vec3f,eye:vec3f,light:vec3f,depth:texture_depth_2d,compare:sampler_comparison)->f32{
 let q=actorSunPos(p,eye,light);
 let edge=max(max(abs(q.x),abs(q.y)),abs(q.z*2.-1.));
 if(edge>=1.){return 1.;}
 let uv=q.xy*vec2f(.5,-.5)+.5;
 // Offsets in the light plane keep the soft edge fixed on the receiver. Each is a
 // const: as a let, Firefox refuses it once a pipeline's constants are filled in.
 const a=vec2f(.52,.24)*actorTexel;
 const b=vec2f(-a.y,a.x);
 let z=q.z-.00012;
 let lit=textureSampleCompareLevel(depth,compare,uv+a,z)
        +textureSampleCompareLevel(depth,compare,uv-a,z)
        +textureSampleCompareLevel(depth,compare,uv+b,z)
        +textureSampleCompareLevel(depth,compare,uv-b,z);
 return mix(.25*lit,1.,smoothstep(.79,1.,edge));
}
`;
