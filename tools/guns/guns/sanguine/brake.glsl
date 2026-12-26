// Two heavy split plates around a recessed, incandescent throat. The FPS
// version ends exactly at the two lateral flare origins after mounting.
#ifdef SIDE
const float sanguineBrakeEnd=.865;
#else
const float sanguineBrakeEnd=1.075;
#endif
vec2 solid(vec3 p){
  const float a=.743,b=sanguineBrakeEnd,L=b-a;
  float bound=max(length(p.xy)-.039,max(.718-p.z,p.z-b));
  if(bound>.003)return part(bound,STEEL);
  vec2 d=part(rodz(p,.030,.718,a+.020*L),RUBBER);
  d=near(d,part(rodz(p,.031,.728,a),STEEL));
  d=near(d,part(rodz(p,.0155,a,b-.025*L),RUBBER));
  vec3 q=vec3(abs(p.x),abs(p.y),p.z);
  for(int i=0;i<2;i++){
    float hi=b-float(1-i)*.619*L,lo=hi-.37*L;
    // Steel leading edges step out of the darker housing. A deep transverse
    // slot cleaves each side into two jaws, exposing the central ring.
    float fin=slab(q,-.004,.033,-.004,.027,lo,hi,.002);
    fin=max(fin,(q.x+q.y-.050)*.7071);
    float slot=slab(q,.011,.038,-.003,.008,lo-.003,hi+.003,.002);
    fin=max(fin,-slot);
    fin=max(fin,.010-length(q.xy));
    d=near(d,part(fin,p.z>hi-.055*L||p.z<lo+.039*L?STEEL:PLATE));
#ifndef SIDE
    // One bright channel across each facet of the forward baffle.
    if(i==1){
      float stripe=max(abs((q.x+q.y-.050)*.7071)-.00115,abs((q.x-q.y-.006)*.7071)-.005);
      d=near(d,part(max(stripe,max(lo-p.z,p.z-hi)),COPPER));
    }
#endif
    float inset=slab(q,.032,.034,.011,.015,lo+.069*L,hi-.095*L,.0008);
    d=near(d,part(inset,RUBBER));
    if(i==0)d=near(d,part(rodz(p,.0164,hi+.016*L,hi+.221*L),COPPER));
  }
  d=near(d,part(ringz(p,.0128,.003,b-.046*L,b-.002),STEEL));
  d=near(d,part(ringz(p,.007,.0027,b-.033*L,b-.004),COPPER));
  return near(d,part(rodz(p,.0044,b-.031*L,b-.005),BEAD));
}
