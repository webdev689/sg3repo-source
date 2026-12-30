// What a strike throws, burns and fires, as cards and streaks in the world's own depth: the shaders of the trial pages
// the owner approved, in WGSL. Colour is premultiplied everywhere, so one blend both lights the scene and hides it.
import { LOCAL_LIGHT } from './flash.ts';
import { FRAME } from './frameUniform.ts';
import { strikeUniform } from './strikeGround.ts';

/** The floats of one instance of each batch, as the vertex entry points below read them. */
export const DUST_FLOATS = 16;
export const FLAME_FLOATS = 11;
export const SKY_FLOATS = 17;

/** What a sky instance is, in its last float but three. */
export const SKY = { shaft: 0, foot: 1, tracer: 2, muzzle: 3, stone: 4 } as const;

const COMMON = /* wgsl */ `
${FRAME}
${strikeUniform(1)}
fn clip(p: vec3f) -> vec4f {
  let v=p-frame.eye; let ahead=dot(v,frame.F); let z=select(ahead,.00001,ahead==0.);
  return vec4f(dot(v,frame.R)*frame.scale*.5625*frame.zoomX,dot(v,frame.U)*frame.scale*frame.zoomY,.045-z*select(.00006,.000012,frame.front>=0.),z);
}
// Far things are drawn at the back of the world, never cut off by it. Depth is reversed: zero is farthest.
fn deep(p: vec3f) -> vec4f { var at=clip(p); at.z=max(at.z,at.w*.0000004); return at; }
fn mistAt(far: f32) -> f32 {
  let a=min(1.,far/frame.farZ);
  return clamp(1.-exp(-far/frame.farZ*(.51+.98*a))+.25*smoothstep(.65,1.,a),0.,1.);
}
fn corner(id: u32) -> vec2f { return vec2f(f32(id&1u),f32(id>>1u))*2.-1.; }
fn rand(p: vec2f) -> f32 { var q=fract(p.xyx*vec3f(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
fn field(x: vec2f) -> f32 { let a=floor(x); var s=fract(x); s=s*s*(3.-2.*s); return mix(mix(rand(a),rand(a+vec2f(1.,0.)),s.x),mix(rand(a+vec2f(0.,1.)),rand(a+1.),s.x),s.y); }
`;

