// The beam begins on the exposed front face at KIT.grip[2].lens. A narrow
// status window is readable on the rear cap without suggesting a second lens.
vec2 solid(vec3 p){
  vec3 q=p-vec3(-.0278,.021,0.);
  float bound=max(length(q.xy-vec2(.003,.009))-.042,max(.200-p.z,p.z-.310));
  if(bound>.003)return part(bound,STEEL);
  // Short saddle secured to the left barrel collar.
  vec2 d=part(slab(q,.005,.021,-.008,.005,.236,.269,.0015),STEEL);
  d=near(d,part(slab(q,.012,.0215,-.009,-.002,.234,.272,.0013),RUBBER));
  float hood=slab(q,-.014,.011,-.012,.013,.208,.289,.0016);
  hood=max(hood,(abs(q.x+.0015)+abs(q.y-.0005)-.019)*.7071);
  d=near(d,part(hood,PLATE));
  d=near(d,part(slab(q,-.0148,-.013,-.005,.006,.216,.281,.0007),RUBBER));
  d=near(d,part(slab(q,-.015,-.0142,.0005,.0045,.219,.237,.0004),COPPER));
  // A raised switch cap is visible across the top of the heat shield.
  d=near(d,part(slab(q,-.011,.011,.009,.034,.216,.283,.003),STEEL));
  d=near(d,part(slab(q,-.012,.012,.027,.038,.222,.277,.0015),RUBBER));
  d=near(d,part(slab(q,-.0125,.0125,.028,.036,.228,.271,.0005),COPPER));
  d=near(d,part(slab(q,-.008,.008,.037,.040,.229,.270,.0007),PLATE));
  vec3 bolt=q-vec3(0.,0.,.256);
  d=near(d,part(rodx(bolt,.0055,-.0152,-.014),STEEL));
  d=near(d,part(hexz(bolt.zyx,.0026,-.0158,-.015),RUBBER));
  // Dark flat rear, one short red operating light in a recessed panel.
  d=near(d,part(rodz(q,.0116,.204,.211),STEEL));
  d=near(d,part(rodz(q,.0099,.202,.205),RUBBER));
  d=near(d,part(slab(q,-.007,.007,-.0028,.0028,.201,.203,.0006),COPPER));
  d=near(d,part(slab(q,-.004,.004,-.0012,.0012,.200,.2015,.0004),BEAD));
  // Fine serrated ring around the front glass.
  d=near(d,part(rodz(q,.011,.284,.302),RUBBER));
  d=near(d,part(rodz(q,.0127,.288,.294),COPPER));
  d=near(d,part(rodz(q,.013,.294,.306),STEEL));
  d=near(d,part(ringz(q,.010,.0025,.305,.310),PLATE));
  d=near(d,part(rodz(q,.0076,.305,.309),COPPER));
  return near(d,part(rodz(q,.005,.307,.310),BEAD));
}
