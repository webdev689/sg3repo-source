// A local sky direction is independent of the lens, ship and player. Both sky shaders
// intersect the same sphere before weather and silhouettes cover the view.
import { RAUM_MOON } from '../platform/skyCatalog.ts';

const vector = (values: readonly number[]) => 'vec3f(' + values.map((x) => x.toFixed(9)).join(',') + ')';
const seed = RAUM_MOON.seed >>> 0;

/** Coordinates are anchored to the lunar disc, so terrain never slides as the camera turns. */
export const LUNAR_SKY = /* wgsl */ `
const moonAxis = ${vector(RAUM_MOON.direction)};
const moonSun = ${vector(RAUM_MOON.sun)};
const moonSize = ${Math.sin(RAUM_MOON.radius).toFixed(9)};
const moonSeed = vec2f(${seed & 65535}.,${seed >>> 16}.) * .001;

fn moonGrain(cell: vec2f) -> f32 {
  var p=fract((cell.xyx+moonSeed.xyy)*vec3f(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}

fn moonNoise(p: vec2f) -> f32 {
  let a=floor(p);
  let st=fract(p);
  let f=st*st*(3.-2.*st);
  let lo=mix(moonGrain(a),moonGrain(a+vec2f(1.,0.)),f.x);
  let hi=mix(moonGrain(a+vec2f(0.,1.)),moonGrain(a+1.),f.x);
  return mix(lo,hi,f.y);
}

// Depress the near wall of a crater and catch light on the far wall and lip.
// Keep the whole bowl in one cell so that adjacent cells need no extra samples.
fn moonCrater(p: vec2f, key: vec2f) -> f32 {
  let cell=floor(p);
  let r=moonGrain(cell+19.);
  let center=vec2f(moonGrain(cell),moonGrain(cell-4.))-.5;
  let q=(fract(p)-.5-center*.32)/(.12+.16*r);
  let d=length(q);
  let bowl=1.-smoothstep(.46,.99,d);
  let lip=1.-smoothstep(.02,.23,abs(d-.94));
  let slope=(lip-.91*bowl)*dot(q,key);
  return (.14*lip-.11*bowl+.39*slope)*smoothstep(.16,.68,r);
}

fn lunarSky(ray: vec3f, skyColor: vec3f, air: vec3f, clarity: f32) -> vec3f {
  let toCenter=dot(ray,moonAxis);
  if(toCenter<1.-.55*moonSize*moonSize){return skyColor;}
  let east=normalize(cross(moonAxis,vec3f(0.,1.,0.)));
  let north=cross(east,moonAxis);
  let q=vec2f(dot(ray,east),dot(ray,north))/moonSize;
  let rr=dot(q,q);
  let limb=sqrt(max(0.,1.-rr));
  let n=(ray*toCenter-moonAxis)/moonSize-ray*limb;
  let key=vec2f(dot(moonSun,east),dot(moonSun,north));
  let p=q*(1.+.34*(1.-limb));
  let fault=moonNoise(p*5.6+1.93);
  let hills=moonNoise(p*13.3+.55*fault);
  let dust=moonNoise(p*38.4+1.13*hills);
  let mare=moonNoise(p*2.7+.27*hills)+.33*(fault-.5)+.18*(hills-.5);
  let plains=smoothstep(.35,.53,mare);
  let scars=moonCrater(p*1.85+.26,key)+.77*moonCrater(p*4.7+.5,key)+.53*moonCrater(p*10.3,key);
  let rock=.64+.28*plains+.21*(dust-.5)+.23*(hills-.5)+scars;
  let sunward=dot(n,moonSun)+.15*(rock-.76);
  let direct=sqrt(max(0.,sunward))*smoothstep(-.06,.12,sunward);
  let fill=vec3f(.29,.36,.47)*(.72+.28*limb);
  let color=rock*(fill+vec3f(1.12,1.05,.91)*direct);
  let edge=1.-smoothstep(.968,1.032,rr);
  return mix(skyColor,mix(air,color,clarity),edge);
}
`;