/** Smoke, dust, sparks, jets of flame and solid shards. */
export const DUST_SHADER = /* wgsl */ `${COMMON}${LOCAL_LIGHT}
@group(1) @binding(2) var smokeTiles:texture_2d<f32>;
struct Dust {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
  @location(1) world: vec3f,
  @location(2) @interpolate(flat) tint: vec4f,
  @location(3) @interpolate(flat) options: vec3f,
}
@vertex fn dust_vertex(@builtin(vertex_index) id: u32, @location(0) centre: vec3f, @location(1) axisX: vec3f,
  @location(2) axisY: vec3f, @location(3) tint: vec4f, @location(4) options: vec3f) -> Dust {
  let uv=corner(id); let p=centre+axisX*uv.x+axisY*uv.y; var at=clip(p);
  // A mark on a wall lies just clear of it.
  // The old tyre offset is nearly two percent of camera distance. On a thin
  // wall it could pull a hole through a post several metres in front of it.
  if(options.x>11.5){at.z+=select(.000009,.0009,options.x>13.5);}
  // Tint the existing smoke and dust cards at their centre. Use the leading fire and blast
  // already selected for terrain plus the local lights. Keep trails and warning marks exact.
  var dye=tint.rgb;
  if(options.x==0. || options.x==7.){
    if(frame.flashRange>0.){
      // A backlit puff retains a cool silhouette. Light the card without a per-fragment loop.
      dye+=localLight(centre,vec4f(-frame.F*.1575,.252));
    }
    let fire=strikes.fires[0]; let blast=strikes.blasts[0];
    let fromFire=centre-fire.xyz; let fromBlast=centre-blast.xyz;
    let ember=saturate(1.-dot(fromFire,fromFire)/36.);
    let flare=saturate(1.-dot(fromBlast,fromBlast)/144.);
    dye+=vec3f(1.,.39,.11)*(.29*fire.w*ember*ember)+vec3f(1.,.55,.24)*(.15*min(2.,blast.w)*flare*flare);
  }
  return Dust(at,uv,p,vec4f(dye,tint.a),options);
}
// Two pyramids share an off-centre equator. Ring vertices are unequal, so the shards keep a wedge-like broken
// silhouette when tumbling.
@vertex fn shard_vertex(@builtin(vertex_index) id: u32, @location(0) centre: vec3f, @location(1) axisX: vec3f,
  @location(2) axisY: vec3f, @location(3) tint: vec4f, @location(4) options: vec3f) -> Dust {
  let z=normalize(cross(axisX,axisY))*options.z; let face=i32(id/3u); let turn=i32(id%3u);
  let uv=select(vec2f(select(1.,-1.,turn==0),0.),vec2f(0.,1.),turn==1);
  let sector=(face+select(1-turn/2,turn/2,face<4))%4;
  var edge=axisX;
  if(sector==1){edge=axisY;}else if(sector==2){edge=axisX*-.72;}else if(sector==3){edge=axisY*-.88;}
  let p=centre+select(edge,select(-z*.71,z,face<4)+axisX*.14,turn==1);
  return Dust(clip(p),uv,p,tint,options);
}
fn noise(p: vec2f) -> f32 { let a=floor(p); let f=fract(p); return mix(mix(rand(a),rand(a+vec2f(1.,0.)),f.x),mix(rand(a+vec2f(0.,1.)),rand(a+vec2f(1.,1.)),f.x),f.y); }
fn poly(p: vec2f) -> f32 { let q=abs(p); return max(max(q.x,q.y),.74*(q.x+q.y)); }
fn hot(t: f32) -> vec3f {
  if(t>.83){return vec3f(1.,1.,.92);} if(t>.67){return vec3f(1.,.961,.68);} if(t>.52){return vec3f(1.,.798,.343);}
  if(t>.36){return vec3f(1.,.547,.13);} if(t>.2){return vec3f(.975,.306,.062);} return vec3f(.724,.155,.036);
}
@fragment fn shard_fragment(at: Dust) -> @location(0) vec4f {
  let face=cross(dpdx(at.world),dpdy(at.world)); let N=normalize(face*sign(dot(face,frame.eye-at.world)));
  let shade=.39+.61*strikes.misc.w; let seed=at.options.y; let uv=at.uv;
  let direct=dot(N,normalize(vec3f(-.64,.69,-.41)));
  var rgb=at.tint.rgb*shade*(.53+.56*max(0.,direct)+.11*N.y);
  // Keep a few chipped texels locked to each face, even while it spins.
  if(seed>.5){
    let grain=rand(floor(uv*vec2f(12.,8.)));
    let nick=step(.61,grain)*min(1.,step(.86,abs(uv.x)+uv.y)+step(uv.y,.078));
    if(seed<1.5){rgb+=vec3f(.63,.058,.045)*(.42+.42*abs(N.z)+.24*nick);}
    else if(seed<2.5){rgb=rgb*(.8+floor(grain*3.)*.19)+vec3f(.54,.58,.59)*shade*(.42*nick+.37*step(.966,abs(N.y)));}
    else{rgb=rgb*(.82+floor(grain*4.)*.106)+vec3f(.41,.31,.24)*shade*nick*.39;}
  }
  return vec4f(mix(rgb,frame.haze,mistAt(length(at.world-frame.eye))),1.);
}
@fragment fn dust_fragment(at: Dust) -> @location(0) vec4f {
  let shade=.39+.61*strikes.misc.w; let mist=mistAt(length(at.world-frame.eye));
  var rgb=at.tint.rgb; var a=at.tint.a; var body=1.; let seed=at.options.y; let k=at.options.z; let mode=i32(at.options.x+.5);
  let uv=at.uv; let x=.5+.5*uv.x; let t=abs(uv.y);
  if(mode==0){
    // A low-poly clump of smoke or dust, with an irregular sunlit upper rim.
    var n:f32;
    if(frame.visualTier<1.5 || dot(at.world-frame.eye,at.world-frame.eye)>1764.){
      let tile=i32(fract(seed*6.173)*4.);
      let ij=clamp(vec2i((uv+1.)*16.),vec2i(0),vec2i(31));
      n=textureLoad(smokeTiles,ij+vec2i(32*tile,0),0).r;
    }else{
      let p=uv+vec2f(seed,-seed); n=noise(p*3.5)*.73+noise(p*8.)*.27;
    }
    let r=poly(uv)+.47*(n-.48);
    if(r>.91){discard;}
    let v=clamp(.48+.32*uv.y-.14*uv.x+.7*(n-.45),0.,1.);
    // Reuse the silhouette noise as a chipped rim and let the existing embers show through its breaks.
    let rim=step(.74,r)*step(.44,v);
    rgb=rgb*(.62+floor(v*4.5)*.158+.21*rim)*shade+vec3f(1.,.45,.16)*k*max(0.,1.-r);
    a*=.94-.32*step(.55,r)-.29*step(.78,r);
  }else if(mode==7){
    // The shock front entrains dust in a very low wedge. Its brighter lip tumbles forward while the dark wake breaks
    // into uneven gaps.
    let p=vec2f(uv.x*3.+seed,uv.y*2.+seed*.31); let n=noise(p)*.67+noise(p*2.34)*.33; let h=uv.y*.53+.52+(n-.5)*.84;
    if(h<0.||h>.96){discard;}
    let bright=select(select(.24,.56,h>.45),1.,h>.61);
    rgb=rgb*shade*(bright+.47+floor(n*4.)*.055)+k*vec3f(.91,.42,.14)*bright;
    a*=(.91-.39*step(.74,h))*(1.-.75*smoothstep(.72,1.,abs(uv.x)));
  }else if(mode==1){
    // A pool of light at the actual discharge.
    let r=dot(uv,uv); if(r>1.){discard;}
    let w=max(0.,1.-sqrt(r)); a*=w*w*(1.+w); body=.1;
  }else if(mode==2){
    // The jet narrows at the neck and shreds into a forked, tapered tip.
    let p=vec2f(x*6.,uv.y*2.8)+seed; let warp=noise(p)*.64+noise(p*2.63)*.36-.5;
    let q=vec2f(x*7.,uv.y*5.6)+vec2f(seed*2.,seed*3.); let ash=noise(q)*.5+noise(q*2.7)*.31+noise(q*5.2)*.19-.5;
    let width=mix(.26,.82,smoothstep(0.,.32,x))*(1.-smoothstep(.42,1.13,x));
    let edge=abs(uv.y+warp*.48*sqrt(x))/(width+.019)+warp*.97+ash*(1.04+2.1*x)+warp*.42+.48*x*x;
    if(edge>1.07){discard;}
    let power=clamp(1.25-.87*edge-.31*x*x+warp*.19,0.,1.)*k;
    rgb*=hot(power); a*=smoothstep(0.,.26,power)*(.61+.39*smoothstep(.12,.54,power)); body=.85;
  }else if(mode==9){
    // Short, blue-white tips of electrical arcs and weld beads.
    if(t>min(.9,.18+x)){discard;}
    rgb=mix(vec3f(.205,.57,1.),vec3f(.97,1.,1.),step(.61,x)); a*=.11+.89*x; body=.34;
  }else if(mode==3){
    // A fast trail with a brighter head and a broken amber edge.
    if(t>min(1.,.25+1.24*x)){discard;}
    rgb*=hot(clamp(.26+.72*x+.21*k-t*.31,0.,1.)); a*=.19+.81*x; body=.57;
  }else if(mode==5){
    // Flash-heated gas with an irregular rim and a short-lived white centre.
    let p=uv*2.6+vec2f(seed,seed*.37); let n=noise(p)*.54+noise(p*2.27)*.32+noise(p*5.8)*.14; let f=poly(uv)+(n-.5)*.94;
    if(f>.91){discard;}
    let heat=clamp((1.12-f*.99+n*.19)*k,0.,1.);
    rgb*=hot(heat); a*=.45+.54*smoothstep(.16,.8,heat); body=.87;
  }else if(mode==10||mode==11){
    // A ribbon of light, in seven steps, as wide at each end as seed and k say: a beacon's arc and its shaft, a
    // tracer; or (11) an engine's jet, burning out along its way.
    let core=1.-t/max(.0001,mix(seed,k,x)); if(core<=0.){discard;}
    let lit=select(core*core*smoothstep(0.,.18,x),core*(1.-x)*(1.15+.25*sin(strikes.misc.z*71.+x*19.)),mode==11);
    let step7=floor(lit*7.+.5)/7.; rgb=rgb*step7+vec3f(1.,.96,.86)*max(0.,step7-.62)*.9; body=0.;
  }else if(mode==12){
    // Soot where fire has clung to metal, stone and growth: black and ragged, its embers cooling. k is its age.
    let q=(floor(uv*11.)+.5)/11.; let turn=atan2(q.y,q.x); let r=length(q)*(1.+.2*sin(turn*3.+seed)+.14*sin(turn*7.+seed*2.3));
    let g=rand(floor(uv*11.)+seed); if(r>.98||(r>.55&&g<(r-.55)*1.9)){discard;}
    let heat=select(0.,1.3*exp(-k*.3)*(.4+g),r<.6&&g>.72);
    rgb=vec3f(.045,.038,.04)+mix(vec3f(.6,.07,.01),vec3f(1.,.6,.22),clamp(heat-.4,0.,1.))*floor(min(heat,1.4)*5.)/5.;
    a=select(.6,.86,r<.5);
  }else if(mode==13){
    // A chipped mouth, split enamel and cold metal. Use surface-space pixels
    // so a mark stays fixed as the eye passes it. tint.r is the support material.
    let skin=i32(at.tint.r); let glass=skin==2; let grain=skin==3;
    let px=floor(uv*15.+.5); let q=px/15.; let grit=rand(px+seed);
    let turn=atan2(q.y,q.x+.00001);
    let edge=1.+.16*sin(turn*5.+seed)+.11*sin(turn*3.+seed*2.3);
    let r=length(q)*edge;
    let nick=step(.62,grit)*.081;
    let lip=.32+nick+.062*sin(turn*7.+seed);
    // Splinters run along the grain. Glass cracks branch on a wider radius.
    let crack=abs(sin(turn*select(3.,5.,glass)+seed+floor(r*5.)*.14));
    let spoke=crack<.106 && r<.72+.23*sin(turn*9.+seed);
    let chip=grain && abs(q.x)<.18 && grit>.56 && abs(q.y)<.96;
    if(r>.98 || (r>lip+.19 && !spoke && !chip && grit<.855+r*.14)){discard;}
    let bite=clamp(.45+q.x*.54-q.y*.67+grit*.22,.16,1.);
    var rim=vec3f(.69,.71,.68);
    if(skin==1){rim=vec3f(.55,.49,.42);}
    if(glass){rim=vec3f(.69,.93,.98);}
    if(grain){rim=vec3f(.69,.48,.29);}
    rgb=select(vec3f(.132,.109,.099),rim*bite,r<lip+.071||chip||glass);
    if(r<lip*.64){rgb=vec3f(.033,.029,.033);}
    let heat=select(0.,1.42*exp(-k*4.1)*(.62+grit*.43),r<lip+.05 && !glass);
    rgb+=vec3f(1.,.34,.062)*floor(heat*5.)/5.;
    a=select(select(.43,.84,spoke||chip),1.,r<lip+.074);
    rgb=mix(rgb,frame.haze,mist);
  }else if(mode>13){
    // What tyres (14) and belts (15) press into the ground. Soil keeps their lugs; a locked wheel smears its rubber on
    // what is hard. seed is how far the wheel has run, and k half this length of it, below nothing where it is hard.
    let belt=mode==15; let coarse=rand(floor(at.world.xz*37.)); let lane=abs(uv.x); if(lane+.17*coarse>1.08){discard;}
    let run=seed+abs(k)*uv.y; let far=length(at.world-frame.eye);
    let lug=select(mix(.25,1.,step(.24,fract((run-lane*.083)*4.82))),mix(.34,1.,step(.36,fract(run*2.57))),belt);
    let channel=select(smoothstep(.024,.126,abs(lane-.49)),smoothstep(.05,.13,lane),belt);
    rgb=mix(rgb*shade,frame.haze,mist);
    a*=(step(.18,coarse)*.26+.61)*(.53+.47*channel)*(1.-smoothstep(26.,45.,far))
      *select(.93,mix(lug,.87,smoothstep(5.,15.,far)),k>0.);
  }else{
    if(poly(uv)>.94){discard;}
    rgb*=select(.67,1.,uv.x+.4*uv.y>0.);
  }
  if(mode==0){rgb=mix(rgb,frame.haze,mist);}
  if(mode<10){a*=1.-mist*.39;}
  if(a<.009){discard;}
  return vec4f(rgb*a,body*a);
}`;

