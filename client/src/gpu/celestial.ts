// A local sky direction is independent of the lens, ship and player. The sky shaders
// intersect the same sphere before weather and silhouettes cover the view.
import { RAUM_MOON } from '../platform/skyCatalog.ts';

const vector = (values: readonly number[]) => 'vec3f(' + values.map((x) => x.toFixed(9)).join(',') + ')';
const seed = RAUM_MOON.seed >>> 0;

/** Coordinates are anchored to the lunar disc, so terrain never slides as the camera turns. */
export const LUNAR_SKY = /* wgsl */ `
// The angle one screen pixel spans, which each sky's entry sets from its rays: what is finer fades to its mean.
var<private> raySpan: f32;
const moonAxis = ${vector(RAUM_MOON.direction)};
const moonSun = ${vector(RAUM_MOON.sun)};
const moonSize = ${Math.sin(RAUM_MOON.radius).toFixed(9)};
const moonSeed = vec2f(${seed & 65535}.,${seed >>> 16}.) * .001;

fn moonGrain(cell: vec2f, seed:vec2f) -> f32 {
  var p=fract((cell.xyx+seed.xyy)*vec3f(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}

fn moonNoise(p: vec2f, seed:vec2f) -> f32 {
  let a=floor(p);
  let st=fract(p);
  let f=st*st*(3.-2.*st);
  let lo=mix(moonGrain(a,seed),moonGrain(a+vec2f(1.,0.),seed),f.x);
  let hi=mix(moonGrain(a+vec2f(0.,1.),seed),moonGrain(a+1.,seed),f.x);
  return mix(lo,hi,f.y);
}

// Depress the near wall of a crater and catch light on the far wall and lip.
// Keep the whole bowl in one cell so that adjacent cells need no extra samples.
// Its lip is no thinner than span, the cells a pixel holds, and a bowl under a pixel is gone.
fn moonCrater(p: vec2f, key: vec2f, seed:vec2f, span:f32) -> f32 {
  let cell=floor(p);
  let r=moonGrain(cell+19.,seed);
  let center=vec2f(moonGrain(cell,seed),moonGrain(cell-4.,seed))-.5;
  let bowlSize=.12+.16*r;
  let q=(fract(p)-.5-center*.32)/bowlSize;
  let d=length(q);
  let soft=span/bowlSize;
  let bowl=1.-smoothstep(.46-.4*soft,.99+.4*soft,d);
  let lip=(1.-smoothstep(.02,.23+.6*soft,abs(d-.94)))/(1.+2.6*soft);
  let slope=(lip-.91*bowl)*dot(q,key);
  return (.14*lip-.11*bowl+.39*slope)*smoothstep(.16,.68,r)*(1.-smoothstep(.6,1.8,soft));
}

fn lunarSky(ray: vec3f, skyColor: vec3f, air: vec3f, clarity: f32) -> vec3f {
  return satellite(ray,skyColor,air,clarity,moonAxis,moonSize,moonSeed);
}

fn satellite(ray:vec3f, skyColor:vec3f, air:vec3f, clarity:f32, axis:vec3f, size:f32, seed:vec2f) -> vec3f {
  return litSatellite(ray,skyColor,air,clarity,axis,size,seed,moonSun);
}

fn litSatellite(ray:vec3f, skyColor:vec3f, air:vec3f, clarity:f32, axis:vec3f, size:f32, seed:vec2f, star:vec3f) -> vec3f {
  let toCenter=dot(ray,axis);
  if(toCenter<1.-.55*size*size){return skyColor;}
  let east=normalize(cross(axis,vec3f(0.,1.,0.)));
  let north=cross(east,axis);
  let q=vec2f(dot(ray,east),dot(ray,north))/size;
  let rr=dot(q,q);
  let limb=sqrt(max(0.,1.-rr));
  let n=(ray*toCenter-axis)/size-ray*limb;
  let key=vec2f(dot(star,east),dot(star,north));
  let p=q*(1.+.34*(1.-limb));
  let span=raySpan/size;
  let fault=moonNoise(p*5.6+1.93,seed);
  let hills=mix(moonNoise(p*13.3+.55*fault,seed),.5,smoothstep(.6,2.,13.3*span));
  let dust=mix(moonNoise(p*38.4+1.13*hills,seed),.5,smoothstep(.4,2.,38.4*span));
  let mare=moonNoise(p*2.7+.27*hills,seed)+.33*(fault-.5)+.18*(hills-.5);
  let plains=smoothstep(.35,.53,mare);
  let scars=moonCrater(p*1.85+.26,key,seed,1.85*span)+.77*moonCrater(p*4.7+.5,key,seed,4.7*span)+
    .53*moonCrater(p*10.3,key,seed,10.3*span);
  let rock=.64+.28*plains+.21*(dust-.5)+.23*(hills-.5)+scars;
  let sunward=dot(n,star)+.15*(rock-.76);
  let direct=sqrt(max(0.,sunward))*smoothstep(-.06,.12,sunward);
  let fill=vec3f(.29,.36,.47)*(.72+.28*limb);
  let color=rock*(fill+vec3f(1.12,1.05,.91)*direct);
  let rim=max(.032,1.2*span);
  let edge=1.-smoothstep(1.-rim,1.+rim,rr);
  return mix(skyColor,mix(air,color,clarity),edge);
}
`;
