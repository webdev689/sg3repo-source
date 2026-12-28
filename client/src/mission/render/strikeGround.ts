// What a strike does to the ground and everything standing on it: the warnings laid on it before, the light of the
// blast, the beam and the fires, the soil thrown along it, and where it is burnt, melted or still glowing after. The
// world's own shader takes these in at `strikeLit` and `strikeWarned`; the trial pages' shaders say the same in GLSL.

import type { StrikeWork } from '../../rules/ordnance.ts';
import { inView } from './geometry.ts';
import type { StrikeView } from './strikeLayer.ts';
import { sunSlope } from './fieldShadows.ts';

// One pass per commander and one per army. Each needs a position and the inverse of the projected axes.
const flights = 6;
const bodyStart = 192 + flights * 8;

/** Where each of the uniform's fields starts, in floats. */
export const STRIKE_AT = {
  /** The fires near enough to matter: where each is and how bright. */
  fires: 0,
  /** Where a round is about to land, and how much of its fall is left, 1 to 0. Then how wide each one's ring is. */
  lands: 32,
  rims: 64,
  blasts: 72,
  /** The scorch each great blast leaves, and its age: below zero for none. */
  scorch: 84,
  /** The vessel's gun decks, on its picture, and how brightly each flashes. */
  decks: 108,
  beam: 120,
  beamUp: 124,
  /** Where each call is aimed: 1 while it is aimed, 2 once it is locked, 3 as the beam burns, 4 for allied fire. */
  marks: 128,
  /** Each warning's shape (`ZONE`), how far it reaches, and the way it runs. */
  zones: 144,
  /** How far each warning has run: below zero once the guns have started along their lane. Then the salvo falling. */
  close: 160,
  salvo: 164,
  shock: 168,
  hullAt: 172,
  /** What the frame's strikes do to the ground, one of `TOUCHED`. */
  touched: 175,
  hullX: 176,
  hullY: 180,
  /** Whether the picture is kept steady, how far the vessel has charged, the clock and the day's light. */
  misc: 184,
  /** The middle of the ground the scars are kept for, and how far they reach from it. Then whether the vessel fires. */
  scars: 188,
  /** The jets and their shadows, two vectors each. */
  craft: 192,
  /** What each body a strike has reached went through: how far it has charred, whether it burns, how much of it is
   *  left, 1 to 0, and how far it has turned over. */
  bodies: bodyStart,
  /** The way the newest fuel of each commander's Flamethrower flies, by their seat. */
  along: bodyStart + 96,
  /** Lighting, texture burns, visible scorch bit mask and shock. */
  effects: bodyStart + 112,
  /** Combined XZ bounds of visible bomb burns. */
  extent: bodyStart + 116,
  /** Padded bounds of resident scars and the subset that can have torn glass edges. */
  soil: bodyStart + 120,
  glass: bodyStart + 124,
  /** End of the landing, call and blast arrays, then whether a flight casts a shadow. */
  limits: bodyStart + 128,
  /** Ground on which any warning can appear, independent of the strike lighting. */
  warning: bodyStart + 132,
} as const;
export const STRIKE_FLOATS = STRIKE_AT.warning + 4;
/** How many of each the ground can show at once. */
export const MOST = { fires: 8, lands: 8, blasts: 3, scorch: 6, marks: 4, bodies: 24 } as const;
/** How far from its middle a great blast's scorch shows, metres, and how much a metre up or down counts of that. A
 *  scorch never fades out, so the uniform keeps only those whose footprints can reach the view. */
export const SCORCH = { reach: 13.5, rise: 0.7 } as const;

/** What a frame's strikes do to the ground: nothing, so its shader leaves out all of theirs; light, shade or burn it;
 *  or lay a warning on it as well. */
export const TOUCHED = { not: 0, lit: 1, warned: 2 } as const;

/** Only cull the frame's copy. Slot i seeds the rays, so never compact around a hidden neighbour.
 *  Bound the ellipsoid by its longest radius, including on a pitched or rolled camera. */