/** A flamethrower's jet is one body, not a row of cards. Every length of it leaves only its heat, the hottest kept, in
 *  a small picture whose pixels are the flames' own size, and beside it how near it is. That picture is coloured once
 *  and laid in the world, behind whatever stands before it. */
export const JET_SHADER = /* wgsl */ `${COMMON}
struct Heat {
  @builtin(position) position: vec4f,
  @location(0) st: vec2f,
  @location(1) off: vec3f,
  @location(2) @interpolate(flat) look: vec4f,
  @location(3) @interpolate(flat) half: vec2f,
  @location(4) @interpolate(flat) along: vec3f,
}
@vertex fn heat_vertex(@builtin(vertex_index) id: u32, @location(0) at: vec3f, @location(1) shape: vec4f, @location(2) look: vec4f) -> Heat {
  let e=corner(id)*shape.xy*.5; let c=cos(shape.z); let s=sin(shape.z);
  let off=frame.R*(c*e.x-s*e.y)+frame.U*(s*e.x+c*e.y); let p=at+off;
  return Heat(clip(p+normalize(frame.eye-p)*min(.9,shape.y*.7)),e,off,look,shape.xy*.5,strikes.along[u32(shape.w)].xyz);
}
fn rand3(x: vec3f) -> f32 { var p=fract(x*vec3f(.1031,.1130,.0973)); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
fn field3(x: vec3f) -> f32 {
  let a=floor(x); var s=fract(x); s=s*s*(3.-2.*s); let o=vec2f(0.,1.);
  let near=mix(mix(rand3(a),rand3(a+o.yxx),s.x),mix(rand3(a+o.xyx),rand3(a+o.yyx),s.x),s.y);
  let far=mix(mix(rand3(a+o.xxy),rand3(a+o.yxy),s.x),mix(rand3(a+o.xyy),rand3(a+1.),s.x),s.y);
  return mix(near,far,s.z);
}
@fragment fn heat_fragment(at: Heat) -> @location(0) vec4f {
  // look: heat, age, how far side on, and how far back in the fuel it was fired.
  let L=at.look; let h=at.half;
  let e=length(vec2f(max(abs(at.st.x)-max(h.x-h.y,0.),0.),at.st.y))/h.y; if(e>1.){discard;}
  // Long streaks lie in the jet's own cone, so they too run to the sight. With age they roll up into billows.
  let old=smoothstep(.12,.62,L.y); let far=dot(at.off,at.along); let out=(at.off-at.along*far)/h.y;
  let p=vec3f(mix(out.xz+out.y*vec2f(.9,-.6),vec2f(at.st.y/h.y,0.),smoothstep(.12,.4,L.z)),L.w+far);
  let n=field3(vec3f(p.xy*2.3+40.,p.z*mix(.55,1.5,old)))*.62+field3(vec3f(p.xy*4.7+70.,p.z*mix(1.3,3.6,old)))*.38;
  return vec4f(max(0.,L.x*(1.24-e*e*mix(.7,.96,old))+(n-.5)*mix(1.35,1.5,old)),at.position.z,0.,1.);
}
@group(2) @binding(0) var jet: texture_2d<f32>;
struct Laid { @builtin(position) position: vec4f, @location(0) uv: vec2f }
struct Lit { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }
@vertex fn jet_vertex(@builtin(vertex_index) id: u32) -> Laid {
  let q=corner(id); return Laid(vec4f(q,0.,1.),vec2f(q.x,-q.y)*.5+.5);
}
fn flame(h: f32) -> vec3f {
  if(h>1.06){return vec3f(1.,.985,.86);} if(h>.86){return vec3f(1.,.885,.52);} if(h>.68){return vec3f(1.,.70,.24);}
  if(h>.5){return vec3f(.985,.48,.11);} if(h>.34){return vec3f(.83,.265,.065);} if(h>.22){return vec3f(.54,.125,.05);}
  return vec3f(.27,.07,.05);
}
@fragment fn jet_fragment(at: Laid) -> Lit {
  let size=vec2f(textureDimensions(jet)); let one=textureLoad(jet,vec2i(min(at.uv*size,size-1.)),0);
  if(one.r<.17){discard;}
  let a=select(select(.5,.78,one.r>.3),.94,one.r>.5);
  return Lit(vec4f(flame(one.r)*a,a),one.g);
}`;

