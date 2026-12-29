import type { CourtPulse } from '../platform/courtPulse.ts';

/** Append two aligned vectors to the existing camera block. Keep cinematic and
 * offline scenes dry when there's no reading, including after a return to orbit. */
export const courtUniforms = 160;
export function weather(params: Float32Array, state: CourtPulse | undefined, t: number, steady: boolean) {
  params.fill(0, 152, 160);
  if (t < 52.5 || !state) return 0;
  params[152] = state.rain;
  params[153] = state.fog;
  params[154] = state.wind;
  params[155] = Number(state.axis);
  for (let i = 0; i < 4; i++) params[156 + i] = state.wards[i] ?? 0;
  // The GPU scatters each parcel. Neither the depth pass nor a JS particle
  // buffer needs to travel between the GPU and the game worker.
  return steady || state.rain < 0.02 ? 0 : Math.round(2400 * state.rain);
}

/** A second static projection over only the playable waterfront. Looking
 * straight down makes the rain stop on roofs, overpasses and raised decking.
 * It also prevents a lamp from reflecting in the dry floor inside a shop. */
export const COURT_RAIN = /* wgsl */ `
@group(0) @binding(14) var roofs:texture_depth_2d;
const cityExtent=vec2f(48.,96.);
@vertex fn fromSky(@location(0) p:vec3f)->@builtin(position) vec4f{
 return vec4f(p.xz/cityExtent*vec2f(1.,-1.),(48.-p.y)/56.,1.);
}
fn rainHeight(at:vec2f)->f32 {
 if(any(abs(at)>=cityExtent)){return -8.;}
 let uv=.5+.5*at/cityExtent;
 let pos=vec2i(uv*vec2f(textureDimensions(roofs)));
 return 48.-56.*textureLoad(roofs,pos,0);
}
struct Drop { @builtin(position) p:vec4f, @location(0) uv:vec2f, @location(1) fade:f32, }
@vertex fn sprinkle(@builtin(vertex_index) k:u32, @builtin(instance_index) i:u32)->Drop{
 // A wrapping volume of drops fixed to the world, never to the camera.
 let key=f32(i)+1.;
 let dice=fract(vec3f(key)*vec3f(.61803399,.75487766,.4301597));
 let uv=array<vec2f,6>(vec2f(-1.,0.),vec2f(1.,0.),vec2f(1.,1.),vec2f(1.,1.),vec2f(-1.,1.),vec2f(-1.,0.))[k];
 let age=fract(dice.z+u.eye.w*(.91+.36*dice.y));
 let fall=vec3f(.24,.0,.18)*u.weather.z-vec3f(0.,1.,0.);
 let free=dice.xy*28.+age*fall.xz*10.;
 let horizontal=u.eye.xz+28.*(fract((free-u.eye.xz)/28.+.5)-.5);
 let r=length(horizontal-u.eye.xz);
 // A fixed vertical span covers both decks without tracking stairs or head bob.
 let height=8.-10.*age;
 let taper=smoothstep(.75,2.,r)*(1.-smoothstep(9.,14.,r));
 let top=rainHeight(horizontal);
 let fade=taper*smoothstep(top,top+.17,height)*smoothstep(.0,.1,age);
 let streak=.115+dice.x*.11;
 let corner=vec3f(horizontal.x,height,horizontal.y)-u.eye.xyz
      + u.right.xyz*(.004+r*.00096)*uv.x-fall*uv.y*streak;
 let xy=vec2f(dot(corner,u.right.xyz)/u.right.w,dot(corner,u.up.xyz))/u.up.w;
 return Drop(vec4f(xy,.09,dot(corner,u.front.xyz)),uv,fade);
}
@fragment fn falling(a:Drop)->@location(0) vec4f{
 let alpha=a.fade*(1.-abs(a.uv.x))*(1.-a.uv.y)*.62;
 return vec4f(mix(vec3f(.81,.88,.95),vec3f(.39,.58,.81),u.front.w),alpha);
}
// A broad, broken sky reflection under narrow pools of real point light.
// Ripples occupy the wet part of the pavement only, attenuated below a pixel.
fn sheetWater(point:vec3f,view:vec3f,step:vec2f,base:vec3f,lamps:vec3f)->vec3f{
 let time=u.eye.w*(1.-u.fx.x);
 let cell=point.xz*2.7;
 let r=cellCode(floor(cell));
 let age=fract(time*1.7+r);
 let dist=length(fract(cell)-.5);
 let ringlet=(1.-smoothstep(.012,.052,abs(dist-.38*age)))*(1.-age);
 let breakup=textureSampleLevel(noises,wrapped,point.xz*.23,2,1.).r;
 let pool=smoothstep(.22,.64,breakup+.13*r)*u.weather.x;
 let fresnel=(1.-view.y)*(1.-view.y);
 let reflection=mix(vec3f(.39,.48,.57),vec3f(.07,.124,.21),u.front.w);
 let ripple=ringlet*pool*(1.-smoothstep(.011,.05,length(step)))*(1.-u.fx.x);
 return mix(base,base*.56+reflection*(.13+.57*fresnel),.28*u.weather.x+.65*pool)
     + (.29+.71*pool)*u.weather.x*lamps + ripple*vec3f(.10,.14,.15);
}
`;

export const COURT_AIR = /* wgsl */ `
// Two heights along the view give the bank parallax. Damp air hugs the
// waterfront. Higher up, the view opens into the industrial smoke layer.
fn courtAir(p:vec3f,distance:f32,night:f32,col:vec3f)->vec3f {
 let fog=u.weather.y;
 let drift=u.eye.w*(1.-u.fx.x)*(.18+u.weather.z)*vec2f(.012,.009);
 let depth=min(distance,240.);
 let direction=(p-u.eye.xyz)/max(.01,distance);
 let close=u.eye.xyz+direction*depth*.29;
 let far=u.eye.xyz+direction*depth*.78;
 let smog=exp(-abs(far.x+18.)*.084-abs(far.z+54.)*.06-abs(far.y-9.)*.12);
 let damp=.0039*fog+.0014*u.weather.x;
 var density=smog*.018;
 if(damp>.000001){
  let nearNoise=textureSampleLevel(noises,wrapped,close.xz*.011-drift,4,1.).r;
  let farNoise=textureSampleLevel(noises,wrapped,far.xz*.009-drift*.66,4,1.).r;
  let layer=(1.-smoothstep(2.,24.,close.y))*(.42+.9*nearNoise)
            +(1.-smoothstep(3.,36.,far.y))*(.25+.62*farNoise);
  density+=damp*layer;
 }
 let air=mix(vec3f(.60,.625,.66),vec3f(.11,.17,.26),night)
          + smog*vec3f(.23,.046,-.04);
 return mix(air,col,exp(-density*max(0.,depth-4.)));
}
`;
