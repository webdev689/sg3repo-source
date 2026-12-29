// WebGPU 2.1's bridge materials, drawn into the Keel's colour, emission and
// depth attachments. The Keel stores its scene bottom row first until composite.
import { CHART_GLASS } from '../platform/vessel.ts';
import { BRIDGE_AXIS } from './bridgeAxis.ts';
import { BRIDGE_SKY } from './bridgeSky.ts';
import { LUNAR_SKY } from './celestial.ts';
import { SLOTS, SURFACE } from './surface.ts';

// Seven sites and the count share two vec4s. Forward the normals flat from
// three sky vertices instead of fetching up to fourteen texels per ground pixel.
const sites = [0, 1, 2, 3, 4, 5, 6] as const;

export const BRIDGE_SHADER = /* wgsl */ `
${LUNAR_SKY}${SURFACE}${SLOTS}
struct Companion {
  axis: vec3f,
  size: f32,
  seed: vec2f,
  world: f32,
  pad: f32,
}

struct BridgeView {
  // Spare component: chart lift, negative during a warp collapse.
  eye: vec4f,
  // Each direction before one ink of the lamps' light, as the deck's view has them.
  right: vec4f,
  up: vec4f,
  forward: vec4f,
  focal: vec4f,
  chart: vec4f,
  orbit: vec4f,
  bodies: array<Companion,6>,
  // Strike scale, width, reflected light and beam force. Ground normals with radii.
  strike: vec4f,
  hits: array<vec4f,3>,
  // Seven geographic regions at most. The last channel gives the count.
  growth: array<vec4f,2>,
  // The deck's paint, and how far under way the vessel is.
  paint: vec4f,
}
@group(0) @binding(0) var<uniform> camera: BridgeView;
@group(0) @binding(1) var deckAtlas: texture_2d<f32>;
@group(0) @binding(4) var chartGlass: texture_2d<f32>;
@group(0) @binding(6) var slots: texture_2d<u32>;

struct Output {
  @location(0) color: vec4f,
  @location(1) emission: vec4f,
}

${BRIDGE_AXIS}
${BRIDGE_SKY}

fn companions(ray: vec3f, view: Pixel, background: vec3f) -> vec3f {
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
      let cover = saturate(.5 + (1. - sqrt(r2)) * body.size / raySpan);
      if (cover > 0.) {
        let normal = q - ray * sqrt(max(0.,1. - r2));
        let host = i32(body.world);
        // Its map at the scale of its middle, where a pixel spans the least of it.
        let step = raySpan / (body.size * orbTau);
        let surface = orbMaterial(Spot(orbBody(normal,host,0.),vec2f(step,0.),vec2f(0.,step)),host,vec2f(0.));
        result = mix(result,surface.rgb * (.22 + max(0.,dot(normal,moonSun))),cover);
      }
    }
  }
  return result;
}

struct SkyVertex {
  @builtin(position) pos: vec4f,
  @location(0) ray: vec3f,
  ${sites.map((i) => `@location(${i + 1}) @interpolate(flat) region${i}: vec4f,`).join('\n  ')}
}

fn groundSite(index:i32) -> vec4f {
  if (index >= i32(camera.growth[1].w)) {return vec4f(0.);}
  return vec4f(regionNormal(i32(camera.orbit.y),index),camera.growth[index/4][index%4]);
}

fn readSites(pixel: SkyVertex) {
  territory = array<vec4f,7>(${sites.map((i) => `pixel.region${i}`).join(', ')});
}

@vertex fn windowVertex(@builtin(vertex_index) i:u32) -> SkyVertex {
  let corner = vec2f(f32((i<<1)&2u), f32(i&2u))*2.0 - 1.0;
  let xy = corner / camera.focal.xy;
  return SkyVertex(vec4f(corner,1.,1.), camera.forward.xyz + camera.right.xyz*xy.x - camera.up.xyz*xy.y,
    ${sites.map((i) => `groundSite(${i})`).join(', ')});
}

@fragment fn windowColor(pixel:SkyVertex) -> Output {
  readSites(pixel);
  let ray = normalize(pixel.ray);
  let across = dpdx(ray);
  let down = dpdy(ray);
  raySpan = max(length(across),length(down));
  let view = Pixel(across,down);
  let time = camera.orbit.x;
  let jump = smoothstep(0.,.85,camera.paint.w);
  var color = vec3f(0.);
  if (jump < 1.) {color = bridgeSky(ray,view,i32(camera.orbit.y),time,camera.orbit.z);}
  if (jump > 0.) {color = saturate(mix(color,orbSpace(ray,view,time)*(1.-.72*jump) + orbWarp(ray,view,time),jump));}
  let echo = departingLight(ray);
  return Output(vec4f(color+echo,1.),vec4f(echo,0.));
}

// One cylindrical sweep of the same sky for the expedition renderer. The attached deck is
// tangent to the primary, with the observation band canted toward the surface. Keep north
// aligned across the four walls, including across the wrap behind the observer.
@fragment fn stationSky(pixel:SkyVertex) -> @location(0) vec4f {
  readSites(pixel);
  let uv = pixel.pos.xy / vec2f(1536.,768.);
  let longitude = (uv.x-.5)*orbTau;
  let latitude = (.5-uv.y)*.5*orbTau;
  let aim = latitude - .385*cos(latitude);
  let north = normalize(cross(vec3f(1.,0.,0.), -windowCenter));
  let ray = (sin(longitude)*vec3f(1.,0.,0.) - cos(longitude)*north)*cos(aim) - windowCenter*sin(aim);
  let across = dpdx(ray);
  let down = dpdy(ray);
  raySpan = max(length(across),length(down));
  let color = bridgeSky(ray,Pixel(across,down),i32(camera.orbit.y),camera.orbit.x,camera.orbit.z);
  return vec4f(color,1.);
}

// Light rises from the six actual apertures on the glass. The shafts
// widen on the way up. A warp folds them toward the lumen at the centre.
struct Projector {
  @builtin(position) pos: vec4f,
  @location(0) local: vec2f,
  @location(1) @interpolate(flat) power: vec2f,
}

const plateY = ${CHART_GLASS.height};
const plateX = ${(CHART_GLASS.halfWidth * CHART_GLASS.port) / 384};
const plateZ = ${(CHART_GLASS.halfDepth * CHART_GLASS.slit) / 240};

@vertex fn projector(@builtin(vertex_index) i:u32, @builtin(instance_index) slot:u32) -> Projector {
  let t = abs(camera.eye.w);
  let phase = select(0.,1.-smoothstep(.41,.88,t),camera.eye.w < 0.);
  let lift = smoothstep(.32,.86,t);
  let side = select(-1.,1.,slot >= 3u);
  let row = f32(slot % 3u)-1.;
  let edge = f32(i & 1u)*2.-1.;
  let up = f32(i >> 1u);
  let foot = vec3f(side*plateX,plateY+.006,row*plateZ);
  let spread = mix(.11,.3,abs(row)) * lift;
  let tip = vec3f(foot.x*(1. + spread - phase),plateY+lift*(1.19+.17*abs(row)),foot.z*(1.+.39*lift-phase));
  let breadth = mix(.029,.24+abs(row)*.095,up);
  let point = mix(foot,tip,up) + camera.right.xyz*(edge*breadth);
  let pt = point - camera.eye.xyz;
  let w = dot(pt,camera.forward.xyz);
  let xy = vec2f(dot(pt,camera.right.xyz),-dot(pt,camera.up.xyz)) * camera.focal.xy;
  let pos = vec4f(xy,(w-.05)*120./119.95,w);
  let pulse = .95+.05*cos(2.*camera.orbit.x+side+row);
  return Projector(pos,vec2f(edge,up),vec2f(pulse*lift*(1.+phase),phase));
}

@fragment fn shafts(input:Projector) -> Output {
  let x = abs(input.local.x);
  let y = input.local.y;
  let core = 1.-smoothstep(.0,.13,x);
  let spill = (1.-smoothstep(0.,1.,x));
  let air = (.028*spill*spill+.027*core)*(1.-smoothstep(.0,.92,y));
  let lamp = (.18*core+.26*spill)*exp2(-56.*y);
  let color = mix(vec3f(.095,.55,1.),vec3f(.46,.95,1.),input.power.y);
  let glow = color * ((air+lamp)*input.power.x);
  return Output(vec4f(glow,0.),vec4f(glow*.49,0.));
}

struct Placed {
  @builtin(position) pos: vec4f,
  @location(0) @interpolate(perspective, centroid) point: vec3f,
  @location(1) @interpolate(perspective, centroid) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) detail: vec4f,
  @location(4) @interpolate(perspective, centroid) inside: vec2f,
}

@vertex fn place(@location(0) pos:vec3f, @location(1) normal:vec3f,
                 @location(2) uv:vec2f, @location(3) detail:vec4f) -> Placed {
  let n = 0.05;
  let f = 120.0;
  let pt = pos - camera.eye.xyz;
  let w = dot(pt,camera.forward.xyz);
  let xy = vec2f(dot(pt,camera.right.xyz),-dot(pt,camera.up.xyz)) * camera.focal.xy;
  return Placed(vec4f(xy,(w-n)*f/(f-n),w),pos,normal,uv,detail,uv);
}

@fragment fn steel(input: Placed) -> Output {
  // Read here, where every pixel of the quad still runs: a branch below may leave its neighbours out.
  let across = dpdx(input.uv);
  let down = dpdy(input.uv);
  let material = input.detail;
  let view = normalize(camera.eye.xyz - input.point);
  var normal = normalize(input.normal);
  if(dot(normal,view)<0.) {normal=-normal;}
  let rim=pow(1.-clamp(dot(view,normal),0.,1.),3.);
  let light=normalize(vec3f(-.68,.61,-.46));
  let lit=max(dot(normal,light),0.);
  if(material.x>9.5){
    // Live chart fills the 1.6:1 glass. Only the 2.25:1 fallback pane needs letterboxing.
    let fit = vec2f(1.,camera.chart.z / camera.chart.w / 1.6);
    let uv = (input.inside - .5) * fit + .5;
    let pane = vec4f(camera.chart.xy,camera.chart.xy + camera.chart.zw);
    let share = camera.chart.zw / vec2f(textureDimensions(chartGlass));
    let at = camera.chart.xy / vec2f(textureDimensions(chartGlass)) + uv * share;
    var ink = surfaceAt(chartGlass,skySampler,at,across * fit * share,down * fit * share,pane).rgb;
    if(uv.y < 0. || uv.y > 1.) {ink = vec3f(.008,.023,.03);}
    let shine=smoothstep(0.55,1.,rim);
    // The lit rim, no thinner than a pixel: farther off it widens and dims alike.
    let rimWidth=max(vec2f(.009),abs(across)+abs(down));
    let glint=(1.-smoothstep(vec2f(0.),rimWidth,min(input.inside,1.-input.inside)))*.009/rimWidth;
    let c=ink*1.18+vec3f(.006,.054,.078)*(1.+shine)+vec3f(.03,.56,.84)*max(glint.x,glint.y);
    return Output(vec4f(c,1.),vec4f(c*smoothstep(.5,1.,length(c)),1.));
  }
  let albedo=surfaceAt(deckAtlas,skySampler,input.inside,across,down,slotAt(slots,deckAtlas,input.inside));
  let pos=input.point;
  let radius=length(pos.xz);
  let floorLight=0.45+0.46*max(0.,normal.y);
  let window=normalize(vec3f(.001,1.,-2.)+vec3f(pos.x,.0,pos.z)*.31);
  let lamps=vec3f(camera.right.w,camera.up.w,camera.forward.w)*floorLight*(.47+max(0.,dot(window,normal))*.63+.17*lit);
  let warm=vec3f(1.,.5,.18)*(.14+.27*max(normal.y,0.))*(1.-smoothstep(.15,1.4,abs(radius-4.9)));
  let panel=vec3f(.13,.68,1.)*max(0.,dot(normal,normalize(vec3f(.001,1.08,.001)-pos))) * (1.-smoothstep(1.,3.,radius));
  let tint=camera.paint.rgb;
  let bright=mix(albedo.rgb,tint*max(albedo.r,max(albedo.g,albedo.b)),material.z);
  var litDeck=bright*(lamps+warm+panel+.19)*material.y+vec3f(.12,.21,.26)*rim*.4;
  // Illuminate nearby metal in bridge space. Floor reflections stretch
  // across the brushed surface, strongest along the two banks of ports.
  if (camera.eye.w != 0. && radius < 4.2) {
    let lift = smoothstep(.21,.84,abs(camera.eye.w));
    let discharge = select(0.,1.-smoothstep(.43,.79,abs(camera.eye.w)),camera.eye.w < 0.);
    let local = vec3f(abs(pos.x)-plateX,plateY+.22-pos.y,pos.z);
    let lamp = normalize(vec3f(.0,plateY+.38,.0)-pos+vec3f(.0001));
    let litSide = max(.0,dot(normal,lamp));
    let u = local*vec3f(.9,.51,.42);
    let sheen = exp2(-1.53*dot(u,u)) * (.22+.78*litSide);
    let bounced = reflect(-view,normal);
    let glint = pow(saturate(dot(lamp,bounced)),9.) * (1.-smoothstep(1.,3.8,radius));
    let hue = mix(vec3f(.092,.52,.98),vec3f(.27,.84,1.),discharge);
    litDeck += lift*hue*(bright*.89*sheen+.16*glint);
  }
  // The ship's confirmed jump throws light from the bow windows aft.
  // No jump or steady motion means no sweep.
  if (camera.paint.w > 0.) {
    let band = .5+.5*cos(1.72*pos.z - 4.2*camera.orbit.x);
    let exposure = (.18 + .48*max(-normal.z,0.) + .22*max(normal.y,0.))*(.76+.24*band);
    litDeck += camera.paint.w * vec3f(.3,.58,.93) * exposure*(bright+vec3f(.04));
  }
  let bounce = camera.strike.z * floorLight * (.12 + .88 * max(0.,dot(window,normal)));
  let c=mix(litDeck + bright*vec3f(.98,.27,.095)*bounce,bright*1.15,saturate(material.x));
  return Output(vec4f(c,1.),vec4f(c*material.x,1.));
}
`;