/** Everything that burns: one batch of cards, each a grid of square pixels cut hard at the edge. */
export const FLAME_SHADER = /* wgsl */ `${COMMON}
struct Flame {
  @builtin(position) position: vec4f,
  @location(0) st: vec2f,
  @location(1) world: vec3f,
  @location(2) @interpolate(flat) look: vec4f,
  @location(3) @interpolate(flat) shape: vec3f,
}
@vertex fn flame_vertex(@builtin(vertex_index) id: u32, @location(0) foot: vec3f, @location(1) shape: vec4f, @location(2) look: vec4f) -> Flame {
  let q=corner(id); var p=foot;
  if(i32(shape.w+.5)==1){
    // A tongue stands on its foot and leans only a little with the eye.
    p+=frame.R*q.x*shape.x*.5+normalize(mix(frame.U,vec3f(0.,1.,0.),.8))*(q.y*.5+.5)*shape.y;
  }else{
    let c=cos(shape.z); let s=sin(shape.z); let e=q*shape.xy*.5;
    p+=frame.R*(c*e.x-s*e.y)+frame.U*(s*e.x+c*e.y);
  }
  // Leaning toward the eye keeps a flame from being sliced by the ground it stands on.
  return Flame(clip(p+normalize(frame.eye-p)*min(.22,shape.x*.3)),q,p,look,vec3f(shape.xy,shape.w));
}
fn cloud(x: vec2f) -> f32 { return field(x)*.55+field(x*2.1+7.)*.29+field(x*4.3+19.)*.16; }
// Seven flat steps from soot red to white. No blend between them.
fn fire(h: f32) -> vec3f {
  if(h>1.06){return vec3f(1.,.985,.86);} if(h>.86){return vec3f(1.,.885,.52);} if(h>.68){return vec3f(1.,.70,.24);}
  if(h>.5){return vec3f(.985,.48,.11);} if(h>.34){return vec3f(.83,.265,.065);} if(h>.22){return vec3f(.54,.125,.05);}
  return vec3f(.27,.07,.05);
}
@fragment fn flame_fragment(at: Flame) -> @location(0) vec4f {
  let k=i32(at.shape.z+.5); let L=at.look; let clock=strikes.misc.z; let day=strikes.misc.w;
  let far=length(at.world-frame.eye); let px=clamp(170./far,7.,95.);
  let half=at.shape.xy*.5; let q=(floor(at.st*half*px)+.5)/px; let s=q/half; let fog=mistAt(far);
  if(k==0){
    // A ball of burning fuel, boiling.
    let r=length(s); let n=cloud(s*1.55+vec2f(L.y*3.1,L.y*7.7-clock*2.3)); let h=L.x*(1.2-r*r*1.02)+(n-.5)*1.35;
    if(h<.17||r>1.){discard;}
    let a=select(select(.5,.7,h>.3),.86,h>.5);
    return vec4f(mix(fire(h),frame.haze,fog)*L.w,a*L.w);
  }
  if(k==1){
    // A tongue of flame, licking upward. Its foot is round and its body torn, in pieces the same size on a small flame
    // and a big one.
    let y=s.y*.5+.5; let x=s.x+(field(vec2f(y*2.1-clock*1.5,L.y*9.))-.5)*1.15*y; let m=vec2f(x*at.shape.x,y*at.shape.y);
    let n=cloud(vec2f(m.x*3.4+L.y*5.3,m.y*2.5-clock*3.3+L.y*11.)); let foot=max(0.,.2-y)*4.2;
    let h=(1.03-y*.95-abs(x)*(.7+y*.9)-foot*foot*(.3+abs(x))+(n-.5)*(1.5+.8*y))*L.x;
    if(h<.15){discard;}
    let a=select(select(.5,.74,h>.27),.9,h>.42);
    return vec4f(mix(fire(min(h*1.12,1.04-.25*y)),frame.haze,fog)*L.w,a*L.w);
  }
  if(k==2){
    // Soot: thick, brown-black, lit from under while there is fire under it.
    let r=length(s); let n=cloud(s*1.4+vec2f(L.y*4.3,L.y*2.7-clock*.55)); let d=L.w*(1.16-r*r*1.1)+(n-.5)*1.05;
    let check=floor(q.x*px)+floor(q.y*px); let grain=check-2.*floor(check*.5);
    if(d<.42||(d<.52&&grain<1.)){discard;}
    var c=select(select(vec3f(.125,.11,.115),vec3f(.205,.18,.175),n>.43),vec3f(.30,.265,.25),n>.56)*(.24+.76*day);
    c+=vec3f(.62,.17,.03)*L.x*step(.34,.62-s.y*.5-n*.35);
    let a=min(.78,.34+L.w*.5);
    return vec4f(mix(c,frame.haze,fog)*a,a);
  }
  if(k==3){return vec4f(fire(L.x)*L.w,0.);}
  // The bloom round a fire: a few flat rings of light.
  var g=max(0.,1.-length(s)); g=floor(g*g*7.+rand(floor(q*px))*.55)/7.;
  if(g<=0.){discard;}
  return vec4f(vec3f(1.,.41,.12)*g*L.x*(1.-fog),0.);
}`;

