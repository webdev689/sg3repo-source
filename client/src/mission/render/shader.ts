import { ROAD_FILM } from './roadFilm.ts';
// The world's shader, based on the GLSL of ChatGPT's `src/render.js`, with the wreck's and Raum's
// light spliced in where it splices theirs. `mode` is a pipeline's constant, one pipeline a mode. Two conversions keep
// each pixel as the reference draws it: depth goes to WebGPU's [0, 1] by `(z_gl + w) / 2`, the same w and so the same
// near (.045 m) and far (750 m) planes; and the sky's dither reads the pixel's row counted from the bottom, as
// `gl_FragCoord` counts it, where WebGPU counts from the top. On a screen of another shape than 16∶9 the projection
// is narrowed by `zoomX` and `zoomY` (`zoom` in `geometry.ts`), and the sky's rays widened to match; both are 1 at
// 16∶9.
import { ACTOR_SHADOW } from '../../gpu/actorShadow.ts';
import { MISSION_CONTACT, MISSION_SHADOW } from '../../gpu/missionShadow.ts';
import { FADE, LEAF, pitch, crownPitch } from './foliage.ts';
import { PROP_SHADE, receiveLight } from './fieldShadows.ts';
import { AIR, BLAST_BEND, OPENINGS } from './fieldLight.ts';
import { FRAME } from './frameUniform.ts';
import { WORKED } from './geometry.ts';
import { LOCAL_LIGHT } from './flash.ts';
import { MATERIALS } from './materials.ts';
import { LUNAR_SKY } from '../../gpu/celestial.ts';
import { FIELD_AIR } from './skyFrame.ts';
import { solarLight } from './fieldSun.ts';
import { SURFACE } from '../../gpu/surface.ts';
import { WATER_PIXEL } from './waterShader.ts';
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
${FRAME}${solarLight}${AIR}${LOCAL_LIGHT}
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
  @location(7) pool: f32,
  @location(2) world: vec3f,${
    worn
      ? `
  @location(3) rest: vec3f, @location(4) @interpolate(flat) hits: vec4f, @location(5) @interpolate(flat) wear: vec3f,`
      : ''
  }
}

@vertex fn sky_corner(@builtin(vertex_index) id: u32) -> Varyings {
  let uv=vec2f(f32((id<<1u)&2u),f32(id&2u));
  return Varyings(vec4f(uv*2.-1.,0.,1.),vec3f(0.),uv,0.,0.,vec3f(0.)${worn ? UNWORN : ''});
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
  return Varyings(vec4f(dot(v,frame.R)*frame.scale*.5625*frame.zoomX,dot(v,frame.U)*frame.scale*frame.zoomY,nearTerm*.5-z*select(.00006,.000012,frame.front>=0.),z),color,st,0.,0.,world${worn ? UNWORN : ''});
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
      coverage=select(1.-smoothstep(265.,365.,range),blade(range),slot>0. && slot<=GROUND_CELLS);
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
        let wind=airGain(20u);
        let phase=dot(direction,pos.xz)*.091-frame.skyTime*1.58*wind;
        let gust=.59+.24*sin(phase)+.17*sin(phase*2.4+pos.x*.38);
        let flexible=1.-smoothstep(.34,3.2,size);
        let tip=sin(phase*3.7+variation*6.28)*.15*flexible;
        let bend=(.019+.094*strength)*(gust+tip)*min(h,4.8)*(.49+.86*flexible)*(1.-smoothstep(70.,260.,range));
        world+=vec3f(direction.x,-.035,direction.y)*bend*wind;
        ${shadows ? BLAST_BEND : ''}
      }
      // A boot parts the grass. A wider hull flattens it. Use the controlled actor, so moving
      // the eye, crossing a bridge or flying above a bush never pushes the grass underneath.
      if(uv.y<1. && size<2.8 && frame.wake.w>0. && frame.steadyLeaves<.5 && range<28.){
        let gap=pos-frame.wake.xyz;
        let radius=frame.wake.w;
        let away=length(gap.xz);
        let contact=(1.-smoothstep(.34,.98,abs(gap.y)))*(1.-smoothstep(.12*radius,radius,away));
        let weight=contact*(1.-smoothstep(.46,2.8,size));
        let press=gap.xz/max(.08,away)*weight*min(h,.85)*.55;
        world+=vec3f(press.x,-h*weight*(.40+.33*smoothstep(1.,2.4,radius)),press.y);
      }
      // RGB fits exactly in the spare depth field of a leaf vertex. A negative pigment keeps it distinct
      // from a hit body. Encode before interpolation, and always submit the unmodified depth.
      let tint=unpack4x8unorm(u32(color.z)).bgr;
      let light=mix(select(1.2,1.42,slot>0. && slot<=GROUND_CELLS),.78,uv.y)*(.95+.11*variation);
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
  if(mode==0 && st.x>2.5 && st.x<3.5 && st.y>2.){
    let basin=floor((st.y+1.5)*.25);
    placed.pool=basin/255.;
    placed.uv.y=st.y-basin*4.;
  }
  if(mode==0 && st.x==6. && st.y>=4.){
    let corner=u32(st.y);
    placed.cell=f32(corner>>2u);
    placed.uv=vec2f(6.+.25*f32(corner&1u),f32((corner>>1u)&1u));
  }
  if(mode==2){placed.pigment=vec3f(max(0.,slot),max(0.,-slot)/255.,0.);}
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
${MATERIALS}${ROAD_FILM}
${shadows ? STRIKE_GROUND : ''}${worn ? WORN_WGSL : ''}
fn floor_mod(x: f32, y: f32) -> f32 { return x-y*floor(x/y); }

