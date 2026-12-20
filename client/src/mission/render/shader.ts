// The world's shader, based on the GLSL of ChatGPT's `src/render.js`, with the wreck's and Raum's
// light spliced in where it splices theirs. `mode` is a pipeline's constant, one pipeline a mode. Two conversions keep
// each pixel as the reference draws it: depth goes to WebGPU's [0, 1] by `(z_gl + w) / 2`, the same w and so the same
// near (.045 m) and far (750 m) planes; and the sky's dither reads the pixel's row counted from the bottom, as
// `gl_FragCoord` counts it, where WebGPU counts from the top. On a screen of another shape than 16∶9 the projection
// is narrowed by `zoomX` and `zoomY` (`zoom` in `geometry.ts`), and the sky's rays widened to match; both are 1 at
// 16∶9.
import { LUNAR_SKY } from '../../gpu/celestial.ts';
import { RAUM_LIGHTING, RAUM_SKY, WRECK_LIGHTING } from './lighting.ts';

/** The floats of the shader's `Frame`, as WGSL lays it out for a uniform. */
export const FRAME_FLOATS = 36;

/** Where each of `Frame`'s fields starts, in floats. */
export const AT = {
  eye: 0,
  scale: 3,
  R: 4,
  farZ: 7,
  U: 8,
  day: 11,
  F: 12,
  skyTime: 15,
  haze: 16,
  flashRange: 19,
  zenith: 20,
  height: 23,
  flashPoint: 24,
  zoomX: 27,
  flashTint: 28,
  zoomY: 31,
  vault: 32,
} as const;

/** The world's shader: the sky's full-screen triangle (`sky_corner`), every other vertex (`world_vertex`) and every
 *  pixel (`world_fragment`). */