/** What comes from the sky, and what aims it: the beam and its foot, each shell's streak, the slug's torn air, a gun
 *  deck's flash and the stones the beam lifts. */
export const SKY_SHADER = /* wgsl */ `${COMMON}
struct Streak {
  @builtin(position) position: vec4f,
  @location(0) st: vec2f,
  @location(1) @interpolate(flat) a: vec3f,
  @location(2) @interpolate(flat) b: vec3f,
  @location(3) @interpolate(flat) wide: vec4f,
  @location(4) @interpolate(flat) k: vec4f,
}
fn half_px() -> f32 { return 1./(frame.height*frame.scale*frame.zoomY*.5); }
// k is what it is, its power, its seed and its own kind. A card gives its middle and two half sides, a sheet its ends.
@vertex fn sky_vertex(@builtin(vertex_index) id: u32, @location(0) a: vec3f, @location(1) b: vec3f, @location(2) c: vec3f,
  @location(3) wide: vec4f, @location(4) k: vec4f) -> Streak {
  let what=i32(k.x+.5);
  if(what==1||what==3||what==4){
    let q=corner(id); let p=a+b*q.x+c*q.y; var at=clip(p);
    if(what==3){at=deep(p);} if(what==1){at.z*=1.35;}
    return Streak(at,q,a,b,wide,k);
  }
  let t=f32(id>>1u); let s=f32(id&1u)*2.-1.; let q=mix(a,b,t); let side=normalize(cross(b-a,a-frame.eye)+vec3f(.000001));
  let w=max(mix(wide.x,wide.y,t),length(q-frame.eye)*wide.w*half_px())*wide.z;
  let p=q+side*s*w;
  return Streak(deep(p),vec2f(select(s,s*w,what==0),t),a,b,wide,k);
}
fn shaft(at: Streak) -> vec4f {
  let clock=strikes.misc.z; let steady=strikes.misc.x; let day=strikes.misc.w; let power=at.k.y; let off=at.st.x; let t=at.st.y;
  let y=t*length(at.b-at.a); let reach=length(mix(at.a,at.b,t)-frame.eye);
  let w=max(mix(at.wide.x,at.wide.y,t),reach*at.wide.w*half_px()); let near=1.-smoothstep(60.,170.,y);
  let beat=select(near,0.,steady>.5); let run=y*1.15+clock*58.;
  // The skin of it shivers, and knots of light run down it to the ground.
  var x=abs(off+w*beat*.16*(field(vec2f(run*.55,3.))-.5))/w; let knot=smoothstep(.66,.92,field(vec2f(y*.30+clock*17.,9.)))*beat;
  x/=1.+.24*knot+.10*(field(vec2f(clock*23.,1.))-.5)*(1.-steady);
  // Paler and darker streaks race down inside it, tight in the core and torn at the skin.
  var c=vec3f(0.); var veil=0.; let streak=select(mix(.5,field(vec2f(off/w*7.+3.,run*.16)),near),.5,steady>.5);
  if(x<.52){c=mix(vec3f(1.),vec3f(.80,.985,1.),step(.70,streak)*step(.14,x));veil=1.;}
  else if(x<.80){c=mix(vec3f(.74,.985,1.),vec3f(.50,.94,1.),step(.60,streak));veil=.95;}
  else if(x<1.08){c=vec3f(.36,.90,.99);veil=.72;}
  else if(x<1.42){c=vec3f(.13,.62,.74);veil=.34;}
  // Two bright threads wind round it.
  for(var i=0;i<2;i++){
    let s=sin(run*.42+f32(i)*3.1416+field(vec2f(run*.2,f32(i)*7.))*2.)*1.55; let thin=abs(off/w-s);
    if(near>0.&&thin<.10&&steady<.5&&rand(vec2f(floor(run*.8),f32(i)+floor(clock*18.)))>.36){c+=vec3f(.36,.86,.93)*near;}
  }
  var g=max(0.,1.-(x-1.)/(at.wide.z-1.)); g=floor(g*g*g*9.+.5+.35*(rand(at.position.xy)-.5))/9.;
  c+=vec3f(.10,.44,.52)*g*(.62-.22*day)*(1.+.5*knot);
  return vec4f(c*power,veil*power);
}
// Where the beam lands: a white core, flat rays thrown out and up, and light that falls away in steps.
fn footing(at: Streak) -> vec4f {
  let q=floor(at.st*46.+.5)/46.; let r=length(q); let an=atan2(q.y,q.x); let tick=select(floor(strikes.misc.z*24.),0.,strikes.misc.x>.5);
  if(r>1.){discard;}
  let ray=rand(vec2f(floor(an*7.),tick)); let spike=ray*ray*.78+.16; var c=vec3f(0.); var veil=0.;
  if(r<.13){c=vec3f(1.);veil=1.;}else if(r<.20){c=vec3f(.86,1.,1.);veil=.8;}
  if(r<spike&&fract(an*7.)>.30&&fract(an*7.)<.62){let k=1.-r/spike;c+=mix(vec3f(1.,.42,.10),vec3f(1.,.93,.70),k)*step(.12,k)*.85;}
  var g=1.-r; g=floor(g*g*8.+.4*rand(q*61.))/8.; c+=mix(vec3f(1.,.42,.12),vec3f(.45,.92,1.),smoothstep(.1,.5,g))*g*.75;
  return vec4f(c,veil)*at.k.y;
}
// A shell coming down is a white-hot nose, then orange, then a red thread, in hard steps. A slug tears the air: a hot
// white line that swells, breaks up and drifts. The last kind is the red line the railcannon aims along.
fn tracer(at: Streak) -> vec4f {
  let clock=strikes.misc.z; let power=at.k.y; let seed=at.k.z; let kind=at.k.w; let off=at.st.x; let t=at.st.y; let x=abs(off);
  if(kind<.5){
    let heat=(1.-t)*(1.15-x*.75)+.12*(field(vec2f(t*26.-clock*34.,seed))-.5);
    if(x>1.02-.75*t){discard;}
    var c=vec3f(.55,.12,.05); if(heat>.86){c=vec3f(1.,1.,.94);}else if(heat>.66){c=vec3f(1.,.90,.55);}else if(heat>.44){c=vec3f(1.,.62,.20);}else if(heat>.24){c=vec3f(.95,.33,.09);}
    let a=select(.55,1.,heat>.24)*(1.-smoothstep(.72,1.,t));
    return vec4f(c*a*power,a*.5*power);
  }
  if(kind<1.5){
    let n=field(vec2f(t*220.+seed,clock*1.3+seed))*.62+field(vec2f(t*640.,off*2.+clock*2.))*.38; let cut=mix(-.2,1.05,1.-power);
    if(n<cut*.86||x>.35+.65*n){discard;}
    let a=(.20+.75*power)*(1.-.5*x);
    return vec4f(mix(vec3f(.24,.74,.92),vec3f(.92,1.,1.),step(x,.34)*power)*a,a*.35*power);
  }
  let c=select(vec3f(1.,.22,.12),vec3f(1.,.72,.55),x<.4);
  return vec4f(c*select(.32,.95,x<.4)*(.8+.2*sin(clock*60.))*power,0.);
}
// A gun deck going off, up there: a star of flame with a white heart, seen for a tenth of a second.
fn muzzle(at: Streak) -> vec4f {
  let seed=at.k.z; let q=floor(at.st*20.+.5)/20.; let r=length(q); let an=atan2(q.y,q.x); let ray=rand(vec2f(floor(an*2.2+seed),seed));
  let g=max(0.,1.-r/(.30+.62*ray))*at.k.y; if(g<=.02){discard;}
  var c=vec3f(.80,.23,.06); if(g>.62){c=vec3f(1.,1.,.92);}else if(g>.38){c=vec3f(1.,.86,.46);}else if(g>.18){c=vec3f(1.,.55,.16);}
  return vec4f(c,.8);
}
@fragment fn sky_fragment(at: Streak) -> @location(0) vec4f {
  let what=i32(at.k.x+.5);
  if(what==0){return shaft(at);} if(what==1){return footing(at);} if(what==2){return tracer(at);} if(what==3){return muzzle(at);}
  if(abs(at.st.x)+abs(at.st.y)>1.35){discard;}
  let heat=at.k.y; let c=vec3f(.33,.235,.18)*(.35+.65*strikes.misc.w)*select(.8,1.25,at.st.y>.1);
  return vec4f(mix(c,select(vec3f(1.,.45,.12),vec3f(1.,.86,.5),heat>.75),smoothstep(.25,.6,heat)),1.);
}`;

