// Claret 2x prism. Hard octagonal ocular, scalloped collar, offset windage cap.
// The low bridge fits between the vanes, the wide ocular sits behind them.
float garnet(vec2 q){vec2 a=abs(q);return max(max(a.x,a.y),(a.x+a.y)*.7071068);}
float cuff(float r,float ri,float ro,float z,float a,float b,float bevel){
  float w=max(ri-r,r-ro),h=max(a-z,z-b);
  return max(max(w,h),(w+h+bevel)*.7071068);
}
vec2 solid(vec3 p){
  vec3 q=p-vec3(0.,.072,0.);
  float z=p.z,x=abs(p.x),r=garnet(q.xy),roundR=length(q.xy);
  vec2 d=part(cuff(r,.020,.0255,z,-.014,.009,.0013),RUBBER);
  // Steel outer locking ring and four separated ruby inlays on the bevel.
  d=near(d,part(cuff(r,.0225,.0252,z,-.0147,-.012,.0005),STEEL));
  float stripe=max(cuff(r,.0209,.0221,z,-.0147,-.013,.00025),.005-min(x,abs(q.y)));
  d=near(d,part(stripe,COPPER));
  d=near(d,part(cuff(r,.0188,.021,z,-.010,-.003,.0006),STEEL));
  d=near(d,part(cuff(r,.022,.026,z,-.003,.004,.001),PLATE));
  d=near(d,part(cuff(r,.014,.023,z,.006,.032,.002),PLATE));
  d=near(d,part(cuff(r,.017,.024,z,.012,.019,.001),COPPER));
  // Under the glass there is a dark, shielded optical channel.
  d=near(d,part(max(r-.0195,abs(z+.007)-.001),GLASS));
  d=near(d,part(cuff(r,.012,.0185,z,.024,.122,.002),STEEL));
  d=near(d,part(cuff(r,.011,.020,z,.035,.083,.0015),PLATE));
  d=near(d,part(cuff(r,.012,.0208,z,.095,.103,.0009),STEEL));
  d=near(d,part(cuff(r,.012,.0205,z,.103,.112,.0007),COPPER));
  d=near(d,part(cuff(r,.013,.022,z,.111,.154,.002),PLATE));
  d=near(d,part(cuff(r,.017,.0225,z,.137,.144,.0008),STEEL));
  d=near(d,part(max(r-.018,abs(z-.147)-.001),GLASS));
  // Two channels down the length of the casing. A separate clamp and heel.
  vec3 side=vec3(x,q.y,z);
  d=near(d,part(slab(side,.019,.0215,-.004,.004,.038,.079,.001),RUBBER));
  d=near(d,part(slab(side,.021,.022,-.001,.001,.045,.071,.0003),COPPER));
  d=near(d,part(slab(p,-.013,.013,.030,.057,.003,.115,.002),PLATE));
  d=near(d,part(slab(p,-.017,.017,.029,.038,-.005,.116,.0012),STEEL));
  d=near(d,part(slab(p,-.0175,.0175,.032,.034,-.0056,.115,.0005),RUBBER));
  d=near(d,part(slab(p,-.008,.008,.040,.046,.001,.004,.0008),RUBBER));
  d=near(d,part(slab(p,-.006,.006,.042,.044,.0005,.003,.0003),COPPER));
  vec3 lock=vec3(x-.013,p.y-.035,p.z);
  d=near(d,part(rodz(lock,.0034,-.0065,-.004),RUBBER));
  d=near(d,part(hexz(lock,.0021,-.007,-.005),STEEL));
  vec3 cap=q-vec3(0.,0.,.060);
  d=near(d,part(rody(cap,.011,.018,.024),STEEL));
  d=near(d,part(rody(cap,.010,.024,.0255),COPPER));
  d=near(d,part(rody(cap,.011,.0255,.029),PLATE));
  d=near(d,part(rodx(cap,.010,-.026,-.018),STEEL));
  d=near(d,part(rodx(cap,.0085,-.029,-.026),RUBBER));
  d=near(d,part(rodx(cap,.005,-.0295,-.028),COPPER));
  return d;
}
