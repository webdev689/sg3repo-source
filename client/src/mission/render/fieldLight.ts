// The packing is shared with geologyFrame. Absent terrain keeps a neutral atmosphere.
export const AIR = /* wgsl */ `
fn groundCode()->u32{return u32(max(0.,-frame.vault.x));}
fn airGain(bit:u32)->f32{
  let code=groundCode();
  return select(1.,.7+.1*f32((code>>bit)&7u),code>1u);
}
// Salt, iron, faceted grains and airborne density. All four channels come from the
// same planetary mixture as the visible particles in operations/weather.ts.
fn patinaOf()->vec4f{
  let p=u32(max(0.,frame.patina));
  return vec4f(vec4u(p,p>>6u,p>>12u,p>>18u)&vec4u(63u))*(1./63.);
}
`;

// Displace only a plant's upper edge. Small leaves yield more than the tops of trees.
// The expanding shock is strongest at the annulus and drops immediately behind it.
export const BLAST_BEND = /* wgsl */ `
        var pushed=vec2f(0.);
        let ring=strikes.shock;
        if(ring.w>0.){
          let d=pos.xz-ring.xy; let r=max(.2,length(d));
          pushed+=d/r*ring.w*(1.-smoothstep(.18,1.4+ring.z*.13,abs(r-ring.z)));
        }
        if(groundCode()>=8388608u){
          let d=pos-frame.flashPoint;
          let r=max(.25,length(d));
          let q=saturate(1.-r/max(.5,frame.flashRange));
          pushed+=d.xz/r*q*q*min(1.45,frame.flashTint.r*1.8);
        }
        if(strikes.hullAt.w>0.){
          for(var i=0;i<3;i++){
            let b=strikes.blasts[i];
            if(b.w>0.){
              let d=pos-b.xyz; let r=max(.25,length(d));
              pushed+=d.xz/r*(1.-smoothstep(1.5,12.,r))*saturate(b.w);
            }
          }
        }
        let force=length(pushed);
        let blow=pushed/max(1.,force)*min(h,4.)*(.16+.62*flexible);
        world+=vec3f(blow.x,-.42*length(blow)*min(1.,force),blow.y);
`;

// A short shaft can cross the line of sight even if the receiver itself is in shadow.
// Only sample the air over nearby shaded surfaces. Never sample beyond the surface.
export const OPENINGS = /* wgsl */ `
       if(frame.visualTier>.5 && sun<.93 && dist<47. && dist>1. && !still && front<.9){
         let ray=world-eye;
         var litAir=skyGap(eye+ray*.78);
         if(frame.visualTier>1.5){litAir=mix(litAir,skyGap(eye+ray*.47),.37);}
         let path=smoothstep(1.,11.,dist)*(1.-smoothstep(28.,47.,dist));
         let shafts=litAir*path*(1.-shade*.73)*(1.-front)*(1.-sun);
         col+=sunlit*vec3f(.079,.074,.058)*shafts*airGain(17u);
       }
       if(frame.visualTier>.5 && (frame.climate==3. || frame.climate==4. || frame.climate==2.) && dist<56. && !still){
         let up=select(faceUp,1.,mode==1);
         if(up>.53 && front>.08){
           // Short drifts behind a wall or boulder. The sun map stores the height of the nearest blocker.
           let slip=world-vec3f(frame.wave.x,.0,frame.wave.y)*1.2+vec3f(0.,.28,0.);
           let lee=(1.-skyGap(slip))*smoothstep(.53,.93,up)*(1.-smoothstep(28.,56.,dist));
           let coat=select(haze*vec3f(.86,.78,.64),vec3f(.77,.84,.9),frame.climate==2.);
           col=mix(col,coat,front*lee*.24);
         }
       }
`;
