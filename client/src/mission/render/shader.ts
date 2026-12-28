// The world's shader, based on the GLSL of ChatGPT's `src/render.js`, with the wreck's and Raum's
// light spliced in where it splices theirs. `mode` is a pipeline's constant, one pipeline a mode. Two conversions keep
// each pixel as the reference draws it: depth goes to WebGPU's [0, 1] by `(z_gl + w) / 2`, the same w and so the same
// near (.045 m) and far (750 m) planes; and the sky's dither reads the pixel's row counted from the bottom, as
// `gl_FragCoord` counts it, where WebGPU counts from the top. On a screen of another shape than 16∶9 the projection
// is narrowed by `zoomX` and `zoomY` (`zoom` in `geometry.ts`), and the sky's rays widened to match; both are 1 at
// 16∶9.
import { ACTOR_SHADOW } from '../../gpu/actorShadow.ts';
import { MISSION_CONTACT, MISSION_SHADOW } from '../../gpu/missionShadow.ts';
import { FADE, LEAF, pitch } from './foliage.ts';
import { receiveLight } from './fieldShadows.ts';
import { FRAME } from './frameUniform.ts';
import { TURNED, WORKED } from './geometry.ts';
import { LUNAR_SKY } from '../../gpu/celestial.ts';
import { SURFACE } from '../../gpu/surface.ts';
import { STRIKE_GROUND } from './strikeGround.ts';
import { WINDOW } from './window.ts';
import { WORN_PIXEL, WORN_STEP, WORN_WGSL } from './wornShader.ts';
import { RAUM_LIGHTING, RAUM_SKY, WRECK_LIGHTING } from './lighting.ts';

/** What a vertex that is no worn model's leaves for the rest. */
const UNWORN = ',vec3f(0.),vec4f(0.),vec3f(0.)';

/** The world's shader: the sky's full-screen triangle (`sky_corner`), every other vertex (`world_vertex`), and every
 *  pixel, of a picture with cut-out edges (`world_fragment`) or of what fills all it covers (`whole_fragment`). `worn`
 *  adds the wear of a driven vehicle (`worn_vertex`). */