${FIELD_AIR}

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
 let eye=frame.eye; let R=frame.R; let U=frame.U; let F=frame.F; let haze=frame.haze+vec3f(.044,.062,.09)*frame.lightning*max(0.,frame.front); let zenith=frame.zenith;
 let flashRange=frame.flashRange;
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
 // Runoff carries its bank weight below the range of a ground slope, at any elevation.
 let stream=field && uv.x>2.5 && uv.x<3.5 && uv.y< -0.4;
 let still=field && (abs(world.y)<.0001 || stream);
 let ground=field && uv.x>2.5 && uv.x<3.5 && !still; let crystal=field && uv.x>3.5 && uv.x<4.5;
 let poured=field && uv.x>5.5 && uv.x<6.5;
 let stony=field && uv.x>4.5 && uv.x<5.5; let worked=field && uv.x>${WORKED.from}.;
 if(field){
   normal=face/max(.0000000001,length(face));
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
   let daylight=smoothstep(-.15,.1,fieldSun().y);
   c+=daylight*smoothstep(.1,.35,ray.y)*(.18*vec3f(.95,.77,.62)*smoothstep(.4,.63,noise)-.06*smoothstep(.62,.7,noise));
   let sun=length(ray-fieldSun());
   let disc=daylight*select(vec3f(.59,.4,.21),unpack4x8unorm(u32(frame.seedA.z)).bgr*vec3f(.66,.54,.44),frame.front>=0.);
   c+=disc*(.62*exp(-sun*3.2)+.85*exp(-sun*13.)+1.-smoothstep(.046,.05,sun));
   if(frame.front<0.){
     ${RAUM_SKY}
   }else{
     if(daylight<1.){c+=fieldStars(ray,skyTime)*(.63*(1.-daylight));}
     let clouds=cloudsAt(ray,noise);
     let front=clouds.front; let cover=clouds.cover;
     let light=clamp(.18+noise*.9+(1.-clouds.thick)*.2-.38*front,.08,1.);
     let cld=mix(zenith*.64,haze*1.11,light);
     // One lit rim on the sunward side of the cloud bank, from the cloud cover already sampled.
     let edge=cover*(1.-cover)*max(0.,1.-sun*.84);
     c=mix(c,cld,cover*.94)+disc*(.74*edge*(1.-front));
     let clarity=(1.-cover)*(.8-.52*front);
     if(frame.sizeA>0.){ c=litSatellite(ray,c,haze,clarity,frame.first,frame.sizeA,frame.seedA.xy*.001,fieldSun()); }
     if(frame.sizeB>0.){ c=litSatellite(ray,c,haze,clarity,frame.second,frame.sizeB,frame.seedB.xy*.001,fieldSun()); }
     // Anvil and vertical streaks below it. Only the rain-bearing part of
     // the cloud reflects the brief sheet of light through its folds.
     let curtain=front*(1.-smoothstep(.13,.52,ray.y))*(.61+noise*.39);
     let cloudPoint=eye.xz+ray.xz*min(910.,226./max(.17,ray.y));
     var rainColumn=clouds.thick;
     if(frame.visualTier>.5 && curtain>.001){rainColumn=cloud(cloudPoint*.019-frame.wave.xy*skyTime*.093);}
     let bank=mix(haze*.64,zenith*.84,.43)+vec3f(.055)*rainColumn;
     c=mix(c,bank,curtain*.74);
     c+=lightningSky(ray,clouds,noise);
     c=mix(haze,c,smoothstep(-.01,.32,ray.y));
   }
  }
  let fragCoord=vec2f(at.position.x,frame.height-at.position.y);
  return Lit(vec4f(adapted(c)+(hash(fragCoord)-.5)*.022,1.),WHOLE);
 }
 let dist=length(world-eye);
 let a=min(1.,dist/farZ); var fog=smoothstep(.015,1.,a)*.9+.1*a;
 if(mode==3){return Lit(vec4f(0.,0.,0.,footShade((uv-.5)*2.,pigment)*(1.-fog)),WHOLE);}
 if(mode==5){let l=length(uv-.5)*2.;let e=pow(max(0.,1.-l),3.);return Lit(vec4f(pigment*e*(1.-fog),1.),WHOLE);}
 let crew=mode==1 && pigment.y<0. && pigment.x>0.;
 let vista=mode==1 && pigment.x<0.;
 var col=pigment;var covered=WHOLE;var opacity=1.; var embers=vec3f(0.);
 if(mode>0){
  var coords=uv;
  let bounds=vec2f(textureDimensions(tex));
  var box=vec4f(0.,0.,bounds);
  let foliage=mode==2 && pigment.x<0.;
  if(foliage && at.cell>GROUND_CELLS){
    let base=crownOrigin(at.cell);
    coords=crownAt(at.cell,uv);
    box=vec4f(base,base+${crownPitch}.);
  }else if(foliage && at.cell>0.){
    let base=plot(at.cell);
    coords=leafAt(at.cell,uv);
    box=vec4f(base,base+${pitch}.);
  }
  if(vista){coords=outsideAt(uv,world-eye,pigment);}
  var dx=dpdx(coords);var dy=dpdy(coords);${worn ? WORN_STEP : ''}
  let orbit=vista && pigment.x < -90.;
  if(orbit){dx.x-=round(dx.x);dy.x-=round(dy.x);}
  let ink=surfaceCellAt(tex,blended,coords,dx,dy,box,foliage && at.cell>GROUND_CELLS);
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
  if(mode==2 && pigment.x==0. && pigment.y>0.){
    let vein=max(0.,col.r-max(col.g,col.b)*1.15);
    embers+=vec3f(1.,.25,.07)*pigment.y*vein;
  }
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
    if(!shining && !ground && span<.076){
      let grain=cloud(stone*10.4);
      col*=1.+.115*(grain-.5)*(1.-smoothstep(.021,.076,span));
    }
  }else{
    let cells=select(35.,20.,day>.5);let q=floor((world+toEye*.004)*cells);let grain=hash(q.xy+q.z*vec2f(3.47,7.1));
    col*=.95+.1*mix(grain,.5,smoothstep(.5,1.,span*cells));
  }
 }
 if(frame.gallery>.5){
   // Ore and damp rock remain anchored as the lamp crosses a bay.
   if(mode==0 || mode==1){
     let natural=cloud(world.xz*.56+world.y*vec2f(.19,.72));
     col*=vec3f(.91,.96,1.02)*(.81+.32*natural);
     col+=admitted(world,eye,toEye,natural,span,frame.bayA,frame.wayA,frame.tintA);
     col+=admitted(world,eye,toEye,natural,span,frame.bayB,frame.wayB,frame.tintB);
   }else{
     // A moving figure takes the room's colour without projecting stationary rock grain over its skin.
     col*=vec3f(.89,.94,1.);
   }
   col+=vec3f(.006,.012,.021);
 }else if(day<.5){let bounce=clamp((world.y+.25)*.9,0.,1.);col*=mix(.84,1.08,bounce);col+=vec3f(.006,.011,.019);${WRECK_LIGHTING}}
 else if(frame.front<0.){col=mix(col,vec3f(dot(col,vec3f(.27,.61,.12))),.066)*vec3f(1.045,1.008,.976);${RAUM_LIGHTING}}
 else {
   let front=stormAt(world.xz);
   let wetFront=filmAt(world.xz,front,dist);
   let shade=cloudShade(world);
   let sunlit=airColour(frame.seedA.z);
   let skylight=airColour(frame.seedB.z);
   let open=mix(sunlit,skylight,shade*.72+front*.26);
   col*=open;
   if(crew){
     let cell=fract(uv*vec2f(-pigment.y,pigment.z));
     let height=1.-smoothstep(.25,.93,cell.y);
     // Cool shoulders lit by sky, muted cloth at ankle height. Preserve individual dark straps.
     col*=mix(vec3f(.71,.75,.77),vec3f(1.02,1.06,1.09),height);
     col+=vec3f(.012,.025,.032)*height*front;
   }
   if(mode==2 && pigment.x>=0.){
     // Maintain the inked silhouette. The feet lose direct light, the shoulders take open sky.
     col*=mix(vec3f(1.04),.67+.31*skylight,smoothstep(.22,.97,uv.y));
   }
   if(frame.lightning>0.){
     let direction=boltRay(world);
     let faceLight=select(saturate(dot(toEye,direction)),.64,mode==2);
     col+=vec3f(.068,.098,.144)*frame.lightning*front*(.39+.97*faceLight);
   }
   if(mode==2 && pigment.x<0.){
     // Exposed tips catch moisture, frost and the fine dust in the air. Keep the buried roots dark.
     let tip=1.-smoothstep(.06,.81,uv.y);
     let tips=tip*front;
     // Light transmitted by the upper blades catches the sun from behind, even on two-sided cutouts.
     let through=smoothstep(.24,.94,dot((world-eye)/max(.001,dist),fieldSun()));
     col+=col*vec3f(.26,.21,.08)*through*tip*(1.-shade)*(1.-front)*saturate(fieldSun().y*6.);
     let strand=smoothstep(.04,.42,max(col.g,max(col.r,col.b)));
     let frost=frame.climate==2.;
     let dust=frame.climate==3. || frame.climate==4.;
     let deposit=select(select(vec3f(.61,.77,.8),haze,dust),vec3f(.78,.89,.99),frost);
     col=mix(col,deposit,tips*(.23+.77*strand)*select(.14,.46,frost));
   }
   ${shadows ? PROP_SHADE : ''}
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
     // Most faces are flat or upright. Sample one projection there, blending both only on bevels.
     var stainBase=0.;
     if(upright<1.){
       stainBase=cloud(world.xz*.23);
       if(gritty>0.){grit=cloud(world.xz*1.7);}
     }
     if(upright>0.){
       stainBase=mix(stainBase,cloud(vec2f(along*.29,world.y*.11)),upright);
       if(gritty>0.){grit=mix(grit,cloud(vec2f(along*1.9,world.y*.42)),upright);}
     }
     grit=mix(.5,grit,gritty);
     let stain=stainBase*.63+grit*.37;
     col*=select(.84+.34*stain,.92+.17*stain,ground);
     // Rain, snow and soot lie by how level the land is, which open ground tells across its triangles' seams.
     let level=select(faceUp,min(1.,.917/(1.+min(0.,uv.y)))-.26*max(0.,uv.y),ground);
     // A loose rock is of the cliffs' own beds, as thin as it is small, and what settles on its top is soil.
     if(ground || stony){
       let bare=select(uv.y,mix(1.,.24,smoothstep(.8,.97,faceUp)),stony); let small=select(1.,3.1,stony);
       col=landAt(world*small,normal,col,bare,span*small,stain,grit,at.pool);
       // Fine rubble has a dirt-darkened base and catches the sun on its exposed edge.
       if(stony && uv.y>0.){
         let grainEdge=smoothstep(.008,.058,uv.y);
         col*=.78+grainEdge*(.16+.28*faceUp);
       }
     }
     else if(poured){col=pouredAt(col,world,faceUp,grit,stain,span,uv,at.cell);}
     else if(uv.x>6.5 && uv.x<8.5){col=gearAt(col,world,normal,eye,grit,span,uv.x<7.5);}
     else if(worked){
       col=workedAt(col,uv,faceUp<.5,toEye.y,span);
       let view=(eye-world)/max(.001,dist);
       let reflected=reflect(-view,normal);
       let rim=1.-saturate(abs(dot(view,normal)));
       let sheen=mix(haze,zenith,saturate(reflected.y));
       let gleam=smoothstep(.91,.997,dot(reflected,fieldSun()));
       col+=sheen*(.013+.073*rim*rim)+sunlit*gleam*(.026+.064*grit)*(1.-shade);
     }
     if(!still && (worked || poured || glass || ground)){
       col=patinaAt(col,world,normal,level,span,stain,grit,along,wetFront,worked,poured,glass,ground,at.pool,front);
     }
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
       if(glass && up>-.02){
         sky=mix(sky,haze*1.05,.55*smoothstep(.45,.8,cloud(drift)*.65+cloud(drift*2.6)*.35)*smoothstep(-.02,.2,up));
       }
       sky=mix(vec3f(.16,.15,.16)*haze*1.6,sky,smoothstep(-.12,.03,up));
       let rim=pow(1.-min(1.,abs(dot(look,normal))),3.);
       if(crystal){
         // Trace a branching inclusion through the stone instead of reflecting a second cloud deck.
         let marrow=cloud(world.xz*1.16+world.y*vec2f(.77,-.58));
         let silk=abs(marrow*.62+stain*.38-.48);
         let vein=(1.-smoothstep(.012,.042+.17*span,silk))*(1.-smoothstep(.07,.42,span));
         let heart=vec3f(.16,.029,.048)+pigment*.41;
         col=col*(.94+.31*stain)+pigment*(.14+.52*rim)+sky*.19*rim+heart*vein;
       }else{
         let glint=smoothstep(.981,.999,dot(bent,fieldSun()));
         col=mix(col*.82,sky*(1.-.45*front),.2+.62*rim)+glint*sunlit*.26*(1.-shade);
       }
     }
     if(still){
       ${WATER_PIXEL}
     }else if(frame.climate==2.){
       // Sample a delayed portion of the same front so deposits last beyond a gust.
       let driftSnow=stormAt(world.xz+frame.wave.xy*204.);
       let deposit=.55*front+.45*driftSnow;
       let patches=cloud(world.xz*.047+vec2f(5.,9.))*.48+stain*.52;
       let snow=smoothstep(.58,.91,level)*smoothstep(.71,1.32,patches+.76*deposit+min(.19,world.y*.0019)+.35*at.pool);
       col=mix(col,vec3f(.79,.86,.91)*(.93+.18*grit-.17*shade),.78*snow);
     }else if(frame.climate==1. && wetFront>.11){
       // Plot a narrow channel along an irregular contour in the horizontal plane.
       // A falling bead moves to lower elevation as time advances.
       let wet=smoothstep(.11,.92,wetFront);
       let channels=cloud(world.xz*.19);
       let runoffLine=1.-smoothstep(.015,.058,abs(channels-.49));
       let bead=.56+.44*sin(world.y*4.2+skyTime*5.8+channels*2.);
       let slope=smoothstep(.04,.35,level)*(1.-smoothstep(.88,.992,level));
       let trickle=runoffLine*bead*slope*(1.-smoothstep(.18,.72,span));
       let low=select(.42*stain,at.pool,ground);
       let puddle=smoothstep(.916,.992,level)*smoothstep(.23,.57,low*wet+.21*stain);
       let glint=1.-abs(normalize(eye-world).y);
       let sheen=mix(zenith,haze,glint);
       col=mix(col*(1.-.23*wet),sheen,(.27*trickle+puddle*(.13+.5*glint))*wet);
     }else if(frame.climate==3.){
       let drift=smoothstep(.49,.85,stain+.35*at.pool)*smoothstep(.52,.94,level);
       col=mix(col,haze*vec3f(.93,.81,.64),drift*front*.42);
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
       if(ground){
         let direct=select(saturate((uv.x-2.6)/.8),sunward(normal*sign(normal.y)),frame.slope>0.);
         sun=min(sun,direct);
       }
       else if(mode==0){sun=min(sun,sunward(normal*sign(dot(normal,eye-world))));}
       // Only the open sky lights a shadow, so a cloud over it takes little more away.
       let up=select(toEye,vec3f(0.,1.,0.),mode==1);
       let sky=fillAt(up,skylight,sunlit,front)*(1.-.09*shade-.13*front);
       if(!(frame.water.r>.75&&still&&!stream)){col*=mix(min(vec3f(1.),sky/max(open,vec3f(.01))),vec3f(1.),sun);}
       ${OPENINGS}
   }`
       : ''
   }
   if(mode==1&&frame.climate==1. && pigment.x>1.5){
     col=roadFilm(col,world,toEye,uv.x,pigment,wetFront,front,span,dist);
   }else if(mode==1&&frame.climate==1. && !crew){
     let wet=smoothstep(.18,.9,wetFront);
     let glint=1.-abs(normalize(eye-world).y);
     let pools=smoothstep(.55,.83,cloud(world.xz*.41)*.67+cloud(world.xz*.09)*.33);
     col=mix(col*(1.-.24*wet),haze,wet*glint*(.065+.29*pools));
   }
   // The weather front pools in the lowlands. Leave a clear band around combat and above a ridge.
   let basin=1.-smoothstep(3.,51.,world.y);
   let valley=basin*(.096+.21*front)*(.39+.97*shade)*(.78+.4*patinaOf().w);
   fog=clamp(1.-exp(-dist/farZ*(.51*airGain(17u)+.98*a))+valley*smoothstep(28.,224.,dist)+.25*smoothstep(.65,1.,a),0.,1.);
   // Account for the band between the viewer and a clear far slope, too.
   var middle=front;
   if(frame.visualTier>.5 && dist>48.){middle=stormAt(mix(eye.xz,world.xz,.52));}
   let wall=max(0.,max(front,.81*middle)-frame.front)*smoothstep(48.,603.,dist);
   let curtain=wall*(1.-fog);
   col=mix(col,haze*(.41+.27*skylight),curtain*(.65+.31*shade));
   fog=mix(fog,1.,curtain*.41);
   // Thin cables can cross two coverage samples at once against the sky.
   // Mix the unresolved part with the local air, retaining the full silhouette up close.
   if(field && uv.x<0.){
     let diameter=-uv.x*frame.height*scale*frame.zoomY*at.position.w;
     fog+=(1.-fog)*.58*(1.-smoothstep(1.6,3.8,diameter));
   }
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
  let axis=select(vec4f(toEye*.83,.87),vec4f(0.,0.,0.,1.),mode==2);
  if(crew){
    let cell=fract(uv*vec2f(-pigment.y,pigment.z));
    let side=clamp((cell.x-.5)*4.2,-1.,1.);
    let crown=1.-smoothstep(.22,.92,cell.y);
    let shoulder=R*side+vec3f(0.,.39*crown,0.);
    let rounded=vec4f(toEye*.57+shoulder*1.26,.46+.28*crown);
    col+=localLight(world,rounded)*(.19+col);
  }else{col+=localLight(world,axis)*(.33+col);}
 }
${
  shadows
    ? ` // A body is a flat card: a strike lights it from every side.
 col=strikeLit(col,world,select(toEye,normalize(eye-world)*.6+vec3f(0.,.4,0.),mode==2),mode!=2 && !still)+embers;
`
    : 'col+=embers;'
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
 return Lit(vec4f(adapted(col),opacity),covered);
}
@fragment fn world_fragment(at: Varyings) -> Lit { return pixelAt(at); }
@fragment fn whole_fragment(at: Varyings) -> @location(0) vec4f { return pixelAt(at).color; }
`;

export const WORLD_SHADER = worldShader();
export const FIELD_SHADER = worldShader(true);
export const WORN_SHADER = worldShader(true, true);