export function showScorches(
  uniform: Float32Array,
  marks: readonly { at: StrikeView['eye']; born: number }[],
  view: StrikeView,
  time: number,
): void {
  if (!marks.length) return;
  const { eye, ahead } = view;
  const radius = SCORCH.reach / SCORCH.rise;
  const far = (view.visibility ?? Infinity) + radius + 0.01;
  const sides = view.sides?.();
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (let i = 0; i < marks.length; i++) {
    const {
      at: [x, y, z],
      born,
    } = marks[i]!;
    const dx = x - eye[0],
      dy = y - eye[1],
      dz = z - eye[2];
    if (born > time || dx * dx + dy * dy + dz * dz > far * far) continue;
    if (sides ? !inView(sides, x, y, z, radius) : dx * ahead[0] + dy * ahead[1] + dz * ahead[2] < -radius) continue;
    const offset = STRIKE_AT.scorch + i * 4;
    uniform[offset] = x;
    uniform[offset + 1] = y;
    uniform[offset + 2] = z;
    uniform[offset + 3] = time - born;
    left = Math.min(left, x);
    top = Math.min(top, z);
    right = Math.max(right, x);
    bottom = Math.max(bottom, z);
  }
  if (left <= right) {
    const pad = SCORCH.reach + 0.01;
    uniform.set([left - pad, top - pad, right + pad, bottom + pad], STRIKE_AT.extent);
  }
}

/** Finish the shader gates independently. A warning can coincide with any of the other effects. */
export function touched(uniform: Float32Array, burnt: boolean): number {
  const any = (from: number, to: number) => {
    for (let i = from; i < to; i++) if (uniform[i] !== 0) return true;
    return false;
  };
  const { fires, lands, rims, blasts, scorch, beam, marks, zones, shock, hullAt, misc, craft, effects } = STRIKE_AT;
  let mask = 0;
  for (let i = 0; i < MOST.scorch; i++) if (uniform[scorch + i * 4 + 3]! >= 0) mask |= 1 << i;
  const limits = STRIKE_AT.limits;
  let flashes: number = MOST.blasts;
  while (flashes && uniform[blasts + flashes * 4 - 1]! <= 0) flashes--;
  uniform[limits + 2] = flashes;
  uniform[limits + 3] = Number(uniform[craft + 3]! > 0);
  const light =
    any(fires, lands) ||
    any(blasts, scorch) ||
    any(beam, beam + 4) ||
    uniform[craft + 3]! > 0 ||
    uniform[misc + 3] !== 1;
  const dust = any(shock, hullAt);
  uniform[effects] = Number(light);
  uniform[effects + 1] = Number(burnt);
  uniform[effects + 2] = mask;
  uniform[effects + 3] = Number(dust);
  if (any(lands, rims) || any(marks, zones)) {
    warningBounds(uniform);
    return TOUCHED.warned;
  }
  return burnt || mask || light || dust ? TOUCHED.lit : TOUCHED.not;
}

/** Invert the banked wing and nose after projecting them onto the same sun plane as terrain. An edge-on
 *  wing fades out before that plane becomes singular. The caller clears the uniform once each frame. */
export function shadeFlights(
  uniform: Float32Array,
  works: readonly StrikeWork[],
  soil: (x: number, z: number) => number,
) {
  const [sx, sz] = sunSlope;
  let slot: number = STRIKE_AT.craft;
  for (const work of works) {
    const jet = work.jet ?? work.bomber;
    if (!jet) continue;
    const {
      at: [x, y, z],
      right: r,
      nose: n,
    } = jet;
    const height = y - soil(x, z);
    if (height >= 112 || height <= 0) continue;
    const rx = r[0] - sx * r[1],
      rz = r[2] - sz * r[1];
    const nx = n[0] - sx * n[1],
      nz = n[2] - sz * n[1];
    const det = rx * nz - rz * nx;
    if (Math.abs(det) <= 0.045) continue;
    const fade = Math.min(1, (112 - height) / 64);
    const alpha = fade * fade * (3 - 2 * fade) * Math.min(1, (Math.abs(det) - 0.045) / 0.2);
    uniform.set([x, y, z, alpha, nz / det, -nx / det, -rz / det, rx / det], slot);
    slot += 8;
    if (slot >= bodyStart) break;
  }
}

