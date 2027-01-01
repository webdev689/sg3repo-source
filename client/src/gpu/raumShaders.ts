import { memorialScale } from './courtMonument.ts';
import { COURT_GRADE } from './courtAnnex.ts';
import { WORKS } from './courtIndustry.ts';
import { COURT_RAIN, COURT_AIR } from './courtWeather.ts';
import { ACTOR_SHADOW } from './actorShadow.ts';
import { HULL_PAINT } from './hullPaint.ts';
import { RAUM_SKY } from './raumSky.ts';
import { TRANSMIT } from './passage.ts';
import { SLOTS, SURFACE } from './surface.ts';
const CAMERA = /* wgsl */ `
struct Camera {
 eye:vec4f, right:vec4f, up:vec4f, front:vec4f, fx:vec4f,
 lights: array<vec4f,32>, origin:vec4f, weather:vec4f, wards:vec4f,
}
@group(0) @binding(0) var<uniform> u:Camera;
struct Plane { @builtin(position) p:vec4f, @location(0) uv:vec2f }
@vertex fn cover(@builtin(vertex_index) i:u32)->Plane {
 let uv=vec2f(f32((i<<1u)&2u),f32(i&2u));
 return Plane(vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.),uv);
}
`;
export const courtSun = [-0.423, 0.497, -0.758] as const;
const SUN = /* wgsl */ `
const keyLight=vec3f(${courtSun.join(',')});
fn sunPos(p:vec3f)->vec4f {
 // Centre the projected south streets and the east balcony in the 2048 map.
 return vec4f((dot(p,vec3f(.873,0.,-.487))-2.5)/62.,(dot(p,vec3f(.242,.868,.434))-8.)/49.,.5-dot(p,keyLight)/180.,1.);
}
@vertex fn fromSun(@location(0) v:vec3f,@location(4) kind:f32)->@builtin(position) vec4f{
 return select(sunPos(v),vec4f(0.,0.,2.,1.),working(i32(kind)));
}
`;
/** How far from the eye the court's lamps light a surface, in metres. */
export const LAMPLIT = 42;
export const RAUM_SCENE = /* wgsl */ `${CAMERA}${SUN}${ACTOR_SHADOW}${SURFACE}${SLOTS}${HULL_PAINT}
@group(0) @binding(1) var<storage,read> transforms:array<mat4x4f>;
@group(0) @binding(2) var atlas:texture_2d<f32>;
@group(0) @binding(3) var actors:texture_2d<f32>;
@group(0) @binding(4) var tiles:texture_2d<f32>;
@group(0) @binding(5) var blended:sampler;
@group(0) @binding(6) var shade:texture_depth_2d;
@group(0) @binding(7) var comparison:sampler_comparison;
@group(0) @binding(8) var figure:texture_2d_array<f32>;
@group(0) @binding(9) var noises:texture_2d_array<f32>;
@group(0) @binding(10) var wrapped:sampler;
@group(0) @binding(11) var decals:texture_2d<u32>;
@group(0) @binding(12) var plates:texture_2d<u32>;
@group(0) @binding(13) var actorShade:texture_depth_2d;
@group(0) @binding(15) var pantherPaint:texture_2d<f32>;
${WORKS}
${COURT_GRADE}
${COURT_RAIN}
${COURT_AIR}
fn isPerson(kind:i32)->bool{return kind==14||kind==25||kind==33;}
struct Surface {
 @builtin(position) pos:vec4f,
 @location(0) p:vec3f, @location(1) n:vec3f, @location(2) rgb:vec3f, @location(3) @interpolate(perspective,centroid) uv:vec2f,
 @location(4) @interpolate(flat) kind:i32,
 @location(5) @interpolate(perspective,centroid) skin:vec4f,
 @location(6) @interpolate(flat) strip:vec2f,
}
@vertex fn place(@location(0) p:vec3f,@location(1) n:vec3f,@location(2) rgb:vec3f,@location(3) uv:vec2f,@location(4) kind:f32,@builtin(instance_index) id:u32)->Surface{
 let model=transforms[id];
 var local=p;
 var normal=n;
 var material=i32(kind);
 if(model[0].w>0.){
   // Reuse Iron Vow at flight scale, bow -X to -Z. The unmarked plates
   // receive city lighting, heat and damage independently of the registry.
   local=vec3f(-p.z,p.y,p.x)*model[0].w;
   normal=vec3f(-n.z,n.y,n.x);
   material+=34;
 }
 let world=foundryShift((model*vec4f(local,1.)).xyz,material);
 let v=world-u.eye.xyz;
 let z=dot(v,u.front.xyz);
 let xy=vec2f(dot(v,u.right.xyz)/u.right.w,dot(v,u.up.xyz))/u.up.w;
 // Where two faces lie in one plane the brighter wins, and lamps and signs before either: a trim on its wall. Left
 // equal, rounding picks one at each small step of the eye, and the whole face flickers between the two.
 let above=select(0.,dot(rgb,vec3f(.3,.59,.11))+f32(kind>10.),kind<14.||model[0].w>0.);
 // A person's card stands upright: the light alone reads what its normal holds there.
 let facing=select(normal,vec3f(n.x,0.,n.z),isPerson(material));
 return Surface(vec4f(xy,.09*(1.+2e-4*above),z),world,(model*vec4f(facing,0.)).xyz,rgb,uv,material,vec4f(local,select(select(0.,1.,model[0].w>0.&&u.eye.w>=21.&&u.eye.w<29.),model[3].w,model[3].w<0.)),rgb.yz);
}
fn sunVis(p:vec3f)->f32{
 if(u.wards.w< -1.){return .55;}
 let q=sunPos(p);
 if(max(abs(q.x),abs(q.y))>.997){return .84;}
 return textureSampleCompareLevel(shade,comparison,q.xy*vec2f(.5,-.5)+.5,q.z-.00051);
}
// The ground contact tile is baked in the old plaza coordinates. Undo the rigid
// turn from districtAlley.ts inside each hall, leaving the vacated floor clean.
fn courtContact(p:vec3f,step:vec2f)->f32{
 let loc=abs(p.xz);
 var original=p.xz;
 if(loc.y<26.&&loc.x<26.){
  if(loc.x>11.8&&abs(loc.y-13.)<8.35){return 1.;}
  // Exclude the four retired booths and the shadow falloff around their feet.
  if(loc.x>14.1&&loc.x<21.1&&loc.y<=4.65){return 1.;}
 }else if(loc.y>59.4&&loc.y<71.4&&abs(loc.x-15.5)<8.35){
  original=sign(p.xz)*vec2f(loc.y-47.6,28.5-loc.x);
 }else{return 1.;}
 let placeUV=(vec2f(2.)+original/54.+.5)/vec2f(4.,5.);
 let size=vec2f(textureDimensions(tiles));
 let at=crispAt(placeUV*size,step*size/vec2f(4.,5.)/54.)/size;
 return mix(textureSampleLevel(tiles,blended,at,0.).r,1.,smoothstep(-.01,1.8,p.y));
}
fn cellCode(at:vec2f)->f32{
 var h=fract(vec3f(at.xyx)*vec3f(.12161,.1631,.10614));
 h+=dot(h,h.yzx+17.53);
 return fract((h.x+h.y)*h.z);
}
// The samples of the pixel that the surface covers: fewer at a cut-out's edge.
var<private> covered:u32;
fn cut(alpha:f32){covered=cutout(alpha);if(covered==0u){discard;}}
const FIGURE=vec4f(0.,0.,48.,64.);
// A resident's strip on the crowd's sheet, which has no gaps between: its left and top, then its last column and row.
fn stripAt(strip:vec2f)->vec4f{let at=floor(strip/4096.);return vec4f(at,strip-at*4096.+1.);}
// Keep this cutout in object space. Its fragments, glints and cast shadow follow the same scan.
fn assembleBody(ink:vec4f,uv:vec2f,shadow:bool)->vec4f{
 cut(ink.a);
 let pixel=ink.rgb/ink.a;
 let phase=u.fx.z;
 let energy=u.fx.w;
 let steady=u.fx.x;
 let cell=floor(uv*vec2f(textureDimensions(figure)));
 let grain=cellCode(cell);
 let coarse=cellCode(floor(cell*vec2f(.23,.4)));
 let d=phase*1.15-.07-(1.-uv.y)+(.058*(grain-.5)+.042*(coarse-.5))*(1.-steady);
 if(shadow){
  if(d<0.){discard;}
  return vec4f(pixel,1.);
 }
 let cyan=vec3f(.25,.86,1.);
 let dotMask=step(.69,grain);
 let scan=step(.6,fract(uv.y*96.-u.eye.w*3.1));
 let trace=exp(-abs(d)*12.);
 if(d<-.036){
   if(energy<.06||d<-.19||dotMask<.5||steady>.5){discard;}
   return vec4f(cyan*(.32+scan*.4)*energy,1.);
 }
 let texel=1./vec2f(textureDimensions(figure));
 let left=textureSampleLevel(figure,blended,uv-vec2f(texel.x,0.),0,0.).a;
 let top=textureSampleLevel(figure,blended,uv-vec2f(0.,texel.y),0,0.).a;
 let side=textureSampleLevel(figure,blended,uv+vec2f(texel.x,0.),0,0.).a;
 let rim=clamp(1.-min(min(left,top),side),0.,1.);
 let lit=pixel*(vec3f(1.10,1.06,1.03)+vec3f(.02,.12,.19)*energy);
 let seam=mix(cyan,vec3f(.84,1.,1.),smoothstep(.76,.94,trace));
 let shell=cyan*(rim*.62+scan*.12+dotMask*.09)*energy;
 let reconstruction=seam*(trace*1.37+exp(-abs(d)*78.)*.42)*energy;
 let solid=mix(pixel,lit+rim*vec3f(.15,.10,.05),energy);
 return vec4f(solid+(shell+reconstruction)*(1.-.78*steady),1.);
}
// The light reads the cutout's own pixel, including the transfer scan.
fn person(mat:i32,uv:vec2f,layer:i32)->vec4f{
 if(mat==14){return textureLoad(actors,vec2i(uv*vec2f(textureDimensions(actors))),0);}
 return textureLoad(figure,vec2i(uv*vec2f(textureDimensions(figure))),layer,0);
}
struct Caster {
 @builtin(position) pos:vec4f,
 @location(0) uv:vec2f,
 @location(1) @interpolate(flat) kind:i32,
 @location(2) @interpolate(flat) layer:i32,
}
@vertex fn castPerson(@location(0) p:vec3f,@location(1) n:vec3f,@location(2) rgb:vec3f,@location(3) uv:vec2f,@location(4) kind:f32)->Caster{
 // Reorient each strip around the actor's pivot, which facingEye in raumCards.ts keeps in the normal. A camera-facing
 // card seen edge-on by the sun would otherwise narrow until its shadow disappeared.
 if(working(i32(kind))){
  let shifted=foundryShift(p,i32(kind));
  return Caster(actorSunPos(shifted,u.eye.xyz,normalize(keyLight)),uv,i32(kind),0);
 }
 let side=vec3f(n.z,0.,-n.x);
 let offset=dot(p,side)-n.y;
 let lit=normalize(keyLight);
 let point=p+(casterAxis(side,lit,p.y-deckHeight(p))-side)*offset;
 return Caster(actorSunPos(point,u.eye.xyz,lit),uv,i32(kind),i32(rgb.r));
}
@fragment fn cutPerson(a:Caster){
 if(working(a.kind)){return;}
 let ink=person(a.kind,a.uv,select(0,a.layer,a.kind==33));
 if(ink.a<.46){discard;}
 if(a.kind==25){_=assembleBody(ink,a.uv,true);}
}
// The far foot can be one texel higher, while a raised foot leaves the
// bottom two rows clear. Stay inside the crop, especially on a long stride.
fn sole(x:f32,row:i32,bounds:vec3f)->f32{
 if(x<bounds.x||x>=bounds.y){return 0.;}
 let at=vec2i(i32(x),row);
 let above=at-vec2i(0,1);
 if(bounds.z<0.){
  return .68*textureLoad(actors,at,0).a+.32*textureLoad(actors,above,0).a;
 }
 let layer=i32(round(bounds.z));
 return .68*textureLoad(figure,at,layer,0).a+.32*textureLoad(figure,above,layer,0).a;
}
fn contact(st:vec2f,source:vec3f,bounds:vec3f)->vec4f{
 let x=st.x*21.+source.y;
 let row=i32(round(source.z));
 let foot=.5*sole(x,row,bounds)+.25*(sole(x-1.5,row,bounds)+sole(x+1.5,row,bounds));
 return vec4f(.035,.025,.058,actorContact(st,foot)*source.x);
}
// A ring at radius at, its falloff sharp, no thinner than span (the radius a screen pixel spans): farther off it
// widens and dims alike, its light the same, where a ring thinner than a pixel flickered as the eye moved.
fn ring(r:f32,at:f32,sharp:f32,span:f32)->f32{
 let width=max(1./sharp,span);
 return exp(-abs(r-at)/width)/(sharp*width);
}
// The part of a turn, 0 to 1, past at, its two edges blended over span.
fn sector(turn:f32,at:f32,span:f32)->f32{
 let width=max(span,1e-4);
 return max(saturate((turn-at)/width+.5)*saturate((1.-turn)/width+.5),saturate(.5-turn/width));
}
fn transmatPad(uv:vec2f,t:f32,span:f32,fx:vec2f)->vec3f{
 let r=length(uv);
 let a=atan2(uv.y,uv.x);
 let energy=fx.y;
 let motion=t*(1.-u.fx.x);
 let soft=span/max(r,.01);
 let grid=sector(fract(a*1.91-motion*.17),.18,1.91*soft);
 // Ticks narrower than a pixel show their mean.
 let ticks=mix(sector(fract(a*11.459+motion*.37),.61,11.459*soft),.39,smoothstep(.5,1.,11.459*soft));
 let outer=ring(r,.706,164.,span)*(.10+.58*grid);
 let inner=ring(r,.528,158.,span)*(.27+.71*ticks);
 let core=ring(r,.465,252.,span)+.31*ring(r,.48,45.,span);
 let sectors=saturate((cos(4.*a)-.5)/max(4.*soft,1e-4)+.5)*.3*ring(r,.62,124.,span);
 let ripple=exp(-abs(r-(.30+.61*fx.x))*28.);
 return vec3f(.26,.9,1.)*energy*(outer+inner+core+sectors+.29*ripple);
}
struct Lit { @location(0) colour:vec4f, @builtin(sample_mask) covered:u32 }
@fragment fn colour(a:Surface)->Lit{covered=15u;let lit=surface(a);return Lit(lit,covered);}
fn surface(a:Surface)->vec4f{
 let t=u.eye.w;
 let night=u.front.w;
 let mat=a.kind;
 let p=a.p;
 let st=a.uv;
 // Read here, where every pixel of the quad still runs: a branch below may leave its neighbours out.
 let across=dpdx(st);
 let down=dpdy(st);
 let span=fwidth(length(st));
 let step=fwidth(p.xz);
 var base=a.rgb;
 let delta=u.eye.xyz-p;
 let distance=length(delta);
 let v=delta/max(.001,distance);
 // Plant normals describe the growing surface. Only the cutout turns to the viewer.
 let n=select(-a.n,a.n,mat==23||dot(a.n,v)>0.);
 // What the surface shows of its sheet: a commander, a resident, a decal or plant, or a hull plate.
 var ink=vec4f(1.);
 if(mat==25||mat==33){
  ink=layerAt(figure,blended,select(i32(round(a.rgb.r)),0,mat<33),st,across,down,FIGURE);
 }else if(mat==14){
  ink=surfaceAt(actors,blended,st,across,down,stripAt(a.strip));
 }else if(mat==12||mat==13||mat==17||mat==23||mat==24){
  ink=surfaceAt(atlas,blended,st,across,down,slotAt(decals,atlas,st));
 }else if(mat==21||mat==22||mat==55||mat==56){
  // The top two rows retain the original yard finish for service craft.
  // Shift both the UV and the filtering limits to keep adjacent plates apart.
  let offset=select(0.,3./5.,mat==55||mat==56);
  let shift=vec2f(0.,offset*f32(textureDimensions(tiles).y));
  let slot=slotAt(plates,tiles,st)-vec4f(shift,shift);
  ink=surfaceCellAt(tiles,blended,st-vec2f(0.,offset),across,down,slot,true);
 }
 if(mat==48){
  let radius=length(st);
  let edge=cellCode(floor(st*10.));
  let cloud=1.-smoothstep(.21,1.,radius+.16*edge);
  return vec4f(base,cloud*cloud*a.n.y);
 }
 if(mat==25){return assembleBody(ink,st,false);}
 if(mat==27||mat==38){return vec4f(transmatPad(st,t,span,select(u.fx.zw,a.rgb.xy,mat==38)),1.);}
 if(mat==28){
  let band=pow(max(0.,1.-abs(st.x)),2.)*(1.-smoothstep(-.89,1.,st.y));
  return vec4f(base*band*(1.-.96*u.fx.x),1.);
 }
 // A longitudinal field remains attached to each 3D ribbon as the camera circles it.
 if(mat>=29 && mat<=32){
   let x=st.x;
   let y=st.y;
   let flow=x*36.-t*27.;
   let ripple=.6*sin(flow*.39+y*9.)+.24*sin(x*75.+y*4.-t*42.)+.16*sin(flow*2.7-y*12.);
   let radial=abs(y);
   let width=1.-smoothstep(.05,1.,radial);
   let mask=width*(1.-smoothstep(.25,1.,x));
   if(mat==29){
     let stream=pow(max(0.,1.-abs(y+ripple*.21)),2.);
     let striation=.74+.12*sin(y*17.+flow*.32)+.14*ripple;
     return vec4f(base*striation*stream*(1.-x)*(1.-smoothstep(.55,1.,x)),1.);
   }
   if(mat==30){
     let mach=.82+.18*cos(x*38.-.85*sin(t*12.));
     return vec4f(base*mask*mach*(1.-.65*x),1.);
   }
   if(mat==31){
     let band=exp(-y*y*5.5);
     return vec4f(base*band*(.83+ripple*.17)*(1.-x)*smoothstep(0.,.045,x),1.);
   }
   return vec4f(base*width*(1.-smoothstep(.7,1.,x))*(.86+.14*ripple),1.);
 }
 if(mat==16){let pulse=max(0.,1.-length(st)); return vec4f(base*pulse*pulse*pulse,1.);}
 if(mat==15){return contact(st,base,a.n);}
 if(mat==24){
  return vec4f(.06,.04,.115,ink.a*.29*sunVis(p+vec3f(0.,.05,0.))*(1.-.8*night));
 }
 if(mat==20){return vec4f(base*smoothstep(.0,.43,1.-length(st)),1.);}
 if(mat==21 || mat==22){
  cut(ink.a);
  let rim=pow(1.-clamp(dot(v,n),0.,1.),2.);
  let reflection=vec3f(.24,.61,.86)*rim*(.16+.34*max(0.,n.y));
  let hull=hullPaint(tiles,st,a.skin.xyz/19.5,ink.rgb/ink.a);
  return vec4f(hull*base*select(1.36,2.14,mat==22)+reflection+vec3f(.07,.035,.019)*max(0.,dot(n,keyLight)),1.);
 }
 if(mat==55||mat==56){
  cut(ink.a);
  base*=ink.rgb/ink.a*select(1.05,1.72,mat==56);
 }else if(mat<10){
  let size=vec2f(textureDimensions(noises));
  let grain=crispAt(st*size,(abs(across)+abs(down))*size)/size;
  let noise=textureSampleGrad(noises,wrapped,grain,mat,across,down).r;
  base*=1.+(noise*2.-1.)*select(.86,.48,mat==2||mat==4)*(1.-smoothstep(47.,124.,distance));
 }else if(mat==12||mat==13||mat==14||mat==17||mat==23||mat==33){
  cut(ink.a);
  // A resident's colour carries its light in red alone, and a commander's the layer it is on.
  if(mat==14){base=vec3f(a.rgb.r);}else if(mat==33){base=vec3f(1.);}
  base*=ink.rgb/ink.a;
  if(mat==17){return vec4f(mix(base,vec3f(.62,.51,.6),.29),1.);}
 }
 var col=base;
 if(mat==47){
  let bounds=vec2f(textureDimensions(pantherPaint));
  let paint=surfaceAt(pantherPaint,blended,st,across,down,vec4f(0.,0.,bounds));
  col=base*paint.rgb*mix(vec3f(1.),vec3f(.64,.73,.92),night);
 }else if((mat>=40 && mat<=44)||mat==49||mat==52||mat==53||mat==54){
   col=processColour(mat,base,p,st);
 }else if(mat==11||mat==12||mat==56) {
  col*=select(1.03,1.22,mat==11);
  let solar=p/${memorialScale};
  if(mat==11 && length(solar-vec3f(0.,3.36,0.))<1.){
   col+=vec3f(.06,.18,.116)*(.9+.46*sin(solar.y*24.+sin(solar.z*11.+t*.74)*2.+solar.x*8.)+.5*cos(.7854*t));
  }
 }else{
  var occlusion=1.;
  if(p.y<1.8&&u.wards.w>= -1.){occlusion=courtContact(p,step);}
  var vis=sunVis(p+n*.038);
  // Block direct light on the receiving geometry. Keep lamp light, sky fill
  // and emissive details, and never darken a surface already in shade twice.
  if(mat<=10 && t>=52.5 && p.y<deckHeight(p)+2.1 && p.y>-.8 && vis>0.){
   vis*=actorVisibility(p,u.eye.xyz,normalize(keyLight),actorShade,comparison);
  }
  var incidence=max(dot(n,keyLight),0.);
  let skyFill=clamp(.56+.44*n.y,.0,1.);
  var fill=mix(vec3f(.32,.295,.395),vec3f(.79,.83,.966),skyFill);
  if(mat==14||mat==23||mat==33){
   fill=vec3f(.84,.82,.89);
   incidence=select(.39+.56*incidence,.34+.42*incidence,mat==23);
  }
  let key=mix(vec3f(1.19,.75,.415),vec3f(.24,.29,.53),night)*incidence*vis;
  fill*=mix(vec3f(.97,.97,1.),select(vec3f(.4,.49,.69),vec3f(.78,.8,.93),mat==14||mat==33),night);
  var extra=vec3f(0.);
  var mirror=vec3f(0.);
  var exposed=false;
  if(mat<=10 && n.y>.94 && u.weather.x>.001 && distance<42. && p.y<3. && p.y>-.11){
   exposed=rainHeight(p.xz)<p.y+.1;
  }
  if(distance<${LAMPLIT}. && t>=52.5) {
   for(var i=0;i<16;i++){
    let lamp=u.lights[i*2];
    if(lamp.w==0.){break;}
    let d=lamp.xyz-p;
    let l=dot(d,d)*lamp.w;
    if(l<1.){
     let fall=1.-sqrt(l);
     let pointLight=u.lights[i*2+1].rgb*fall*fall;
     let dir=d*inverseSqrt(max(.00001,dot(d,d)));
     extra+=pointLight*(.37+.63*max(dot(n,dir),0.));
     if(exposed){
      let alignment=max(0.,dot(reflect(-v,n),dir));
      mirror+=pointLight*pow(alignment,48.)*.95;
     }
    }
   }
  }
  let gloss=select(select(.14,.62,mat==6),0.,mat==23);
  let spec=pow(max(0.,dot(reflect(-v,n),keyLight)),26.)*vis*gloss;
  col=base*((fill+key)*occlusion+extra*(1.+.44*night))+spec*vec3f(1.,.75,.57);
  if(mat==6){col+=vec3f(.085,.153,.206)*pow(1.-abs(dot(n,v)),2.);}
  if(exposed){col=sheetWater(p,v,step,col,mirror);}
  if(t>=52.5 && mat!=14 && mat!=33){
   col*=vec3f(1.)-u.weather.x*vec3f(.25,.15,.084);
  }
  if(t<30.){col=base*(vec3f(.51,.61,.8)+incidence*vec3f(1.2,.85,.63))+.22*vec3f(.31,.67,.95)*pow(1.-abs(dot(n,v)),3.);}
 }
 if(a.skin.w<0.){
   // The port drive on the returning Keel, in the hull's local metres.
   let damage=-a.skin.w;
   let scar=length(a.skin.xyz-vec3f(-1.98,.07,12.8));
   let hole=cellCode(floor(a.skin.xz*2.41));
   let burn=(1.-smoothstep(.84,3.1,scar+.63*hole))*damage;
   col=mix(col,col*.09+vec3f(.54,.12,.03)*select(0.,1.,hole>.78),burn);
 }
 if(a.skin.w>.5){
  // Radiant heat collects on the nose, ventral tiles, armour chines and drive housings.
  let q=a.skin.xyz;
  let span=abs(q.x);
  let lower=1.-smoothstep(-2.7,.72,q.y);
  let facing=pow(1.-abs(dot(n,v)),2.);
  let bow=1.-smoothstep(-14.8,-9.,q.z);
  let lip=exp(-abs(q.z-8.7)*.98)*smoothstep(2.7,3.45,span);
  let chine=exp(-abs(q.z-(1.45*span-15.8))*.69)*smoothstep(1.4,2.9,span);
  let leading=clamp(bow+.95*lip+.95*chine+lower*.43,0.,1.);
  let load=smoothstep(21.,22.65,t)*(1.-smoothstep(25.25,28.65,t));
  let tiles=cellCode(floor(q.xz*vec2f(1.4,2.)));
  let hot=load*leading*(.69+.36*tiles+.41*facing);
  col+=vec3f(1.,.24,.033)*hot+vec3f(1.,.74,.19)*pow(hot,3.)*.55;
  col+=vec3f(.39,.067,.02)*load*(.3+facing);
 }
 if(u.origin.y>.001){
  let dist=length(p-u.origin.xyz);
  let focus=smoothstep(.77,3.29,dist);
  let lightness=dot(col,vec3f(.23,.65,.12));
  col=mix(col,mix(col,vec3f(lightness),.26)*vec3f(.56,.60,.69),focus);
 }
 if(u.fx.w>.001){
  let rel=p-u.origin.xyz;
  let local=vec3f(rel.x,rel.y-u.fx.z*1.86,rel.z);
  let spill=exp(-length(local)*1.54)+.46*exp(-length(rel)*1.15);
  col+=u.fx.w*vec3f(.10,.56,.82)*spill;
 }
 if(t>29.){
  // Angular wavelets run across the inlet. The far bank stays quiet at grazing angles.
  if(p.y < -17.72 && p.y > -20. && p.z>100. && abs(n.y)>.95){
    let phase = p.x*.013+p.z*.092+t*.87;
    let wave = sin(phase+sin(p.x*.031-t*.65)*.93) * .5 + .5;
    let broken = sin(p.x*.041 -p.z*.124-t*1.3)*.5+.5;
    let glint = smoothstep(.62,.955,.53*wave+.47*broken);
    let sheen = exp(-abs(p.x+p.z*.28)*.0025);
    col=col*(.89+.12*wave+.085*broken)+glint*vec3f(.19,.105,.052)*(.21+.92*sheen);
  }
  let ground=t>=52.5;
  let depth=select(max(0.,distance-1100.),min(distance,420.)+max(0.,distance-420.)*.13,ground);
  let bank=select(.000208,.00215,ground);
  let thickness=exp(-depth*bank*(1.-.4*smoothstep(0.,660.,p.y)));
  let haze=mix(vec3f(.76,.553,.505),vec3f(.54,.49,.615),smoothstep(0.,.67,-v.y));
  let mist=mix(haze,vec3f(.122,.164,.30),night);
  col=mix(mist,col,thickness);
  if(ground && distance>4.){col=courtAir(p,distance,night,col);}
 }
 return vec4f(col,1.);
}`;
/** The seconds between which the way down goes through the clouds, where alone the scene's depth is read. */
export const CLOUDS = [23.5, 37] as const;
export const RAUM_LENS = /* wgsl */ `${CAMERA}
@group(0) @binding(1) var skyMap:texture_2d<f32>;
@group(0) @binding(2) var skySampler:sampler;
@group(0) @binding(3) var picture:texture_2d<f32>;
@group(0) @binding(4) var skyDepth:texture_depth_multisampled_2d;
${RAUM_SKY}
${TRANSMIT}
@fragment fn backdrop(a:Plane)->@location(0) vec4f{
 let q=(a.uv*2.-1.)*vec2f(u.right.w,-1.)*u.up.w;
 let ray=normalize(u.front.xyz+u.right.xyz*q.x+u.up.xyz*q.y);
 raySpan=length(dpdy(ray));
 return vec4f(sky(ray,a.uv),1.);
}
@fragment fn composite(a:Plane)->@location(0) vec4f{
 let t=u.eye.w;
 let uv=a.uv;
 let s=(uv-.5)*vec2f(u.right.w,1.);
 let d=length(s);
 let flight=1.-smoothstep(51.,52.49,t);
 var col=textureSampleLevel(picture,skySampler,uv,0.).rgb;
 if(t>${CLOUDS[0]}&&t<${CLOUDS[1]}){
  // Invert the infinite reversed-Z projection at the actual hull or terrain fragment.
  let q=(uv*2.-1.)*vec2f(u.right.w,-1.)*u.up.w;
  let ray=u.front.xyz+u.right.xyz*q.x+u.up.xyz*q.y;
  let depth=textureLoad(skyDepth,vec2i(a.p.xy),0);
  let limit=.09*length(ray)/max(.000002,depth);
  col=skPassage(col,normalize(ray),limit,t,a.p.xy);
 }
 if(t>2.&&t<30.){
  let star=exp(-abs(t-2.51)*7.)*(1.-.86*u.fx.x);
  let wake=exp(-abs(uv.y-.5)*133.)*exp(-abs(uv.x-.5)*3.1);
  col+=vec3f(.41,.83,1.)*star*(.55+1.36*wake);
 }
 col*=1.-.27*smoothstep(.32,1.26,d);
 let black=1.-smoothstep(.0,.84,t);
 col*=1.-black;
 let strip=max(0.,.5-.5*u.right.w/2.27)*flight;
 if(min(uv.y,1.-uv.y)<strip){col=vec3f(.007,.012,.02);}
 if(u.origin.y>.001){
   col*=1.-.29*smoothstep(.29,1.025,d);
 }
 if(u.origin.w>0.){
   let aperture=abs(uv.y-.5)*1.78+.16*pow(abs(uv.x-.5)*2.,2.);
   let edge=1.2-1.37*u.origin.w;
   let iris=smoothstep(edge-.14,edge+.15,aperture);
   col=mix(col,vec3f(.008,.017,.027),mix(iris,u.origin.w,u.fx.x));
 }
 return vec4f(transmit(col,a.uv,u.fx.y,u.fx.x,u.right.w),1.);
}`;

/** The crowd's sheet as it is drawn. It reserves one ink for the residents' eyes, which take the face's skin
 *  immediately above them. */
export const CROWD = /* wgsl */ `
@group(0) @binding(0) var sheet:texture_2d<f32>;
@vertex fn cover(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
 return vec4f(f32((i<<1u)&2u)*2.-1.,f32(i&2u)*2.-1.,0.,1.);
}
@fragment fn faces(@builtin(position) p:vec4f)->@location(0) vec4f{
 let at=vec2i(p.xy);
 let ink=textureLoad(sheet,at,0);
 let eye=all(round(ink.rgb*255.)==vec3f(56.,37.,39.));
 return vec4f(select(ink.rgb,textureLoad(sheet,at-vec2i(0,1),0).rgb,eye),ink.a);
}`;