/** The player's own vessel in the sky: its hull and its lit ports, as the vessel page draws it. */
export const HULL_SHADER = /* wgsl */ `${COMMON}
@group(2) @binding(0) var ink: texture_2d<f32>;
@group(2) @binding(1) var lamps: texture_2d<f32>;
@group(2) @binding(2) var smoothed: sampler;
struct Hull { @builtin(position) position: vec4f, @location(0) st: vec2f }
@vertex fn hull_vertex(@builtin(vertex_index) id: u32) -> Hull {
  let q=corner(id); return Hull(deep(strikes.hullAt.xyz+strikes.hullX.xyz*q.x+strikes.hullY.xyz*q.y),q);
}
@fragment fn hull_fragment(at: Hull) -> @location(0) vec4f {
  let uv=at.st*vec2f(.5,-.5)+.5; let c=textureSample(ink,smoothed,uv); let l=textureSample(lamps,smoothed,uv);
  let day=strikes.misc.w; let clock=strikes.misc.z*(1.-strikes.misc.x); let charge=strikes.misc.y; let live=strikes.scars.w;
  // Day air lies over it. At night it is lit by the sun you cannot see.
  var body=mix(c.rgb*(1.42+.55*day),frame.haze*c.a,.10+.24*day);
  let far=length((at.st-vec2f(strikes.hullX.w,strikes.hullY.w))*vec2f(2.,1.)); let on=max(charge*.7,live);
  // Its own fire on its belly, brightest round the port.
  body+=c.rgb*vec3f(.5,1.25,1.4)*on*4.2/(1.+far*far*30.)+vec3f(.05,.2,.24)*c.a*on/(1.+far*far*14.);
  // Its guns light the hull beside them.
  for(var i=0;i<3;i++){
    let deck=strikes.decks[i]; let q=(at.st-deck.xy)*vec2f(2.,1.); let f=dot(q,q);
    body+=c.rgb*vec3f(1.6,.95,.45)*deck.z*5./(1.+f*42.)+vec3f(.28,.13,.04)*c.a*deck.z/(1.+f*20.);
  }
  var glow=l.rgb*2.3*(.8+.2*step(.12,fract(clock*.7+floor(uv.x*24.)*.37)));
  // A ring of light closes on the port while it charges.
  let ring=select(0.,(1.-smoothstep(.012,.03,abs(far-(1.-fract(charge*3.2))*.42)))*charge,charge>0.&&live<=0.);
  let r=max(0.,1.-far*mix(9.,3.6,on));
  glow+=vec3f(.3,.9,1.)*floor(r*r*6.+.4)/6.*on+vec3f(.9,1.,1.)*step(far,.055*on)+vec3f(.24,.83,.91)*ring*.8;
  return vec4f(body+glow,c.a);
}`;