export const worldShader = (shadows = false, worn = false) => /* wgsl */ `
${LUNAR_SKY}${SURFACE}${LEAF}${FADE}
${FRAME}
@group(1) @binding(0) var tex: texture_2d<f32>;
@group(1) @binding(1) var blended: sampler;
override mode: i32;
${WINDOW}
${ACTOR_SHADOW}${MISSION_CONTACT}
${shadows ? receiveLight : MISSION_SHADOW}

struct Varyings {
  @builtin(position) position: vec4f,
  @location(0) pigment: vec3f,
  @location(1) uv: vec2f,
  @location(6) @interpolate(flat) cell: f32,
  @location(2) world: vec3f,${
    worn
      ? `
  @location(3) rest: vec3f, @location(4) @interpolate(flat) hits: vec4f, @location(5) @interpolate(flat) wear: vec3f,`
      : ''
  }
}

@vertex fn sky_corner(@builtin(vertex_index) id: u32) -> Varyings {
  let uv=vec2f(f32((id<<1u)&2u),f32(id&2u));
  return Varyings(vec4f(uv*2.-1.,0.,1.),vec3f(0.),uv,0.,vec3f(0.)${worn ? UNWORN : ''});
}

fn project_world(world: vec3f, color: vec3f, st: vec2f) -> Varyings {
  let v=world-frame.eye;
  let ahead=dot(v,frame.F);
  // A corner exactly level with the eye has no depth to divide by, and a software renderer blackens its whole face.
  let z=select(ahead,.00001,ahead==0.);
  // A grounded sprite may carry an eye-ray depth adjustment for its
  // lowest row. Keep clip W intact for exact screen coordinates and UVs. Depth is reversed, .045/z less a little,
  // so the far plane stays at 750 m.
  let nearTerm=.09*select(1.,color.z,mode==2);
  return Varyings(vec4f(dot(v,frame.R)*frame.scale*.5625*frame.zoomX,dot(v,frame.U)*frame.scale*frame.zoomY,nearTerm*.5-z*select(.00006,.000012,frame.front>=0.),z),color,st,0.,world${worn ? UNWORN : ''});
}

// Analytic weather band shared with the CPU's weatherAt. Use world coordinates:
// distant terrain, sky and wind in the tree canopy all see the same advancing front.
fn stormAt(locationXZ: vec2f) -> f32 {
  if(frame.holdWeather>.5){return frame.front;}
  let crosswind=dot(locationXZ,vec2f(-frame.wave.y,frame.wave.x))*.0083;
  let angle=frame.wave.z-dot(locationXZ,frame.wave.xy)*.0035+.19*sin(crosswind+frame.wave.z*.5);
  let q=.5+.5*sin(angle);
  return .16*q+.84*smoothstep(.29,.76,q);
}

@vertex fn world_vertex(@location(0) pos: vec3f, @location(1) color: vec3f, @location(2) st: vec2f) -> Varyings {
  var world=pos; var uv=st; var slot=0.;
  // Settle loose peaks before their tile leaves the window. In both views the four faces stay joined.
  if(mode==0 && st.x==5. && st.y>0.){
    world.y-=st.y*(1.-chip(distance(pos.xz,frame.eye.xz)));
  }
  if(mode==3 && color.z<0. && color.y>0.){
    let range=distance(pos.xz,frame.eye.xz);
    let coverage=select(blade(range),chip(range),color.y>1.5);
    return project_world(world,vec3f(color.x*coverage*coverage,0.,-1.),st);
  }
  if(mode==2){
    // For actors the high part of U is an optional strike index. For a plant it identifies the small
    // atlas cell. Decode this before computing reach so both passes keep their feet on the same spot.
    slot=floor(st.x*.5);
    uv.x-=2.*slot;
    let plant=color.y<0.;
    let slope=select(0.,floor(st.y*.5),plant);
    uv.y-=2.*slope;
    let size=abs(color.y);
    let range=distance(pos.xz,frame.eye.xz);
    var coverage=1.;
    if(plant && size<3.401){
      coverage=select(1.-smoothstep(265.,365.,range),blade(range),slot>0.);
    }
    let h=size*coverage;
    var reach=vec2f((uv.x-.5)*color.x*coverage,(1.-uv.y)*h);
    if(plant){
      // World vertical even when the view rolls. A whole patch follows the front but individual fine
      // blades flicker independently. Wood bends less, and the bottom pair of corners never move.
      let right=vec3f(-frame.F.z,0.,frame.F.x);
      let side=select(frame.R,right/max(.00001,length(right)),length(right)>.00001);
      world.y+=seat(slope,side.xz*reach.x,h,uv.y);
      world+=side*reach.x+vec3f(0.,reach.y,0.);
      let variation=fract(dot(pos.xz,vec2f(.75487767,.56984029)));
      if(uv.y<1. && range<260. && h>0. && frame.steadyLeaves<.5){
        let direction=select(vec2f(.92,-.392),frame.wave.xy,frame.front>=0.);
        var strength=.32;
        if(frame.front>=0.){strength=stormAt(pos.xz);}
        let phase=dot(direction,pos.xz)*.091-frame.skyTime*1.58;
        let gust=.59+.24*sin(phase)+.17*sin(phase*2.4+pos.x*.38);
        let flexible=1.-smoothstep(.34,3.2,size);
        let tip=sin(phase*3.7+variation*6.28)*.15*flexible;
        let bend=(.019+.094*strength)*(gust+tip)*min(h,4.8)*(.49+.86*flexible)*(1.-smoothstep(70.,260.,range));
        world+=vec3f(direction.x,-.035,direction.y)*bend;
      }
      // RGB fits exactly in the spare depth field of a leaf vertex. A negative pigment keeps it distinct
      // from a hit body. Encode before interpolation, and always submit the unmodified depth.
      let tint=unpack4x8unorm(u32(color.z)).bgr;
      let light=mix(select(1.2,1.42,slot>0.),.78,uv.y)*(.95+.11*variation);
      var leaf=project_world(world,vec3f(1.),uv);
      // No interpolated cell index. A sliver at the clipped edge cannot sample its neighbour.
      leaf.cell=slot;
      leaf.pigment=-tint*light-vec3f(.01);
      return leaf;
    }
    ${shadows ? 'if(slot>0.){reach=turned(reach,h,strikes.bodies[i32(slot)-1].w);}' : ''}
    world+=frame.R*reach.x+vec3f(0.,reach.y,0.);
  }
  var placed=project_world(world,color,uv);
  ${shadows ? 'if(mode==2){placed.pigment=vec3f(slot);}' : ''}
  return placed;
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
// Bare rock breaks into beds, and each bed into blocks along joints of its own bearing, so no seam runs from one
// face to the next. Level soil lies in crisp patches. Each pattern fades to its mean before a pixel outgrows it.
fn landAt(world: vec3f, normal: vec3f, lit: vec3f, slope: f32, span: f32) -> vec3f {
  var col=lit;
  let rock=smoothstep(.16,.62,slope);
  if(rock>0.){
    let lie=(world.y+9.*cloud(world.xz*.017)+1.6*cloud(world.xz*.12))*.21;
    let fold=lie+.45*sin(lie*1.9)+.3*sin(lie*.73);
    let bed=floor(fold); let rise=fold-bed;
    let turn=hash(vec2f(bed,5.3))*6.283;
    let axis=vec2f(cos(turn),sin(turn));
    let wide=.055+.05*hash(vec2f(bed,9.1));
    let bent=world.xz+1.3*cloud(vec2f(world.y*.5,bed))+.9*cloud(world.xz*.31);
    let at=vec2f(dot(bent,axis),dot(bent,vec2f(-axis.y,axis.x)))*vec2f(wide,wide*.7)+bed*3.7;
    let cell=floor(at); let gap=min(at-cell,1.-at+cell);
    let block=hash(cell+bed*vec2f(7.1,3.3))-.5;
    // A joint shows where the face cuts across it, not where the face runs along it.
    let cross=sqrt(max(vec2f(0.),1.-vec2f(dot(normal.xz,axis),dot(normal.xz,vec2f(-axis.y,axis.x)))*
      vec2f(dot(normal.xz,axis),dot(normal.xz,vec2f(-axis.y,axis.x)))));
    let line=(1.-smoothstep(vec2f(0.),vec2f(.018+span*wide),gap))*smoothstep(vec2f(.35),vec2f(.8),cross);
    let near=1.-smoothstep(.22,.8,span); let mid=1.-smoothstep(.7,2.2,span);
    // Two beds in five stand out over the one below. The rest only change their shade.
    let heavy=.2+.8*step(.6,hash(vec2f(bed,7.7)));
    let under=1.-smoothstep(.0,.05+span*.21,rise);
    let brow=smoothstep(.84-span*.2,.93,rise);
    let grit=cloud(vec2f(world.x+world.z,world.y*1.6)*1.9)-.5;
    col*=1.+rock*(mid*(.2*(hash(vec2f(bed,2.7))-.5)+.24*block-.3*under*heavy+.1*brow*heavy)+near*(.17*grit-.26*max(line.x,line.y)));
  }
  let soil=1.-rock;
  if(soil>0.){
    let soft=.018+span*.21;
    let broad=cloud(world.xz*.17)*.6+cloud(world.xz*.79+vec2f(17.,5.))*.4;
    let plot=smoothstep(.5-soft,.5+soft,broad)-.5;
    let dabs=smoothstep(.6-soft*2.4,.6+soft*2.4,cloud(world.xz*2.3)*.6+cloud(world.xz*6.1+vec2f(3.,41.))*.4);
    let stones=smoothstep(.86,.9,cloud(world.xz*7.9+vec2f(31.,7.)))*(1.-smoothstep(.03,.09,span));
    col*=1.+soil*(.1*plot*(1.-smoothstep(1.2,3.6,span))+.13*(dabs-.3)*(1.-smoothstep(.16,.46,span)));
    col=mix(col,col*1.22+.02,stones*soil*.5);
  }
  return col;
}
// A box as it was made: its edges are eased, and take the light as they turn to it or away, its larger faces are of
// plates with a bolt at each corner, paint is chipped along the edges, and dirt lies along its foot. The coordinates
// tell where on the face this is and how long each side is (box in geometry.ts). Each part fades before a pixel
// outgrows it.
fn workedAt(lit: vec3f, st: vec2f, upright: bool, up: f32, span: f32) -> vec3f {
  let coded=(st-${WORKED.from}.)*.5; let sides=floor(coded);
  // Round a drum there is no edge, only plate after plate.
  let turned=st.x>${TURNED.upright - 1}.; let lying=st.x>${TURNED.lying - 1}.;
  var size=exp2(sides/${WORKED.steps}.)*.01;
  let part=saturate((coded-sides)*2.-.5);
  var at=part*size;
  if(turned){size.x=99.; at.x=(st.x-select(${TURNED.upright}.,${TURNED.lying}.,lying))*${TURNED.plate}; }
  var gap=min(at,size-at); if(turned){gap.x=9.;}
  let least=min(size.x,size.y); let soft=.5*span;
  var col=lit;
  let wide=clamp(least*.1,.006,.045);
  let edge=(1.-smoothstep(vec2f(wide-soft),vec2f(wide+soft),gap))*(1.-smoothstep(wide*1.2,wide*3.,span));
  // The upper edge of a side faces the sky, and the lower one the ground. A top's edges all fall away from it.
  let turn=select(vec2f(-.02),vec2f(.07,select(-.2,.3,part.y>.5)),upright);
  col*=1.+max(edge.x,edge.y)*select(turn.x,turn.y,edge.y>edge.x);
  if(least>.62 && max(size.x,size.y)>1.7){
    var count=max(vec2f(1.),floor(size/1.7+.5)); var plate=size/count;
    if(turned){count.x=99.; plate.x=${TURNED.plate};}
    let cell=min(floor(at/plate),count-1.); let on=at-cell*plate; let rim=min(on,plate-on);
    let inner=select(vec2f(0.),vec2f(1.),count>vec2f(1.))*step(plate*.5,gap);
    let seam=(1.-smoothstep(vec2f(.008),vec2f(.016+soft),rim))*inner*(1.-smoothstep(.02,.07,span));
    let bolt=(1.-smoothstep(.013,.019+soft,length(rim-.075)))*(1.-smoothstep(.007,.02,span));
    col*=1.+.09*(hash(cell+sides*.37)-.5)*(1.-smoothstep(.3,1.2,span));
    col*=(1.-.3*max(seam.x,seam.y))*(1.+.2*bolt);
  }
  let close=1.-smoothstep(.012,.05,span);
  if(close>0.){
    let grain=cloud(at*8.+sides*1.7)*.62+cloud(at*21.+sides)*.38;
    let worn=smoothstep(.66,.74,grain+.3*exp(-min(gap.x,gap.y)/(wide*1.4))-.07)*close;
    col=mix(col,vec3f(dot(col,vec3f(.34)))*1.2+.03,.42*worn);
  }
  if(upright && !lying && size.y>.35){col*=1.-.2*exp(-at.y*2.6)*(1.-smoothstep(.4,1.5,span));}
  else if(!upright && up<0.){col*=.9;}
  return col;
}
${shadows ? STRIKE_GROUND : ''}${worn ? WORN_WGSL : ''}
fn floor_mod(x: f32, y: f32) -> f32 { return x-y*floor(x/y); }

/** The grain of the upper sky, and the clouds under it: how far the storm has come there, how thick they are and how
 *  much of the sky they hide. */
fn grainAt(ray: vec3f) -> f32 {
  let u=ray.xz/max(.065,ray.y+.08)*vec2f(1.75,3.);
  return cloud(u)*.53+cloud(u*2.6)*.28+cloud(u*7.)*.12+cloud(u*18.)*.07;
}
struct Clouds { front: f32, thick: f32, cover: f32 }
fn cloudsAt(ray: vec3f, grain: f32) -> Clouds {
  let front=stormAt(frame.eye.xz+ray.xz*min(910.,226./max(.17,ray.y)));
  let skyUV=ray.xz/max(.075,ray.y+.09);
  let drift=skyUV*vec2f(1.35,2.7)-frame.skyTime*frame.wave.xy*.009;
  let thick=cloud(drift+grain)*.53+cloud(drift*2.45)*.26+cloud(drift*5.)*.13+cloud(drift*11.)*.08;
  return Clouds(front,thick,smoothstep(.46-.2*front,.77-.2*front,thick)*smoothstep(-.03,.24,ray.y));
}

// A vessel in orbit: a picture square to the eye, behind everything.
struct Hung { @builtin(position) position: vec4f, @location(0) uv: vec2f, @location(1) way: vec3f }
@vertex fn overhead_vertex(@builtin(vertex_index) id: u32, @location(0) at: vec3f, @location(1) half: f32) -> Hung {
  let corner=array(vec2f(-1.),vec2f(1.,-1.),vec2f(1.),vec2f(-1.),vec2f(1.),vec2f(-1.,1.))[id];
  let ahead=normalize(at); let across=normalize(cross(ahead,vec3f(0.,1.,0.)));
  let way=at+half*(across*corner.x+cross(across,ahead)*corner.y*.5);
  let far=dot(way,frame.F);
  return Hung(vec4f(dot(way,frame.R)*frame.scale*.5625*frame.zoomX,dot(way,frame.U)*frame.scale*frame.zoomY,0.,far),
    vec2f(corner.x,-corner.y)*.5+.5,way);
}
// The sky behind shows through it as the air between has its color, and it is never lost in a cloud or a storm.
@fragment fn overhead_fragment(hung: Hung) -> @location(0) vec4f {
  let ink=textureSample(tex,blended,hung.uv);
  let ray=normalize(hung.way);
  let clouds=cloudsAt(ray,grainAt(ray));
  // The ground below lights the side it shows.
  let lit=ink.rgb*1.35+frame.haze*ink.a*.12;
  return vec4f(lit,ink.a)*max(.62,(1.-.4*clouds.cover)*(1.-.3*clouds.front));
}

struct Lit { @location(0) color: vec4f, @builtin(sample_mask) covered: u32 }
const WHOLE: u32 = 15u;

fn pixelAt(at: Varyings) -> Lit {
 let eye=frame.eye; let R=frame.R; let U=frame.U; let F=frame.F; let haze=frame.haze; let zenith=frame.zenith;
 let flashPoint=frame.flashPoint; let flashTint=frame.flashTint; let flashRange=frame.flashRange;
 let skyTime=frame.skyTime; let farZ=frame.farZ; let scale=frame.scale; let day=frame.day; let vault=frame.vault;
 let pigment=at.pigment; let uv=at.uv; let world=at.world;
 // The metres one screen pixel spans here: a pattern finer than that fades to its mean, or it crawls as the eye moves.
 let face=cross(dpdx(world),dpdy(world)); let onGround=abs(face.y)>.15*length(face);
 // The way the surface faces, on the eye's side of it. A pattern that changes at a plane a wall stands on is read a
 // little out from the wall, along this: read on the plane itself, rounding sends each pixel to either side of it.
 let toEye=face*sign(dot(face,eye-world))/max(.0000000001,length(face));
 let fw=fwidth(world); let span=max(fw.x,max(fw.y,fw.z));
 var faceUp=0.; var normal=vec3f(0.,1.,0.);
 // What a plain field face is made of. FINISH in geometry.ts names these.
 let field=mode==0 && frame.front>=0.;
 let glass=field && uv.x>.5 && uv.x<1.5; let shining=field && uv.x>1.5 && uv.x<2.5;
 // Still water and lava lie at no height. Red tells how near the shore is: 1 at its edge, 0 where no ground shows.
 let still=field && abs(world.y)<.0001;
 let ground=field && uv.x>2.5 && uv.x<3.5 && !still; let crystal=field && uv.x>3.5 && uv.x<4.5;
 let stony=field && uv.x>4.5 && uv.x<5.5; let worked=field && uv.x>${WORKED.from}.;
 if(field){
   let across=cross(dpdx(world),dpdy(world));
   normal=across/max(.0000000001,length(across));
   faceUp=abs(normal.y);
 }
 if(mode==4){
  // Beyond the last open portal, meet the exact colour of a fully fogged interior wall.
  if(frame.gallery>.5 && frame.front<0.){return Lit(vec4f(haze,1.),WHOLE);}
  let f=(uv*2.-1.)*vec2f(1.77778,1.)/scale/vec2f(frame.zoomX,frame.zoomY);
  let ray=normalize(F+R*f.x+U*f.y);
  let rayStep=fwidth(ray);raySpan=max(rayStep.x,max(rayStep.y,rayStep.z));
  var c=mix(haze,zenith,smoothstep(-.055,.78,ray.y));
  if(day>.5){
   let noise=grainAt(ray);
   c+=smoothstep(.1,.35,ray.y)*(.18*vec3f(.95,.77,.62)*smoothstep(.4,.63,noise)-.06*smoothstep(.62,.7,noise));
   let sun=length(ray-moonSun);
   c+=vec3f(.59,.4,.21)*(.62*exp(-sun*3.2)+.85*exp(-sun*13.)+1.-smoothstep(.046,.05,sun));
   if(frame.front<0.){
     ${RAUM_SKY}
   }else{
     let cloudPoint=eye.xz+ray.xz*min(910.,226./max(.17,ray.y));
     let clouds=cloudsAt(ray,noise);
     let front=clouds.front; let cover=clouds.cover;
     let light=clamp(.18+noise*.9+(1.-clouds.thick)*.2-.38*front,.08,1.);
     let cld=mix(zenith*.64,haze*1.11,light);
     c=mix(c,cld,cover*.94);
     let clarity=(1.-cover)*(.8-.52*front);
     if(frame.sizeA>0.){ c=satellite(ray,c,haze,clarity,frame.first,frame.sizeA,frame.seedA.xy*.001); }
     if(frame.sizeB>0.){ c=satellite(ray,c,haze,clarity,frame.second,frame.sizeB,frame.seedB.xy*.001); }
     // Anvil and vertical streaks below it. Only the rain-bearing part of
     // the cloud reflects the brief sheet of light through its folds.
     let curtain=front*(1.-smoothstep(.13,.52,ray.y))*(.61+noise*.39);
     let rainColumn=cloud(cloudPoint*.019-frame.wave.xy*skyTime*.093);
     let bank=mix(haze*.64,zenith*.84,.43)+vec3f(.055)*rainColumn;
     c=mix(c,bank,curtain*.74);
     c+=vec3f(.164,.185,.204)*frame.lightning*front*cover*smoothstep(.33,.76,noise);
     c=mix(haze,c,smoothstep(-.01,.32,ray.y));
   }
  }
  let fragCoord=vec2f(at.position.x,frame.height-at.position.y);
  return Lit(vec4f(c+(hash(fragCoord)-.5)*.022,1.),WHOLE);
 }
 let dist=length(world-eye);
 let a=min(1.,dist/farZ); var fog=smoothstep(.015,1.,a)*.9+.1*a;
 if(mode==3){return Lit(vec4f(0.,0.,0.,footShade((uv-.5)*2.,pigment)*(1.-fog)),WHOLE);}
 if(mode==5){let l=length(uv-.5)*2.;let e=pow(max(0.,1.-l),3.);return Lit(vec4f(pigment*e*(1.-fog),1.),WHOLE);}
 let vista=mode==1 && pigment.x<0.;
 var col=pigment;var covered=WHOLE;var opacity=1.; var embers=vec3f(0.);
 if(mode>0){
  var coords=uv;
  let bounds=vec2f(textureDimensions(tex));
  var box=vec4f(0.,0.,bounds);
  let foliage=mode==2 && pigment.x<0.;
  if(foliage && at.cell>0.){
    let base=plot(at.cell);
    coords=leafAt(at.cell,uv);
    box=vec4f(base,base+${pitch}.);
  }
  if(vista){coords=outsideAt(uv,world-eye,pigment);}
  var dx=dpdx(coords);var dy=dpdy(coords);${worn ? WORN_STEP : ''}
  let orbit=vista && pigment.x < -90.;
  if(orbit){dx.x-=round(dx.x);dy.x-=round(dy.x);}
  let ink=surfaceAt(tex,blended,coords,dx,dy,box);
  covered=cutout(ink.a);
  ${
    shadows
      ? `if(mode==2 && frame.front>=0.){
    // A change of one mask bit against bright sky used to jump by 25%.
    // Keep sample depth, then weight the colour so the resolved fraction
    // is exactly ink.a even between the four coverage levels.
    if(ink.a<.00392){discard;}
    let amount=4.*saturate(ink.a);
    let count=ceil(amount);
    covered=(1u<<u32(count))-1u;
    opacity=amount/count;
  }`
      : ''
  }
  if(covered==0u){discard;}col=ink.rgb/ink.a;
  if(foliage){col*=-pigment-vec3f(.01);}
  if(vista){
    // No interior rock grain, torch or ceiling tint on the exterior landscape.
    let lit=windowLight(col,coords,abs(dot(toEye,normalize(eye-world))),orbit);
    return Lit(vec4f(mix(lit,haze,fog),1.),covered);
  }
  if(mode==6){col*=pigment;${worn ? WORN_PIXEL : ''}}
  ${shadows ? 'if(mode==2&&pigment.x>.5){let went=wentThrough(col,uv,strikes.bodies[i32(pigment.x+.5)-1]);if(went.w<.5){discard;}col=went.xyz;embers=emberOf(ink.rgb/ink.a,uv,strikes.bodies[i32(pigment.x+.5)-1]);}' : ''}
 }else{
  if(frame.front>=0. || frame.gallery>.5){
    // A cavern's rock turns every way. A field wall is flat, so its grain lies along it instead of shearing across.
    let along=select(world.z,world.x,abs(normal.z)>abs(normal.x));
    let stone=select(world.xz+world.y*vec2f(.59,.84),vec2f(along,world.y),field && faceUp<.5);
    let grain=cloud(stone*10.4);
    if(!shining){col*=1.+.115*(grain-.5)*(1.-smoothstep(.021,.076,span));}
  }else{
    let cells=select(35.,20.,day>.5);let q=floor((world+toEye*.004)*cells);let grain=hash(q.xy+q.z*vec2f(3.47,7.1));
    col*=.95+.1*mix(grain,.5,smoothstep(.5,1.,span*cells));
  }
 }
 if(frame.gallery>.5){
   // Ore and damp rock remain anchored as the lamp crosses a bay.
   let natural=cloud(world.xz*.56+world.y*vec2f(.19,.72));
   col*=vec3f(.91,.96,1.02)*(.81+.32*natural);
   col+=vec3f(.006,.012,.021);
   if(mode==0 || mode==1){
     col+=admitted(world,eye,toEye,natural,span,frame.bayA,frame.wayA,frame.tintA);
     col+=admitted(world,eye,toEye,natural,span,frame.bayB,frame.wayB,frame.tintB);
   }
 }else if(day<.5){let bounce=clamp((world.y+.25)*.9,0.,1.);col*=mix(.84,1.08,bounce);col+=vec3f(.006,.011,.019);${WRECK_LIGHTING}}
 else if(frame.front<0.){col*=vec3f(1.06,1.,.96);${RAUM_LIGHTING}}
 else {
   let front=stormAt(world.xz);
   let shift=world.xz*.0034-frame.wave.xy*.02*skyTime;
   let shade=smoothstep(.32,.72,cloud(shift)+.08*cloud(shift*4.));
   let sunlit=vec3f(1.08,1.02,.93);
   let open=mix(sunlit,vec3f(.66,.74,.84),shade*.68+front*.3);
   col*=open;
   col+=vec3f(.054,.069,.085)*frame.lightning*front;
   if(mode==2 && pigment.x<0.){
     // Exposed tips catch moisture, frost and the fine dust in the air. Keep the buried roots dark.
     let tips=(1.-smoothstep(.06,.81,uv.y))*front;
     let strand=smoothstep(.04,.42,max(col.g,max(col.r,col.b)));
     let frost=frame.climate==2.;
     let dust=frame.climate==3. || frame.climate==4.;
     let deposit=select(select(vec3f(.61,.77,.8),haze,dust),vec3f(.78,.89,.99),frost);
     col=mix(col,deposit,tips*(.23+.77*strand)*select(.14,.46,frost));
   }
   if(shining){
     // A light is as bright in shade as in the open.
     col=pigment*(1.04+.16*front);
   }else if(mode==0){
     // Level ground weathers in patches. A wall weathers in the runs that rain drew down it, so an upright face
     // reads the pattern along itself and down, from whichever world plane it is nearer.
     let along=select(world.z,world.x,abs(normal.z)>abs(normal.x));
     let upright=select(1.-smoothstep(.3,.7,faceUp),0.,ground);
     let gritty=1.-smoothstep(.16,.58,span);
     var grit=.5;
     if(gritty>0.){grit=mix(.5,mix(cloud(world.xz*1.7),cloud(vec2f(along*1.9,world.y*.42)),upright),gritty);}
     let stain=mix(cloud(world.xz*.23),cloud(vec2f(along*.29,world.y*.11)),upright)*.63+grit*.37;
     col*=select(.84+.34*stain,.92+.17*stain,ground);
     // Rain, snow and soot lie by how level the land is, which open ground tells across its triangles' seams.
     let level=select(faceUp,min(1.,.917/(1.+min(0.,uv.y)))-.26*max(0.,uv.y),ground);
     // A loose rock is of the cliffs' own beds, as thin as it is small, and what settles on its top is soil.
     if(ground || stony){
       let bare=select(uv.y,mix(1.,.24,smoothstep(.8,.97,faceUp)),stony); let small=select(1.,3.1,stony);
       col=landAt(world*small,normal,col,bare,span*small);
       // Fine rubble has a dirt-darkened base and catches the sun on its exposed edge.
       if(stony && uv.y>0.){
         let grainEdge=smoothstep(.008,.058,uv.y);
         col*=.78+grainEdge*(.16+.28*faceUp);
       }
     }
     else if(worked){col=workedAt(col,uv,faceUp<.5,toEye.y,span);}
     // What stands by lava is lit by it from below. What stands by water is wet to the reach of the surf.
     if(!still && world.y<11.){
       if(frame.water.r>.75){
         let heat=exp(-max(0.,world.y)*.36)*(.78+.22*sin(skyTime*.7+world.x*.13+world.z*.09));
         col=mix(col,col*vec3f(.5,.42,.42),1.-smoothstep(.25,1.5,world.y+.8*(grit-.5)));
         col+=vec3f(.42,.115,.022)*heat*(.62+.5*stain);
       }else if(ground){
         col*=1.-.36*(1.-smoothstep(.3,.95,world.y+.7*(grit-.5)));
       }
     }
     if(glass||crystal){
       let look=(world-eye)/max(.001,dist);
       let bent=reflect(look,normal);
       // Every pane hangs a little out of true, so a wall of glass breaks the sky up.
       let tilt=fract(pigment.r*91.7+pigment.b*53.3)-.5;
       let up=bent.y+tilt*.16;
       var sky=mix(haze,zenith,smoothstep(-.055,.7,up));
       let drift=bent.xz/max(.14,abs(up)+.12)*vec2f(1.35,2.4)+tilt*3.-skyTime*frame.wave.xy*.009;
       sky=mix(sky,haze*1.05,.55*smoothstep(.45,.8,cloud(drift)*.65+cloud(drift*2.6)*.35)*smoothstep(-.02,.2,up));
       sky=mix(vec3f(.16,.15,.16)*haze*1.6,sky,smoothstep(-.12,.03,up));
       let rim=pow(1.-min(1.,abs(dot(look,normal))),3.);
       col=select(mix(col*.82,sky*(1.-.45*front),.2+.62*rim),col*(1.+.3*stain)+pigment*(.16+.5*rim)+sky*.12*rim,crystal);
     }
     if(still){
       let ribbon=world.xz*vec2f(.19,.78)+vec2f(skyTime*.32,skyTime*.11);
       // Attenuate each octave at its own projected footprint, including on
       // the narrow lava ribbons. Distant highlights must not flash pixel by pixel.
       let f=max(fw.x*.19,fw.z*.78);
       let ripple=mix(cloud(ribbon),.5,smoothstep(.33,.98,f))*.5+
          mix(cloud(ribbon*2.5),.5,smoothstep(.33,.98,2.5*f))*.3+
          mix(cloud(ribbon*6.),.5,smoothstep(.33,.98,6.*f))*.2;
       let grazing=1.-abs(normalize(eye-world).y);
       let water=frame.water;
       let warm=water.r>.75;
       let reflected=mix(water,haze,.42*grazing*grazing);
       let crest=smoothstep(.66,.74,ripple)*(1.-smoothstep(.32,1.9,span));
       let fault=cloud(world.xz*.043-vec2f(skyTime*.018,skyTime*.046));
       let curl=cloud(world.xz*.127+vec2f(fault*2.,-skyTime*.13));
       let seam=abs(curl-.48);
       let crust=smoothstep(.35,.69,fault*.48+ripple*.39+curl*.21);
       let vein=(1.-smoothstep(.015,.093+min(.04,.018*span),seam))*(1.-smoothstep(2.5,8.,span));
       let lava=mix(vec3f(.31,.068,.034),water*1.09,crust)+vec3f(.31,.52,.12)*(smoothstep(.39,.67,ripple+.24*(fault-.43))+.83*vein);
       let bands=cloud(world.xz*.038-frame.wave.xy*skyTime*.096);
       let shore=saturate(pigment.r); let ragged=cloud(world.xz*.61+vec2f(0.,skyTime*.04))-.5;
       if(warm){
         // Lava skins over where it meets cold rock. The skin splits, and the splits still burn.
         let skin=smoothstep(.5,.86,shore+.42*ragged);
         let split=(1.-smoothstep(.02,.07+.03*span,abs(cloud(world.xz*.83+vec2f(9.,3.))-.5)))*(1.-smoothstep(.7,2.4,span));
         col=mix(lava,vec3f(.105,.062,.055)*(.8+.5*ripple)+vec3f(1.05,.31,.05)*split*(1.-.6*shore),skin);
       }else{
         // The bed shows through the shallows. Surf runs up them, thins, and draws back.
         let shoal=shore*shore;
         let open=reflected*(.69+.37*ripple+.13*bands)+crest*.116;
         let run=fract(shore*2.6-skyTime*.11+.55*ragged+.7*cloud(world.xz*.045));
         let surf=smoothstep(.62,.93,run)*(1.-smoothstep(.93,1.,run))*smoothstep(.35,.8,shore);
         let foam=max(surf*.75,smoothstep(.88,.97,shore+.09*ragged+.03*sin(skyTime*.8+world.x*.11)));
         let lace=mix(smoothstep(.3,.62,cloud(world.xz*2.7+vec2f(skyTime*.13,0.))),.6,smoothstep(.1,.5,span));
         col=mix(open,open*1.2+vec3f(.1,.125,.09),.85*shoal);
         col=mix(col,mix(haze,vec3f(.93),.55)*.94,foam*lace*.8);
       }
     }else if(frame.climate==2.){
       // Sample a delayed portion of the same front so deposits last beyond a gust.
       let driftSnow=stormAt(world.xz+frame.wave.xy*204.);
       let deposit=.55*front+.45*driftSnow;
       let patches=cloud(world.xz*.047+vec2f(5.,9.))*.48+stain*.52;
       let snow=smoothstep(.58,.91,level)*smoothstep(.71,1.32,patches+.76*deposit+min(.19,world.y*.0019));
       col=mix(col,vec3f(.79,.86,.91)*(.93+.18*grit-.17*shade),.78*snow);
     }else if(frame.climate==1. && front>.11){
       // Plot a narrow channel along an irregular contour in the horizontal plane.
       // A falling bead moves to lower elevation as time advances.
       let wet=smoothstep(.11,.92,front);
       let channels=cloud(world.xz*.19);
       let runoffLine=1.-smoothstep(.015,.058,abs(channels-.49));
       let bead=.56+.44*sin(world.y*4.2+skyTime*5.8+channels*2.);
       let slope=smoothstep(.04,.35,level)*(1.-smoothstep(.88,.992,level));
       let trickle=runoffLine*bead*slope*(1.-smoothstep(.18,.72,span));
       let puddle=smoothstep(.959,.997,level)*smoothstep(.54,.71,stain);
       let glint=1.-abs(normalize(eye-world).y);
       col=mix(col*(1.-.23*wet),haze,(.27*trickle+.48*puddle*glint)*wet);
     }else if(frame.climate==4.){
       let soot=smoothstep(.5,.82,stain)*smoothstep(.42,.94,level);
       col=mix(col,vec3f(.31,.304,.291),soot*front*.58);
     }
   }
   ${
     shadows
       ? `if((mode==0&&!shining)||mode==1){
       var sun=contactLight(world,eye,select(faceUp,1.,mode==1),span);
       // A face turned from the sun is in shade at any distance, past the last cast shadow too.
       if(ground){sun=min(sun,saturate((uv.x-2.6)/.8));}
       else if(mode==0){sun=min(sun,sunward(normal*sign(dot(normal,eye-world))));}
       // Only the open sky lights a shadow, so a cloud over it takes little more away.
       let sky=vec3f(.67,.71,.77)*(1.-.09*shade-.13*front);
       if(!(frame.water.r>.75&&still)){col*=mix(min(vec3f(1.),sky/open),vec3f(1.),sun);}
   }`
       : ''
   }
   if(mode==1&&frame.climate==1.){
     let wet=smoothstep(.18,.9,front);
     let glint=1.-abs(normalize(eye-world).y);
     let pools=smoothstep(.55,.83,cloud(world.xz*.41)*.67+cloud(world.xz*.09)*.33);
     col=mix(col*(1.-.24*wet),haze,wet*glint*(.065+.29*pools));
   }
   let valley=(1.-smoothstep(4.,61.,world.y))*(.055+.185*front)*(.48+.85*shade);
   fog=clamp(1.-exp(-dist/farZ*(.51+.98*a))+valley*smoothstep(0.,240.,dist)+.25*smoothstep(.65,1.,a),0.,1.);
   // Account for the band between the viewer and a clear far slope, too.
   let middle=stormAt(mix(eye.xz,world.xz,.52));
   let wall=max(0.,max(front,.81*middle)-frame.front)*smoothstep(48.,603.,dist);
   let curtain=wall*(1.-fog);
   col=mix(col,haze*.58,curtain*(.65+.31*shade));
   fog=mix(fog,1.,curtain*.41);
   // A lamp carries through haze that hides the wall behind it.
   if(shining){fog*=.7;}
 }
${
  shadows
    ? ''
    : `
 // The field's uninjured soldiers and its terrain both use tiles.
 // Exclude upright cutouts from receiving their own silhouette.
 if(frame.hasActors>.5 && (mode==0 || mode==6 || (mode==1 && onGround))){
   // The far side of a crate is dark already: only a face the light reaches can lose it.
   col=mix(col,col*castShade(world),smoothstep(-.06,.1,dot(toEye,keyDirection())));
 }`
}
 if(flashRange>0.){
  let delta=(world-flashPoint)/flashRange;
  let q=max(0.,1.-dot(delta,delta));col+=flashTint*q*q*(.33+col);
 }
${
  shadows
    ? ` // A body is a flat card: a strike lights it from every side.
 col=strikeLit(col,world,select(toEye,normalize(eye-world)*.6+vec3f(0.,.4,0.),mode==2),mode!=2 && !still)+embers;
`
    : ''
} col=mix(col,haze,fog);
${shadows ? ' if(mode!=2 && toEye.y>.25){col=strikeWarned(col,world,fog);}\n' : ''} if(vault.x>=0.){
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
 return Lit(vec4f(col,opacity),covered);
}
@fragment fn world_fragment(at: Varyings) -> Lit { return pixelAt(at); }
@fragment fn whole_fragment(at: Varyings) -> @location(0) vec4f { return pixelAt(at).color; }
`;

export const WORLD_SHADER = worldShader();
export const FIELD_SHADER = worldShader(true);
export const WORN_SHADER = worldShader(true, true);
