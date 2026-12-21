// WebGPU 2.1's bridge materials, drawn into the Keel's colour, emission and
// depth attachments. The Keel stores its scene bottom row first until composite.
import { BRIDGE_SKY } from './bridgeSky.ts';
import { LUNAR_SKY } from './celestial.ts';

export const BRIDGE_SHADER = /* wgsl */ `
${LUNAR_SKY}
struct Companion {
  axis: vec3f,
  size: f32,
  seed: vec2f,
  world: f32,
  pad: f32,
}

struct BridgeView {
  eye: vec4f,
  right: vec4f,
  up: vec4f,
  forward: vec4f,
  focal: vec4f,
  chart: vec4f,
  orbit: vec4f,
  bodies: array<Companion,6>,
  paint: vec4f,
}
@group(0) @binding(0) var<uniform> camera: BridgeView;
@group(0) @binding(1) var deckAtlas: texture_2d<f32>;
@group(0) @binding(4) var chartGlass: texture_2d<f32>;

struct Output {
  @location(0) color: vec4f,
  @location(1) emission: vec4f,
}

${BRIDGE_SKY}

fn companions(ray: vec3f, background: vec3f) -> vec3f {
  var result = background;
  for (var i = 0; i < i32(camera.orbit.w); i++) {
    let body = camera.bodies[i];
    let center = dot(ray,body.axis);
    if (center < 1.0 - 0.55 * body.size * body.size) { continue; }
    if (body.world < 0.0) {
      result = satellite(ray,result,vec3f(0.),1.,body.axis,body.size,body.seed);
    } else {
      let q = (ray*center - body.axis) / body.size;
      let r2 = dot(q,q);
      if (r2 < 1.) {
        let normal = q - ray * sqrt(1. - r2);
        let host = i32(body.world);
        let surface = orbMaterial(orbBody(normal,host,0.),host,vec2f(0.));
        result = surface.rgb * (.22 + max(0.,dot(normal,moonSun)));
      }
    }
  }
  return result;
}

struct SkyVertex {
  @builtin(position) pos: vec4f,
  @location(0) ray: vec3f,
}

@vertex fn windowVertex(@builtin(vertex_index) i:u32) -> SkyVertex {
  let corner = vec2f(f32((i<<1)&2u), f32(i&2u))*2.0 - 1.0;
  let xy = corner / camera.focal.xy;
  return SkyVertex(vec4f(corner,1.,1.), camera.forward.xyz + camera.right.xyz*xy.x - camera.up.xyz*xy.y);
}

@fragment fn windowColor(pixel:SkyVertex) -> Output {
  let color = bridgeSky(normalize(pixel.ray),i32(camera.orbit.y),camera.orbit.x,camera.orbit.z);
  return Output(vec4f(color,1.),vec4f(0.));
}

struct Placed {
  @builtin(position) pos: vec4f,
  @location(0) point: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) detail: vec4f,
}

@vertex fn place(@location(0) pos:vec3f, @location(1) normal:vec3f,
                 @location(2) uv:vec2f, @location(3) detail:vec4f) -> Placed {
  let n = 0.05;
  let f = 120.0;
  let pt = pos - camera.eye.xyz;
  let w = dot(pt,camera.forward.xyz);
  let xy = vec2f(dot(pt,camera.right.xyz),-dot(pt,camera.up.xyz)) * camera.focal.xy;
  return Placed(vec4f(xy,(w-n)*f/(f-n),w),pos,normal,uv,detail);
}

@fragment fn steel(input: Placed) -> Output {
  let material = input.detail;
  let view = normalize(camera.eye.xyz - input.point);
  var normal = normalize(input.normal);
  if(dot(normal,view)<0.) {normal=-normal;}
  let rim=pow(1.-clamp(dot(view,normal),0.,1.),3.);
  let light=normalize(vec3f(-.68,.61,-.46));
  let lit=max(dot(normal,light),0.);
  if(material.x>9.5){
    // Use the Keel's own screenMap pane. Preserve its 2.25:1 glass within the 1.6:1 table.
    let uv = (input.uv - .5) * vec2f(1.,camera.chart.z / camera.chart.w / 1.6) + .5;
    let at = camera.chart.xy + clamp(uv,vec2f(0.),vec2f(1.)) * camera.chart.zw;
    var ink = textureSampleLevel(chartGlass,skySampler,at / vec2f(textureDimensions(chartGlass)),0.).rgb;
    if(uv.y < 0. || uv.y > 1.) {ink = vec3f(.008,.023,.03);}
    let shine=smoothstep(0.55,1.,rim);
    let edge=min(input.uv,1.-input.uv);
    let c=ink*1.18+vec3f(.006,.054,.078)*(1.+shine)+vec3f(.03,.56,.84)*(1.-smoothstep(0.,.009,min(edge.x,edge.y)));
    return Output(vec4f(c,1.),vec4f(c*smoothstep(.5,1.,length(c)),1.));
  }
  let size=vec2i(textureDimensions(deckAtlas));
  let albedo=textureLoad(deckAtlas,clamp(vec2i(input.uv*vec2f(size)),vec2i(0),size-1),0);
  if(albedo.a<0.5){discard;}
  let pos=input.point;
  let radius=length(pos.xz);
  let floorLight=0.45+0.46*max(0.,normal.y);
  let window=normalize(vec3f(.001,1.,-2.)+vec3f(pos.x,.0,pos.z)*.31);
  let blue=vec3f(.54,.83,1.1)*floorLight*(.47+max(0.,dot(window,normal))*.63+.17*lit);
  let warm=vec3f(1.,.5,.18)*(.14+.27*max(normal.y,0.))*(1.-smoothstep(.15,1.4,abs(radius-4.9)));
  let panel=vec3f(.13,.68,1.)*max(0.,dot(normal,normalize(vec3f(.001,1.08,.001)-pos))) * (1.-smoothstep(1.,3.,radius));
  let tint=camera.paint.rgb;
  let bright=mix(albedo.rgb,tint*max(albedo.r,max(albedo.g,albedo.b)),material.z);
  let litDeck=bright*(blue+warm+panel+.19)*material.y+vec3f(.12,.21,.26)*rim*.4;
  let c=mix(litDeck,bright*1.15,saturate(material.x));
  return Output(vec4f(c,1.),vec4f(c*material.x,1.));
}
`;