/** The shapes of a warning. */
export const ZONE = { none: 0, ring: 1, walk: 2, rail: 3, artillery: 4, strafe: 5, beam: 6 } as const;

/** Conservative envelope of the quantised warning shapes in landing and warned. Walking
 *  salvos and strafes run along rotated lanes. Their far corners reach hypot(114,14)
 *  and hypot(36.3,3.8) respectively. The other shapes use the call's actual radius. */
function warningBounds(u: Float32Array): void {
  const { lands, rims, marks, zones, warning, limits } = STRIKE_AT;
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity;
  const include = (at: number, r: number) => {
    const x = u[at]!,
      z = u[at + 2]!;
    x0 = Math.min(x0, x - r);
    x1 = Math.max(x1, x + r);
    z0 = Math.min(z0, z - r);
    z1 = Math.max(z1, z + r);
  };
  let rounds = 0,
    calls = 0;
  for (let i = 0; i < MOST.lands; i++) {
    const at = lands + i * 4;
    if (u[at + 3]! <= 0) continue;
    rounds = i + 1;
    include(at, u[rims + i]! + 6);
  }
  for (let i = 0; i < MOST.marks; i++) {
    const at = marks + i * 4,
      zone = zones + i * 4;
    const kind = u[zone]!;
    if (u[at + 3]! < 0.5 || kind === ZONE.none) continue;
    calls = i + 1;
    include(at, kind === ZONE.walk ? 115 : kind === ZONE.strafe ? 37 : u[zone + 1]! + 1);
  }
  u[limits] = rounds;
  u[limits + 1] = calls;
  // Rounding to 1/22 m in both axes, plus a margin for the uniform conversion.
  u[warning] = rounds || calls ? x0 - 0.06 : 1;
  u[warning + 1] = rounds || calls ? z0 - 0.06 : 1;
  u[warning + 2] = rounds || calls ? x1 + 0.06 : 0;
  u[warning + 3] = rounds || calls ? z1 + 0.06 : 0;
}

/** The scars' texture: how many texels a side, and how many a metre. It wraps, and holds the ground round the
 *  player. */
export const SCAR_SIDE = 1024;
export const SCAR_FINE = 8;
/** The window moves in cells this many texels across. Uploads stay within one cell. */
export const SCAR_STRIDE = 128;

/** The uniform in WGSL, bound as `group`. */
export const strikeUniform = (group: number) => /* wgsl */ `
struct FlightShade { at: vec4f, axes: vec4f }
struct Strikes {
  fires: array<vec4f,8>, lands: array<vec4f,8>, rims: array<vec4f,2>, blasts: array<vec4f,3>, scorch: array<vec4f,6>,
  decks: array<vec4f,3>, beam: vec4f, beamUp: vec4f, marks: array<vec4f,4>, zones: array<vec4f,4>, close: vec4f,
  salvo: vec4f, shock: vec4f, hullAt: vec4f, hullX: vec4f, hullY: vec4f, misc: vec4f, scars: vec4f,
  craft: array<FlightShade,${flights}>, bodies: array<vec4f,24>, along: array<vec4f,4>, effects: vec4f, extent: vec4f,
  soil: vec4f, glass: vec4f, limits: vec4f, warning: vec4f,
}
@group(${group}) @binding(0) var<uniform> strikes: Strikes;
@group(${group}) @binding(1) var scarred: texture_2d<f32>;`;