export const WORLD_SHADER = /* wgsl */ `
${LUNAR_SKY}
struct Frame {
  eye: vec3f, scale: f32,
  R: vec3f, farZ: f32,
  U: vec3f, day: f32,
  F: vec3f, skyTime: f32,
  haze: vec3f, flashRange: f32,
  zenith: vec3f, height: f32,
  flashPoint: vec3f, zoomX: f32,
  flashTint: vec3f, zoomY: f32,
  vault: vec3f,
}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(1) @binding(0) var tex: texture_2d<f32>;
@group(1) @binding(1) var nearest: sampler;
@group(1) @binding(2) var blended: sampler;
override mode: i32;

struct Varyings {
  @builtin(position) position: vec4f,
  @location(0) pigment: vec3f,
  @location(1) uv: vec2f,
  @location(2) world: vec3f,
}

@vertex fn sky_corner(@builtin(vertex_index) id: u32) -> Varyings {
  let uv=vec2f(f32((id<<1u)&2u),f32(id&2u));
  return Varyings(vec4f(uv*2.-1.,.000001,1.),vec3f(0.),uv,vec3f(0.));
}

fn project_world(world: vec3f, color: vec3f, st: vec2f) -> Varyings {
  let v=world-frame.eye;
  let z=dot(v,frame.F);
  // A grounded sprite may carry an eye-ray depth adjustment for its
  // lowest row. Keep clip W intact for exact screen coordinates and UVs. Depth is reversed, .045/z less a little,
  // so the far plane stays at 750 m.
  let nearTerm=.09*select(1.,color.z,mode==2);
  return Varyings(vec4f(dot(v,frame.R)*frame.scale*.5625*frame.zoomX,dot(v,frame.U)*frame.scale*frame.zoomY,nearTerm*.5-z*.00006,z),color,st,world);
}

@vertex fn world_vertex(@location(0) pos: vec3f, @location(1) color: vec3f, @location(2) st: vec2f) -> Varyings {
  var world=pos;
  if(mode==2||mode==3){world+=frame.R*(st.x-.5)*color.x+vec3f(0.,(1.-st.y)*color.y,0.);}
  return project_world(world,color,st);
}

@vertex fn model_vertex(
  @location(0) pos: vec3f, @location(1) color: vec3f, @location(2) st: vec2f,
  @location(3) x: vec3f, @location(4) y: vec3f, @location(5) z: vec3f,
  @location(6) origin: vec3f, @location(7) tint: vec3f,
) -> Varyings {
  return project_world(origin+mat3x3f(x,y,z)*pos,color*tint,st);
}

fn hash(p: vec2f) -> f32 { var p3=fract(p.xyx*vec3f(.1031,.103,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
fn cloud(p: vec2f) -> f32 { let a=floor(p); var f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(a),hash(a+vec2f(1.,0.)),f.x),mix(hash(a+vec2f(0.,1.)),hash(a+1.),f.x),f.y); }
fn floor_mod(x: f32, y: f32) -> f32 { return x-y*floor(x/y); }

@fragment fn world_fragment(at: Varyings) -> @location(0) vec4f {
 let eye=frame.eye; let R=frame.R; let U=frame.U; let F=frame.F; let haze=frame.haze; let zenith=frame.zenith;
 let flashPoint=frame.flashPoint; let flashTint=frame.flashTint; let flashRange=frame.flashRange;
 let skyTime=frame.skyTime; let farZ=frame.farZ; let scale=frame.scale; let day=frame.day; let vault=frame.vault;
 let pigment=at.pigment; let uv=at.uv; let world=at.world;
 // The metres one screen pixel spans here: a pattern finer than that fades to its mean, or it crawls as the eye moves.
 let fw=fwidth(world); let span=max(fw.x,max(fw.y,fw.z));
 if(mode==4){
  let f=(uv*2.-1.)*vec2f(1.77778,1.)/scale/vec2f(frame.zoomX,frame.zoomY);
  let ray=normalize(F+R*f.x+U*f.y);
  var c=mix(haze,zenith,smoothstep(-.055,.78,ray.y));
  if(day>.5){
   let u=ray.xz/max(.065,ray.y+.08)*vec2f(1.75,3.);
   let noise=cloud(u)*.53+cloud(u*2.6)*.28+cloud(u*7.)*.12+cloud(u*18.)*.07;
   c+=smoothstep(.1,.35,ray.y)*(.18*vec3f(.95,.77,.62)*smoothstep(.4,.63,noise)-.06*smoothstep(.62,.7,noise));
   let sun=length(ray-moonSun);
   c+=vec3f(.59,.4,.21)*(.62*exp(-sun*3.2)+.85*exp(-sun*13.)+1.-smoothstep(.046,.05,sun));
   ${RAUM_SKY}
  }
  let fragCoord=vec2f(at.position.x,frame.height-at.position.y);
  return vec4f(c+(hash(fragCoord)-.5)*.022,1.);
 }
 let dist=length(world-eye);
 let a=min(1.,dist/farZ); var fog=smoothstep(.015,1.,a)*.9+.1*a;
 if(mode==5){let l=length(uv-.5)*2.;let e=pow(max(0.,1.-l),3.);return vec4f(pigment*e*(1.-fog),1.);}
 var col=pigment;
 if(mode>0){
  // The cut-out is the picture's own pixel. The colour, stored premultiplied, is the average of the picture's pixels
  // under the screen's, read in up to eight steps along its longer side: a floor seen edgewise keeps its lines.
  let shape=textureSampleLevel(tex,nearest,uv,0.).a;
  let size=vec2f(textureDimensions(tex));let across=dpdx(uv);let down=dpdy(uv);
  let along=select(down,across,length(across*size)>length(down*size));
  let steps=clamp(ceil(length(along*size)/max(min(length(across*size),length(down*size)),1.)),1.,8.);
  var t=vec4f(0.);
  for(var i=0.;i<steps;i+=1.){t+=textureSampleGrad(tex,blended,uv+along*((i+.5)/steps-.5),along/steps,along/steps);}
  if(shape<.43){discard;}col=t.rgb/max(t.a,.001);
  if(mode==6){col*=pigment;}
 }else{
  let cells=select(35.,20.,day>.5);let q=floor(world*cells);let grain=hash(q.xy+q.z*vec2f(3.47,7.1));
  col*=.95+.1*mix(grain,.5,smoothstep(.5,1.,span*cells));
 }
 if(day<.5){let bounce=clamp((world.y+.25)*.9,0.,1.);col*=mix(.84,1.08,bounce);col+=vec3f(.006,.011,.019);${WRECK_LIGHTING}}
 else {col*=vec3f(1.06,1.,.96);${RAUM_LIGHTING}}
 if(flashRange>0.){
  let delta=(world-flashPoint)/flashRange;
  let q=max(0.,1.-dot(delta,delta));col+=flashTint*q*q*(.33+col);
 }
 col=mix(col,haze,fog);
 if(vault.x>=0.){
  let emit=vault.y; let surge=vault.z;
  if(mode==2&&abs(world.z+70.)<2.95&&abs(world.x)<3.3){
   col*=mix(vec3f(.105,.145,.23),vec3f(1.),smoothstep(.01,.9,vault.x));
  }else{
   let w=smoothstep(52.,67.,-world.z);
   let halo=1.-smoothstep(1.,6.,distance(world.xy,vec2f(0.,1.92)));
   col*=1.-vec3f(.68,.73,.69)*emit;
   col+=vec3f(.28,.031,.012)*halo*emit*w*(.48+surge);
  }
 }
 return vec4f(col,1.);
}
`;
