// The compact inspection model and the foreshortened FPS model share the same
// section and seam positions. The mouth sits at z 1.030 in the firing rig.
#ifdef SIDE
const float sanguineCanEnd=.970;
#else
const float sanguineCanEnd=1.260;
#endif
float sanguineCan(vec3 p,float r,float a,float b){
  vec2 q=abs(p.xy);
  float oct=max(max(q.x,q.y),.70710678*(q.x+q.y));
  return max(oct-r,max(a-p.z,p.z-b));
}
vec2 solid(vec3 p){
  const float a=.744,b=sanguineCanEnd,L=b-a;
  float bound=max(length(p.xy)-.035,max(.715-p.z,p.z-b));
  if(bound>.003)return part(bound,STEEL);
  // The locking cup slips over the stock nose. A narrow crimson seam behind
  // the first plate follows six light segments on the back of the collar.
  vec2 d=part(rodz(p,.030,.715,a+.016*L),STEEL);
  d=near(d,part(rodz(p,.031,.729,a),RUBBER));
  d=near(d,part(sanguineCan(p,.0295,a,a+.070*L),STEEL));
  d=near(d,part(sanguineCan(p,.027,a+.066*L,a+.135*L),COPPER));
  vec2 u=abs(p.xy);
  float spoke=min(u.x,abs(.5*u.x-.8660254*u.y));
  d=near(d,part(max(ringz(p,.0298,.0013,.726,.731),.003-spoke),COPPER));
  // Eight flat faces, four raised cooling fins and fluted side plates.
  float shroud=sanguineCan(p,.0248,a+.13*L,b-.058*L);
  float groove=slab(vec3(u,p.z),.022,.028,-.001,.005,a+.19*L,b-.115*L,.002);
  d=near(d,part(max(shroud,-groove),PLATE));
  d=near(d,part(sanguineCan(p,.0229,a+.128*L,b-.05*L),RUBBER));
  for(int i=0;i<4;i++){
    float t=a+(.225+float(i)*.201)*L;
    d=near(d,part(sanguineCan(p,.028,t-.024*L,t+.056*L),RUBBER));
    d=near(d,part(sanguineCan(p,.030,t,t+.030*L),STEEL));
  }
#ifndef SIDE
  // A narrow power trace on each diagonal flank between the hoops.
  float trace=(u.x+u.y)*.7071;
  float seam=max(abs(trace-.025)-.00095,abs((u.x-u.y)*.7071)-.005);
  d=near(d,part(max(seam,abs(p.z-(a+.503*L))-.178*L),COPPER));
#endif
  // Paired spines bridge the fins along each side.
  vec3 side=vec3(u,p.z);
  d=near(d,part(slab(side,.024,.031,.005,.011,a+.16*L,b-.085*L,.001),PLATE));
  d=near(d,part(slab(side,.030,.032,.006,.010,a+.26*L,a+.36*L,.001),COPPER));
  // Sunken emitter with a black gasket, steel lip and a luminous iris.
  d=near(d,part(ringz(p,.017,.009,b-.065*L,b),STEEL));
  d=near(d,part(ringz(p,.014,.005,b-.005,b+.0),RUBBER));
  d=near(d,part(ringz(p,.006,.0024,b-.050*L,b-.005),COPPER));
  return near(d,part(rodz(p,.004,b-.052*L,b-.006),BEAD));
}