/** What the world's shader calls. It has `hash` and `cloud` already. */
export const STRIKE_GROUND = /* wgsl */ `${strikeUniform(3)}
// A body thrown turns over about its middle.
fn turned(reach: vec2f, high: f32, by: f32) -> vec2f {
  let middle=vec2f(0.,high*.45); let q=reach-middle; let c=cos(by); let s=sin(by);
  return middle+vec2f(q.x*c-q.y*s,q.x*s+q.y*c);
}
// A burnt body blackens, and what is burnt away goes a speck at a time: w is whether this one is still there.
fn wentThrough(col: vec3f, uv: vec2f, went: vec4f) -> vec4f {
  let there=select(0.,1.,went.z>=hash(floor(uv*96.)));
  return vec4f(mix(col,vec3f(dot(col,vec3f(.3,.5,.2)))*vec3f(.3,.26,.25),went.x*.82),there);
}
// Its own red eyes glow on, its skin glows in cracks, and one going to ash glows where it goes.
fn emberOf(col: vec3f, uv: vec2f, went: vec4f) -> vec3f {
  let ember=max(col.r-max(col.g,col.b)*1.25,0.); let gone=hash(floor(uv*96.));
  let crack=step(.86,hash(floor(uv*48.)+3.))*went.y;
  return vec3f(1.,.27,.04)*ember*1.2*went.x*.82+vec3f(1.,.36,.07)*(crack*.9+step(went.z-.1,gone)*step(went.z,.99)*1.3);
}
fn away(p: vec3f, at: vec3f, r: f32) -> f32 { let d=p-at; return r/(r+dot(d,d)); }
// The beam is a lamp as long as itself: each place is lit from the nearest point of it.
fn beamLight(p: vec3f, N: vec3f) -> vec3f {
  if(strikes.beam.w<=0.){return vec3f(0.);}
  let up=strikes.beamUp.xyz; let d=strikes.beam.xyz+up*max(0.,dot(p-strikes.beam.xyz,up))-p; let far=dot(d,d);
  return vec3f(.30,.86,1.)*strikes.beam.w*(.26+.74*max(0.,dot(N,d)/sqrt(far+.001)))*20./(20.+far);
}
fn lamps(p: vec3f, N: vec3f) -> vec3f {
  var sum=beamLight(p,N);
  for(var i=0;i<8;i++){
    let f=strikes.fires[i]; if(f.w<=0.){break;}
    let d=f.xyz-p; let far=dot(d,d);
    sum+=mix(vec3f(1.,.31,.07),vec3f(1.,.52,.2),1.5/(1.5+far))*f.w*(.24+.76*max(0.,dot(N,d)/sqrt(far+.0001)))*16./(16.+far)*16./(16.+far);
  }
  for(var i=0;i<i32(strikes.limits.z);i++){
    let b=strikes.blasts[i]; if(b.w<=0.){continue;}
    let d=b.xyz-p;
    sum+=mix(vec3f(1.,.36,.10),vec3f(1.,.94,.84),smoothstep(1.6,5.,b.w))*b.w*(.28+.72*max(0.,dot(N,d)/sqrt(dot(d,d)+.001)))*away(p,b.xyz,64.);
  }
  return sum;
}
// Project onto the banked airframe. Multiple passes cast independent silhouettes without darkening twice.
fn craftShade(p: vec3f) -> f32 {
  if(strikes.limits.w==0.){return 1.;}
  var amount=0.;
  for(var i=0;i<${flights};i++){
    let plane=strikes.craft[i];
    if(plane.at.w<=0.){break;}
    if(plane.at.y<=p.y){continue;}
    let q=sunUV(p)-sunUV(plane.at.xyz);
    if(dot(q,q)>400.){continue;}
    var a=floor(vec2f(dot(q,plane.axes.xy),dot(q,plane.axes.zw))*7.+.5)/7.;
    a.x=abs(a.x);
    let body=step(a.x,clamp(1.55-.21*max(0.,a.y),.38,1.55))*step(abs(a.y-.5),5.55);
    let wing=step(a.x,8.45)*step(a.y,2.48-.55*a.x)*step(-3.72+.04*a.x,a.y);
    let engine=step(abs(a.x-2.51),.94)*step(abs(a.y+1.88),3.66);
    amount=max(amount,plane.at.w*max(engine,max(body,wing)));
  }
  return 1.-.72*amount;
}
fn plates(x: vec2f) -> f32 {
  let c=floor(x); var a=9.; var b=9.;
  for(var j=-1;j<2;j++){for(var i=-1;i<2;i++){
    let o=c+vec2f(f32(i),f32(j)); let d=length(o+.12+.76*vec2f(hash(o),hash(o+71.3))-x);
    if(d<a){b=a;a=d;}else{b=min(b,d);}
  }}
  return b-a;
}
fn insideStrike(p: vec2f, box: vec4f) -> bool {
  return all(p>=box.xy) && all(p<=box.zw);
}
fn scarAt(q: vec2f) -> vec2f {
  if(max(abs(q.x-strikes.scars.x),abs(q.y-strikes.scars.y))>strikes.scars.z){return vec2f(0.);}
  return textureLoad(scarred,vec2i(floor(q*${SCAR_FINE}.))&vec2i(${SCAR_SIDE - 1}),0).rg;
}
// Ground that is lit, burnt, melted and dusted. N is the way it faces; level tells ground from a body standing on it.
fn strikeLit(lit: vec3f, p: vec3f, N: vec3f, level: bool) -> vec3f {
  if(strikes.hullAt.w<${TOUCHED.lit}.){return lit;}
  let day=strikes.misc.w; let clock=strikes.misc.z; let fx=strikes.effects;
  var col=lit;
  if(fx.x>0.){
    col=lit*craftShade(p)*mix(.4,1.,day);
    col+=lamps(p,N)*(.046+lit*.98);
  }
  if(!level||N.y<.02){return col;}
  // Only melted ground needs the displaced second load and the two noise hashes.
  if(fx.y>0. && insideStrike(p.xz,strikes.soil)){
    var scar=vec2f(0.);
    if(N.y>.25){scar=scarAt(p.xz);}
    if(insideStrike(p.xz,strikes.glass)){
      let grain=floor(p.xz*15.); let torn=(vec2f(hash(grain),hash(grain+37.))-.5)*.30;
      let pool=scarAt(p.xz+torn);
      if(pool.x>.9){scar=pool;}else if(scar.x>.9){scar.x=.8;}
    }
    if(scar.x>.9){
      // Melted: it runs white, then yellow, orange and red, skins over, and is left as dark glass.
      let ray=normalize(p-frame.eye); let q=floor(p.xz*20.)/20.; let age=clock-scar.y; let odd=hash(floor(p.xz*13.));
      let flow=cloud(q*2.6+vec2f(0.,clock*.22*exp(-age*.3)))*.65+cloud(q*7.+vec2f(clock*.1*exp(-age*.3),0.))*.35;
      let gap=plates(q*1.75+(vec2f(cloud(q*3.1),cloud(q*3.1+19.))-.5)*.7); let skin=smoothstep(1.2,6.,age);
      // The gaps between its plates stay hot long after the plates have set.
      var heat=1.62*exp(-age*.36)+.62*exp(-age*.085)+(flow-.5)*.95*exp(-age*.16)-.12-skin*smoothstep(.04,.24,gap)*(.34+.3*odd*exp(-age*.2));
      let sun=normalize(vec3f(castSlope().x,1.,castSlope().y));
      let bump=normalize(N+(vec3f(cloud(p.xz*9.),0.,cloud(p.zx*9.+7.))-vec3f(.5,0.,.5))*.9);
      let glint=step(.80,pow(max(dot(reflect(ray,bump),sun),0.),24.)*1.3)*day; let rim=pow(1.-abs(dot(ray,N)),3.);
      var glass=vec3f(.052,.062,.066)*(.35+.65*day)+vec3f(.05,.085,.09)*rim*(.3+.7*day)+vec3f(1.,.9,.75)*glint*.42+(odd-.5)*.018;
      // Each plate has its own shade, and the gaps are left as dark seams.
      glass*=.82+.36*cloud(q*1.75+5.); if(gap<.05){glass*=1.-.55*skin;}
      glass+=beamLight(p,N)*.22; heat=floor(max(heat,0.)*6.+.35*odd)/6.;
      var melt=vec3f(.30,.06,.03);
      if(heat>1.35){melt=vec3f(1.,.985,.86);}else if(heat>1.05){melt=vec3f(1.,.83,.38);}else if(heat>.78){melt=vec3f(1.,.60,.15);}else if(heat>.52){melt=vec3f(.95,.38,.08);}else if(heat>.30){melt=vec3f(.62,.15,.04);}
      col=mix(glass,melt,clamp(heat*3.2,0.,1.));
    }else if(scar.x>.02){
      // Burnt soil, and embers in it that glow and cool.
      let grit=hash(floor(p.xz*17.)); let burn=smoothstep(.16,.5,scar.x+(grit-.5)*.3);
      col=mix(col,vec3f(dot(col,vec3f(.3,.5,.2)))*vec3f(.25,.215,.205),burn*.84);
      let age=clock-scar.y;
      // A bullet's hole, at .86, is hotter than an ember and cools sooner.
      // At ten seconds even the brightest ember is below .18, under the .24 threshold.
      if(age<10. && scar.x>.74){
        var heat=0.;
        if(scar.x>.83){heat=1.5*exp(-age*2.6)+.95*exp(-age*.42)*(.35+.9*grit);}
        else if(grit>.42){heat=.5*exp(-age*1.3)+1.25*exp(-age*.21)*(.15+grit)*(.8+.2*sin(clock*2.3+grit*40.));}
        if(heat>.24){col+=mix(vec3f(.72,.08,.012),vec3f(1.,.74,.36),smoothstep(.45,1.5,heat))*(floor(min(heat,1.6)*5.)/5.)*(.88+.12*sin(clock*7.+grit*40.));}
      }
    }
  }
  // A great blast leaves its ground burnt in rays, with embers cooling in the bowl.
  if(fx.z>0. && insideStrike(p.xz,strikes.extent)){
    // Visit occupied slots from low to high without renumbering their noise or blend order.
    for(var bits=u32(fx.z);bits!=0u;bits=bits&(bits-1u)){
      let i=firstTrailingBit(bits);
      let mark=strikes.scorch[i];
      let v=p-mark.xyz; let scaled=v*vec3f(1.,${SCORCH.rise},1.);
      let d2=dot(scaled,scaled); if(d2>${SCORCH.reach ** 2}){continue;}
      let d=sqrt(d2);
      let a=atan2(v.z,v.x); let ray=cloud(vec2f(a*7.+f32(i)*9.,d*.23))*.6+cloud(vec2f(a*19.,d*.6))*.4;
      let burn=1.-smoothstep(4.6,6.2+8.*ray,d+(hash(floor(p.xz*34.))-.5)*.7); let age=mark.w;
      col=mix(col,vec3f(dot(col,vec3f(.3,.5,.2)))*vec3f(.26,.235,.23),burn*.86);
      // Even at the centre, 1.5*exp(-.24*8)-.55+.6 < .32. Cold rays still darken the soil.
      if(age>=8. || d>=5.6){continue;}
      let cell=cloud(floor(p.xz*9.)*.41+p.y)*.7+.3*hash(floor(p.xz*9.));
      let heat=exp(-age*.24)*(1.-smoothstep(1.2,5.6,d))*1.5-.55+cell*.6*step(.02,exp(-age*.16)-.05);
      if(heat>.32){col+=mix(vec3f(.75,.085,.012),vec3f(1.,.62,.19),smoothstep(.5,1.3,heat))*(floor(heat*5.)/5.)*(.85+.15*sin(clock*5.+cell*30.))*exp(-age*.10);}
    }
  }
  // Dust thrown out along the ground as it strikes.
  let shock=strikes.shock;
  if(fx.w>0.&&shock.w>0.&&N.y>.25){
    let delta=p.xz-shock.xy; let w=.35+shock.z*.10;
    // The hash displaces the ring by half a width. Quantising q shifts it by at most sqrt(2)/14.
    if(abs(length(delta)-shock.z)>1.5*w+.11){return col;}
    let q=floor(delta*14.)/14.; let g=1.-abs(length(q)-shock.z+w*(hash(q)-.5))/w;
    if(g>0.){col=mix(col,vec3f(.93,.74,.56)*(.35+.65*day),floor(g*3.+.5)/3.*shock.w*.55);}
  }
  return col;
}
const TAU=6.28319;
fn dashes(d: f32, R: f32, px: f32, n: f32, an: f32, run: f32) -> f32 { return step(abs(d-R),px)*step(.42,fract(an*n+run)); }
fn landing(p: vec3f, i: i32) -> f32 {
  let land=strikes.lands[i]; if(land.w<=0.||abs(p.y-land.y)>7.){return 0.;}
  let d=length(floor((p.xz-land.xz)*22.+.5)/22.); let px=max(.06,frame_width(p)*.9); let R=strikes.rims[u32(i)/4u][u32(i)%4u]; if(d>R+6.){return 0.;}
  let run=mix(.3,R+5.,land.w);
  return step(abs(d-R),px+.03)*.9+step(abs(d-run),px+.05)*.95*step(d,R+5.)+step(d,R)*(.10+.10*(1.-land.w))+step(d,.18);
}
// How much ground a pixel spans here, so a thin line stays a line far off.
fn frame_width(p: vec3f) -> f32 { return length(p-frame.eye)*2./(frame.height*frame.scale); }
// The warning's strength and whether it is the red of a locked call. The edge is where the harm really ends.
fn warned(p: vec3f, i: u32) -> f32 {
  let mark=strikes.marks[i]; let zone=strikes.zones[i]; let clock=strikes.misc.z; let close=strikes.close[i]; let kind=i32(zone.x+.5);
  if(mark.w<.5||kind==0||abs(p.y-mark.y)>16.){return 0.;}
  let locked=mark.w>1.5; let still=select(0.,1.,locked); let q=floor((p.xz-mark.xz)*22.+.5)/22.; let d=length(q); let fw=frame_width(p);
  let an=atan2(q.y,q.x)/TAU; let pulse=.05*sin(clock*15.);
  if(kind==1||kind==3){
    let R=zone.y; if(d>R+1.){return 0.;}
    let px=max(.07,fw*.9);
    var b=select(dashes(d,R,px+.04,64.,an,clock*.22),step(abs(d-R),px+.04),locked)*.95+step(abs(d-R+.75),.55)*step(abs(fract(an*24.+.5)-.5)*d*.2618,px*.7+.03)*.75;
    b+=step(d,R)*select(.035,.05+.03*sin(clock*9.),locked)+step(d,1.5)*step(.3,d)*step(min(abs(q.x),abs(q.y)),px*.7+.03)*.9;
    // While the vessel turns its guns, arrows run in to the middle.
    return b+still*step(fract(d/6.+clock*1.1),.10)*step(abs(fract(an*12.)-.5)*d*.5236,.32)*step(3.,d)*step(d,R)*.55;
  }
  if(kind==2){
    let w=zone.zw; let ahead=dot(q,w); let side=dot(q,vec2f(-w.y,w.x)); let salvo=strikes.salvo[i];
    if(ahead<-14.||ahead>114.||abs(side)>14.){return 0.;}
    var b=0.;
    for(var s=0;s<5;s++){
      if(f32(s)<salvo-.4){continue;}
      let o=vec2f(ahead-25.*f32(s),side); let r=length(o); let px=max(.07,fw*.9); let on=step(abs(f32(s)-salvo),.4);
      b+=select(dashes(r,12.5,px+.03,26.,atan2(o.y,o.x)/TAU,clock*.22*(1.-still)),step(abs(r-12.5),px+.03+.04*on),on>0.||locked)*.9+step(r,12.5)*(.04+on*(.08+.04*sin(clock*13.)));
    }
    // Arrowheads run the way the salvos walk.
    return b+step(fract((ahead-abs(side)*.8)/12.5-clock*.9),.10)*step(abs(side),1.5)*step(25.*max(0.,salvo),ahead)*step(ahead,112.)*.85;
  }
  if(kind==4){
    let R=zone.y; if(d>R+1.){return 0.;}
    let px=max(.055,fw*.8); let dash=select(step(.38,fract(an*64.+.5*clock)),1.,locked);
    let tick=step(d,R-.18)*step(R-select(.9,1.35,locked),d)*step(abs(fract(an*16.+.5)-.5)*d*.3927,px*.6+.03);
    let inner=step(abs(d-R*.5),px*.7+.02)*step(.5,fract(an*28.)); let cross=step(d,1.5)*step(.3,d)*step(min(abs(q.x),abs(q.y)),px*.6+.03);
    // Once it is locked, a hoop closes on the middle and lands with the strike.
    let hoop=still*(step(abs(d-R*close),px+.09)*.95+.16*step(R*close,d)*step(d,R));
    return step(abs(d-R),px+.05)*dash*.96+tick*.8+inner*.55+cross*.9+step(d,R)*select(.045,.10+pulse,locked)+hoop;
  }
  if(kind==5){
    let w=zone.zw; let a=dot(q,w); let s=abs(q.y*w.x-q.x*w.y); let px=max(.055,fw*.9); if(a<-.3||a>36.3||s>3.8){return 0.;}
    let edge=step(abs(s-3.5),px+.05)*select(step(.36,fract(a*.5-clock*1.1)),1.,locked); let ends=step(min(abs(a),abs(a-36.)),px+.06);
    let tick=step(s,3.5)*step(2.75,s)*step(abs(fract(a/3.+.5)-.5)*3.,px*.6+.03);
    let arrow=step(fract((a+s*.7)/4.5-clock*select(.45,1.7,locked)),select(.17,.24,locked))*step(s,2.3)*step(1.2,a)*step(a,34.6);
    // Red fills the lane as the time runs out. Then the guns wipe it away as they walk it.
    let front=36.*(1.-abs(close)); var fill=step(s,3.5)*select(.045,.10+pulse,locked);
    if(locked&&close>=0.){fill+=.17*step(a,front)*step(s,3.5)+.8*step(abs(a-front),px+.10)*step(s,3.5);}
    return select(1.,mix(.16,1.,step(36.*-close,a)),close<0.)*clamp(edge*.96+ends*.9+tick*.7+arrow*select(.6,.8,locked)+fill,0.,1.);
  }
  // A ring that burns, inside the dashed ring it hunts in.
  if(d>zone.y+.4){return 0.;}
  let px=max(.055,fw*.9); let calm=select(1.,0.,mark.w>2.5);
  let hunt=calm*step(abs(d-zone.y),px+.01)*step(.45,fract(an*44.+clock*.22*(1.-still))); let tick=step(abs(d-3.35),.34)*step(abs(fract(an*4.+.5)-.5)*d*1.57,px*.8+.03);
  // A bright ring runs in from the edge of the hunt as the vessel charges, and meets the small one as it fires.
  let near=mix(2.8,zone.y,close); let run=still*calm*(step(abs(d-near),px+.025)*.85+.13*step(d,near));
  let arrow=still*calm*step(fract(d/2.6+clock*1.6),.16)*step(abs(fract(an*8.)-.5)*d*.785,.16)*step(3.7,d)*step(d,near);
  return step(abs(d-2.8),px+.03)*mix(.8,.96,calm)+hunt*.62+tick*.8*calm+step(d,2.8)*calm*select(.07,.12+pulse,locked)+step(d,.16)*.8*calm+run+arrow*.55;
}
// The warnings lie over the haze, so a call far off still reads.
fn strikeWarned(col: vec3f, p: vec3f, fog: f32) -> vec3f {
  if(strikes.hullAt.w<${TOUCHED.warned}.){return col;}
  if(!insideStrike(p.xz,strikes.warning)){return col;}
  var red=0.; var gold=0.; var ally=0.;
  for(var i=0;i<i32(strikes.limits.x);i++){red=max(red,landing(p,i));}
  for(var i=0u;i<u32(strikes.limits.y);i++){
    let a=warned(p,i); let state=strikes.marks[i].w;
    if(state<1.5){gold=max(gold,a);}else if(state>3.5){ally=max(ally,a);}else{red=max(red,a);}
  }
  // An allied observer cannot hurt us. Keep hostile lines visible wherever their footprints cross.
  let base=mix(col,vec3f(.25,1.,.78),clamp(ally,0.,1.)*(1.-fog*.6));
  let tone=select(vec3f(1.,.325,.18),vec3f(1.,.792,.466),gold>red);
  return mix(base,tone*(1.02+.1*sin(strikes.misc.z*9.)),clamp(max(red,gold),0.,1.)*(1.-fog*.6));
}
`;
