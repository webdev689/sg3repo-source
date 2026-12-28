// World-locked outdoor finishes. Resolve small features to their mean before the pixel
// footprint outruns them. The world shader supplies the shared cloud and hash functions.
import { TURNED, WORKED } from './geometry.ts';

export const MATERIALS = /* wgsl */ `
// Match operations/front.weatherAt, including the transverse fold at the sampled time.
fn weatherAt(xz:vec2f,phase:f32)->f32{
  let crosswind=dot(xz,vec2f(-frame.wave.y,frame.wave.x))*.0083;
  let angle=phase-dot(xz,frame.wave.xy)*.0035+.19*sin(crosswind+phase*.5);
  let q=.5+.5*sin(angle);
  return .16*q+.84*smoothstep(.29,.76,q);
}
fn stormAt(locationXZ:vec2f)->f32{
  if(frame.holdWeather>.5){return frame.front;}
  return weatherAt(locationXZ,frame.wave.z);
}

// Look back along the weather field at this pixel. A receiver retains a film only where
// rain has passed, including the period it spent behind the camera. No history texture.
fn filmAt(xz:vec2f,front:f32,dist:f32)->f32{
  if(frame.climate!=1. || (mode!=0 && mode!=1)){return front;}
  if(frame.holdWeather>.5){return max(front,frame.residue);}
  if(frame.visualTier<.5 || front>=.81 || dist>=140.){return front;}
  var film=max(front,weatherAt(xz,frame.wave.z-.495)-.19);
  if(frame.visualTier>1.5 && film<.53){
    film=max(film,weatherAt(xz,frame.wave.z-1.21)-.47);
  }
  return mix(film,front,smoothstep(62.,140.,dist));
}

// When the rain stops the channels remain dark but no longer carry moving beads.
// Detail dies away with projected width. All the broad patches use existing samples.
fn patinaAt(lit:vec3f,world:vec3f,normal:vec3f,level:f32,span:f32,stain:f32,grit:f32,along:f32,
            wet:f32,metal:bool,concrete:bool,glass:bool,ground:bool,pool:f32,front:f32)->vec3f{
  if(frame.visualTier<.5 || span>=.32){return lit;}
  var col=lit;
  let near=1.-smoothstep(.085,.32,span);
  let fine=1.-smoothstep(.008,.041,span);
  let grains=patinaOf();
  let levelTop=smoothstep(.52,.94,level);
  if(frame.climate==1. && wet>.11){
    let damp=smoothstep(.11,.81,wet);
    if(ground){
      // Saturated silt gathers around the existing drainage pockets, leaving higher rock exposed.
      let silt=smoothstep(.32,.78,pool+.29*stain+.14*grit)*damp*levelTop*near;
      let clay=col*mix(vec3f(.78,.71,.6),vec3f(.89,.53,.35),grains.y);
      col=mix(col,clay,silt);
    }else if(level<.72 && fine>0.){
      let wall=(1.-smoothstep(.28,.72,level))*damp*fine;
      let alongFace=along*5.9+grit*.6;
      let seed=hash(vec2f(floor(alongFace),11.2));
      let channel=abs(fract(alongFace)-(.22+.56*seed));
      let thread=1.-smoothstep(.009,.042+3.*span,channel);
      let flow=wall*thread*smoothstep(.42,.79,stain+.26*seed);
      let rim=1.-saturate(abs(dot(normal,normalize(frame.eye-world))));
      var bead=0.;
      if(frame.visualTier>1.5 && front>.11 && frame.steadyLeaves<.5){
        let slide=fract(world.y*1.9+frame.skyTime*(.74+seed)+seed);
        bead=(1.-smoothstep(.01,.12,abs(slide-.5)))*smoothstep(.11,.82,front);
      }
      let gloss=select(.12,.23,metal || glass)+.18*rim+.42*bead;
      let shine=mix(frame.zenith,frame.haze,.52+.46*rim);
      col=mix(col*(1.-flow*select(.15,.34,concrete)),shine,flow*gloss);
    }
  }
  if(grains.x>.3 && world.y<4. && frame.water.r<.75){
    let tide=abs(world.y-.86+.43*(grit-.5));
    let salt=(1.-smoothstep(.045,.39,tide))*smoothstep(.35,.74,stain);
    let crust=mix(vec3f(.91,.88,.8),vec3f(.77,.49,.4),grains.y);
    col=mix(col,crust,salt*near*grains.x*.56);
  }
  if(frame.climate==2. || frame.climate==5.){
    // Wind-facing ice grows first on rough faces. Shard worlds catch coloured facets
    // in pockets, picking up a glint only when a facet turns toward the sun.
    let ice=frame.climate==2.;
    let exposed=select(levelTop,max(levelTop,.57*abs(dot(normal.xz,frame.wave.xy))),ice);
    let layer=smoothstep(.66,1.03,.6*stain+.4*grit+.32*front+.18*pool)*near*grains.z*exposed;
    let tint=select(frame.haze,vec3f(.79,.89,.97),ice);
    col=mix(col,tint,layer*select(.33,.57,ice));
    if(frame.visualTier>1.5 && layer>.025 && fine>0.){
      let reflected=reflect(normalize(world-frame.eye),normal);
      let catchLight=smoothstep(.72,.98,dot(reflected,fieldSun()));
      let point=hash(floor(vec2f(world.x+world.z,world.y+world.z)*29.));
      col+=tint*layer*catchLight*smoothstep(.8,.99,point)*fine*.42;
    }
  }
  return col;
}

// Beds tilt with the actual uplift. The planet determines joint spacing and fracture type.
// Rock codes follow the table in operations/biosphere.ts. The same two weather samples feed soil and stone.
fn landAt(world:vec3f,normal:vec3f,lit:vec3f,slope:f32,span:f32,stain:f32,grit:f32,pool:f32)->vec3f{
  var col=lit;
  let code=groundCode();
  let kind=(code>>14u)&7u;
  let rock=smoothstep(.16,.62,slope);
  if(rock>0. && span<2.2){
    let plane=frame.bedding;
    let gradient=select(frame.vault.yz,plane.xy,plane.z>0.);
    let crossBed=gradient/max(.001,length(gradient));
    let axis=vec2f(crossBed.y,-crossBed.x);
    // Keep the small laminae in phase with the CPU's parent beds (rockRelief.fabric).
    let oldSpacing=max(1.,f32(code&255u)*.0625);
    let layersPerBed=max(1.,round(1./max(.001,plane.z*oldSpacing)));
    let spacing=select(oldSpacing,1./max(.001,plane.z*layersPerBed),plane.z>0.);
    let fault=cloud(world.xz*.026);
    let bend=select(0.,8.*sin(dot(world.xz,axis)*.009+plane.w)+plane.w,plane.z>0.);
    let lie=(world.y+dot(gradient,world.xz)+bend)/spacing+.48*fault;
    let folded=kind==6u;
    let fold=lie+select(.12,.42,folded)*sin(dot(world.xz,axis)*.081+fault*2.)+.06*stain;
    let bed=floor(fold); let rise=fract(fold);
    let column=kind==3u;
    let lithic=kind==0u || kind==5u;
    let wide=select(.078,.29,column)+.032*fault;
    let cut=select(bed*3.7,.031*fold,column);
    let at=vec2f(dot(world.xz,axis),dot(world.xz,crossBed))*vec2f(wide,wide*.79)+cut+.16*stain;
    let cell=floor(at); let gap=abs(fract(at+.5)-.5);
    let block=hash(cell+select(bed,0.,column)*vec2f(7.1,3.3))-.5;
    let turn=abs(vec2f(dot(normal.xz,axis),dot(normal.xz,crossBed)));
    let line=(1.-smoothstep(vec2f(0.),vec2f(.015+span*wide),gap))*(1.-smoothstep(vec2f(.6),vec2f(.94),turn));
    let near=1.-smoothstep(.17,.65,span); let mid=1.-smoothstep(.7,2.2,span);
    let heavy=select(.91,.36,column||lithic);
    let under=1.-smoothstep(.0,.06+span/spacing,rise);
    let brow=smoothstep(.84-span/spacing,.96,rise);
    let change=hash(vec2f(bed,2.7))-.5;
    let lamina=fract(fold*select(4.,8.,kind==1u)+.16*grit);
    let streak=(1.-smoothstep(.012,.18,lamina))*near;
    let blockShade=select(.21,.38,lithic||column)*block;
    let layers=heavy*(.26*change-.27*under+.116*brow);
    let chips=select(.14,.27,lithic)*(grit-.5)-.29*max(line.x,line.y);
    col*=1.+rock*(mid*(layers+blockShade)+near*chips);
    if(kind==4u || kind==1u){col*=1.-rock*streak*vec3f(.138,.16,.177);}
    if(kind==2u){col+=rock*streak*vec3f(.083,.077,.061);}
    if(folded || kind==5u){col+=rock*streak*vec3f(.096,.088,.115)*smoothstep(.25,.69,stain);}
  }
  let soil=1.-rock;
  if(soil>0. && span<3.6){
    let soft=.018+span*.21;
    let broad=stain*.59+cloud(world.xz*.79+vec2f(17.,5.))*.41;
    let plot=smoothstep(.5-soft,.5+soft,broad)-.5;
    col*=1.+soil*(.125*plot*(1.-smoothstep(1.2,3.6,span))-.114*pool);
    if(span<.46){
      let mottled=cloud(world.xz*2.3);
      let dabs=smoothstep(.6-soft*2.4,.6+soft*2.4,mottled*.66+grit*.34);
      col*=1.+soil*.16*(dabs-.3)*(1.-smoothstep(.16,.46,span));
      if(span<.1){
        let fine=cloud(world.xz*7.9+vec2f(31.,7.));
        let near=1.-smoothstep(.026,.1,span);
        let stones=smoothstep(.82,.92,fine)*near;
        col=mix(col,col*1.23+.029,stones*soil);
        let damp=f32((code>>8u)&63u)/63.;
        let moss=smoothstep(.63,.94,broad+.24*pool+.19*mottled)*damp*soil;
        let veins=abs(.54*grit+.37*mottled+.09*fine-.48);
        let root=1.-smoothstep(.004,.028+.13*span,veins);
        let soilGreen=vec3f(.66,.93,.64)*col+vec3f(.022,.056,.01)*fine;
        col=mix(col,soilGreen,moss*near);
        col=mix(col,col*vec3f(.89,.61,.46)+.018,root*moss*near*.87);
      }
    }
  }
  return col;
}
// A cold joint where one lift of concrete met the next. Use the existing streak field for
// leaching and cracks, with no further noise samples. Keep the layers level on adjoining faces.
fn pouredAt(lit:vec3f,world:vec3f,up:f32,grit:f32,stain:f32,span:f32,uv:vec2f,cell:f32)->vec3f{
  let vertical=1.-smoothstep(.3,.85,up);
  let near=1.-smoothstep(.036,.2,span);
  let lift=fract(world.y*.72+.012*grit);
  let joint=(1.-smoothstep(.003,.017+.36*span,min(lift,1.-lift)))*near*vertical;
  let leak=smoothstep(.54,.82,stain)*(1.-lift)*vertical;
  let pore=smoothstep(.68,.83,grit);
  let fracture=(1.-smoothstep(.002,.012+.17*span,abs(stain-.43)))*smoothstep(.5,.73,grit)*near;
  var col=lit*(1.02-.23*joint-.26*fracture-.19*near*pore)-vec3f(.027,.039,.046)*leak;
  // A cast box also carries the distance to its actual edges. Non-box pours still have
  // their lift joints. A broken lip exposes coarse chips of lighter aggregate inside.
  if(frame.visualTier>.5 && span<.071){
    var lip=max(fracture,joint);
    if(cell>0.){
      let size=exp2(vec2f(f32(u32(cell)&2047u),f32(u32(cell)>>11u))/${WORKED.steps}.)*.01;
      let part=vec2f((uv.x-6.)*4.,uv.y);
      let gap=min(part,1.-part)*size;
      let depth=min(gap.x,gap.y);
      let width=clamp(min(size.x,size.y)*.18,.01,.082)*(.42+grit);
      lip=max(lip,1.-smoothstep(.008,width+.008+span,depth));
    }
    if(lip>.01){
      let bed=vec2f(world.x+.72*world.z,world.y+.54*world.z);
      let rough=hash(floor(bed*12.));
      let spall=smoothstep(.46,.72,stain+.27*grit+.31*(rough-.5))*lip;
      let nearChip=1.-smoothstep(.019,.071,span);
      col*=1.-spall*nearChip*.42;
      if(frame.visualTier>1.5 && span<.024){
        let chip=hash(floor(bed*37.+.21*rough));
        let exposed=vec3f(.84,.77,.65)*(.4+.45*chip);
        let stone=spall*smoothstep(.5,.86,chip)*(1.-smoothstep(.006,.024,span));
        col=mix(col,exposed,stone*.84);
      }
    }
  }
  return col;
}
// Webbing stays matte at grazing angles. A moulded case has a broad reflected edge.
// Use a metre grid and fade the warp and weft before their pitches become smaller than a pixel.
fn gearAt(lit:vec3f,world:vec3f,normal:vec3f,eye:vec3f,grit:f32,span:f32,cloth:bool)->vec3f{
  if(cloth){
    let close=1.-smoothstep(.004,.012,span);
    if(close<=0.){return lit;}
    let threads=fract(vec2f(world.x+world.z,world.y+world.z)*vec2f(34.,41.));
    let rib=step(.5,threads.x)-step(.5,threads.y);
    return lit*(1.+close*(.067*rib+.09*(grit-.5)));
  }
  let grazing=1.-saturate(abs(dot(normal,normalize(eye-world))));
  return lit*(.96+.08*grit)+vec3f(.061,.077,.091)*grazing*grazing;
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
  if(span<1.2 && least>.62 && max(size.x,size.y)>1.7){
    var count=max(vec2f(1.),floor(size/1.7+.5)); var plate=size/count;
    if(turned){count.x=99.; plate.x=${TURNED.plate};}
    let cell=min(floor(at/plate),count-1.); let on=at-cell*plate; let rim=min(on,plate-on);
    let inner=select(vec2f(0.),vec2f(1.),count>vec2f(1.))*step(plate*.5,gap);
    let seam=(1.-smoothstep(vec2f(.008),vec2f(.016+soft),rim))*inner*(1.-smoothstep(.02,.07,span));
    let bolt=(1.-smoothstep(.013,.019+soft,length(rim-.075)))*(1.-smoothstep(.007,.02,span));
    let plateSeed=hash(cell+sides*.37);
    col*=1.+.09*(plateSeed-.5)*(1.-smoothstep(.3,1.2,span));
    col*=(1.-.3*max(seam.x,seam.y))*(1.+.2*bolt);
    if(frame.visualTier>.5 && span<.074){
      let grains=patinaOf();
      // A crescent at the fastening, a broken orange seam and a narrow trail below
      // the upper row. The trail follows gravity on upright plates only.
      let radius=length(rim-.075);
      let ring=smoothstep(.011,.021,radius)*(1.-smoothstep(.024,.058+soft,radius));
      let join=inner*(1.-smoothstep(vec2f(.01),vec2f(.047+soft),rim));
      let fall=plate.y-on.y-.075;
      let streak=select(0.,(1.-smoothstep(.004,.028+soft,abs(rim.x-.075)))*
        smoothstep(-.01,.05,fall)*(1.-smoothstep(.07,.57*plateSeed+.1,fall)),upright && !lying);
      let rust=max(ring,max(streak,max(join.x,join.y)))*(.27+.73*plateSeed);
      let hue=mix(vec3f(.43,.29,.13),vec3f(.65,.21,.07),grains.y);
      let stain=rust*(.5+.37*grains.y+.13*grains.x)*(1.-smoothstep(.019,.074,span));
      col=mix(col,hue*clamp(dot(col,vec3f(.66)),.34,1.),stain);
    }
  }
  let close=1.-smoothstep(.012,.05,span);
  if(close>0.){
    // Chips stop at the paint line. Oxide bleeds down from the damaged lip while bare
    // brushed metal catches a narrow cool highlight along the tool marks.
    let cut=cloud(at*vec2f(3.8,30.)+sides);
    let grain=cloud(at*8.+sides*1.7)*.62+cut*.38;
    let worn=smoothstep(.66,.74,grain+.3*exp(-min(gap.x,gap.y)/(wide*1.4))-.07)*close;
    let nick=smoothstep(.69,.81,cut)*close;
    let oxide=smoothstep(.49,.63,grain)*worn*(1.-nick);
    let steel=vec3f(.92,.98,1.04)*(dot(col,vec3f(.34))+.076);
    col=mix(col,steel,.6*worn)+vec3f(.068,.075,.08)*nick;
    col*=1.-vec3f(.04,.26,.39)*oxide;
  }
  if(upright && !lying && size.y>.35){col*=1.-.2*exp(-at.y*2.6)*(1.-smoothstep(.4,1.5,span));}
  else if(!upright && up<0.){col*=.9;}
  return col;
}
`;
