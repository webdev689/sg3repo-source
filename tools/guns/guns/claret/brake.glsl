// Three slotted plates around a recessed, incandescent throat. The FPS
// version ends exactly at the two lateral flare origins after mounting.
#ifdef SIDE
const float claretBrakeEnd=.865;
#else
const float claretBrakeEnd=1.075;
#endif
vec2 solid(vec3 p){
  const float a=.743,b=claretBrakeEnd,L=b-a;
  float bound=max(length(p.xy)-.037,max(.718-p.z,p.z-b));
  if(bound>.003)return part(bound,STEEL);
  vec2 d=part(rodz(p,.030,.718,a+.020*L),RUBBER);
  d=near(d,part(rodz(p,.031,.728,a),STEEL));
  d=near(d,part(rodz(p,.0155,a,b-.025*L),RUBBER));
  vec3 q=vec3(abs(p.x),abs(p.y),p.z);
  for(int i=0;i<3;i++){
    float hi=b-float(2-i)*.387*L,lo=hi-.219*L;
    // Steel leading edges step out of the darker housing. A deep transverse
    // slot cleaves each side into two jaws, exposing the central ring.
    float fin=slab(q,-.004,.030,-.004,.025,lo,hi,.002);
    fin=max(fin,(q.x+q.y-.046)*.7071);
    float slot=slab(q,.010,.035,-.003,.006,lo-.003,hi+.003,.002);
    fin=max(fin,-slot);
    fin=max(fin,.010-length(q.xy));
    d=near(d,part(fin,p.z>hi-.055*L||p.z<lo+.039*L?STEEL:PLATE));
#ifndef SIDE
    // One bright channel across each facet of the centre baffle.
    if(i==1){
      float stripe=max(abs((q.x+q.y-.046)*.7071)-.00115,abs((q.x-q.y-.005)*.7071)-.005);
      d=near(d,part(max(stripe,max(lo-p.z,p.z-hi)),COPPER));
    }
#endif
    float inset=slab(q,.029,.031,.010,.014,lo+.056*L,hi-.067*L,.0008);
    d=near(d,part(inset,RUBBER));
    if(i<2)d=near(d,part(rodz(p,.0164,hi+.016*L,hi+.111*L),COPPER));
  }
  d=near(d,part(ringz(p,.0128,.003,b-.046*L,b-.002),STEEL));
  d=near(d,part(ringz(p,.007,.0027,b-.033*L,b-.004),COPPER));
  return near(d,part(rodz(p,.0044,b-.031*L,b-.005),BEAD));
}
