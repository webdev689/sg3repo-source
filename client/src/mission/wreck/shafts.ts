// Local coordinates of the broken louvres, also used by brokenVent in damage.ts.
// A player on the ship can see just one translated bay at a time. The drill
// retains all seven in its short gallery. The cut in the Ossuary has no grille.
import { beams } from './layout.ts';

const louvres = beams.map(([s, z, x, y], i) => `if(slot==${i}){vent=vec4f(${s}.,${z},${x},${y});}`).join('else ');

export const SHAFTS = /* wgsl */ `
 // Select only the fixtures in reach of this eye, including when looking
 // into a room through its doorway. The ray ends on the closest opaque face.
 var firstSlot=0;
 var endSlot=0;
 var bayZ=0.;
 if(drill){endSlot=7;}
 else if(eye.z>404.){endSlot=1;bayZ=430.;}
 else if(abs(eye.z-196.)<27.){firstSlot=2;endSlot=3;bayZ=220.;}
 else if(abs(eye.z-70.)<27.){firstSlot=3;endSlot=4;bayZ=110.;}
 else if(eye.z< -25.){firstSlot=4;endSlot=7;}
 else if(abs(eye.z-8.5)<26.){firstSlot=7;endSlot=8;}
 let drRay=world-eye;
 for(var slot=firstSlot;slot<endSlot;slot++){
   var vent=vec4f(1.,8.5,-13.5,8.4);
   ${louvres}
   vent.y+=bayZ;
   let torn=slot==7;
   let reach=select(4.,7.,torn);
   if(vent.y<min(world.z,eye.z)-reach || vent.y>max(world.z,eye.z)+reach || abs(eye.z-vent.y)>23.){continue;}
   let size=select(1.,1.64,slot==5||slot==6);
   let top=vent.w-.21*size;
   let deck=select(0.,3.15,torn);
   let slope=select(vec2f(.731,.115),vec2f(.52,-.18),torn);
   let width=select(vec2f(size),vec2f(3.5,5.7),torn);
   let start=(vec2f(vent.x*eye.x-vent.z,eye.z-vent.y)+slope*(top-eye.y))/width;
   let along=(vec2f(vent.x*drRay.x,drRay.z)-slope*drRay.y)/width;
   let scaleSq=max(.0001,dot(along,along));
   let closest=clamp(-dot(start,along)/scaleSq,0.,1.);
   let radial=start+along*closest;
   let foot=start+along;
   let drop=(top-eye.y-closest*drRay.y)/(top-deck);
   let spread=select(.80+.40*saturate(drop),1.,torn);
   if(dot(radial,radial)>2.9){continue;}
   let hue=select(select(vec3f(.62,.86,1.),vec3f(1.,.75,.46),slot==2||slot==4),vec3f(1.,.85,.60),torn);
   let fade=1.-smoothstep(17.,23.,abs(eye.z-vent.y));
   // Project the very same openings onto suspended dust and the receiver.
   // Six shutters at .28 m pitch, with a split across the two centre blades.
   // In the torn roof the two hoist beams at 11.64 m interrupt the sky.
   let across=vec2f(radial.y,foot.y);
   var bars=smoothstep(vec2f(.12),vec2f(.39),abs(fract(across/.28)-.5));
   bars=max(bars,1.-smoothstep(vec2f(.04),vec2f(.24),abs(across)));
   if(torn){
     let z=across*width.y+vent.y+slope.y*(11.64-top);
     bars=smoothstep(vec2f(.11),vec2f(.39),min(abs(z-6.13),abs(z-11.83)));
   }
   let soft=smoothstep(.017,.095,span/size);
   let atEye=1.-smoothstep(.5,1.02,length(radial)/spread);
   let ends=vec2f(-dot(start,along),dot(foot,along))*inverseSqrt(scaleSq);
   let segment=smoothstep(-.72,.66,ends.x)*smoothstep(-.72,.66,ends.y);
   let volume=atEye*segment*smoothstep(-.04,.055,drop)*(1.-smoothstep(.94,1.12,drop));
   let band=mix(bars.x,.6,soft*closest);
   col+=hue*fade*volume*(1.-.61*saturate(drop))*(.054+band*.169);
   if(world.y<top && world.y>deck-.08){
     let pool=(1.-smoothstep(.44,1.34,length(foot)))*fade;
     if(mode==2){
       // A moving silhouette catches the same colour but no stationary grille pattern.
       col+=hue*pool*(.32*col+.058);
     }else{
       let light=mix(bars.y,.59,soft);
       let facing=saturate(dot(toEye,vec3f(slope.x*vent.x,1.,slope.y)));
       let edge=1.-saturate(dot(toEye,-drRay)/max(dist,.01));
       let bounce=pool*(.037+light*(.036+.19*facing));
       col+=hue*(bounce*(.39+col*.88)+edge*edge*pool*light*.092);
     }
   }
 }
`;
