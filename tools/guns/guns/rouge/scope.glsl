// Ruby 2.25×. The faceted sleeve, instrument block and ocular are three
// separate housings. The glass is recessed behind the hard lip at each end.
vec2 full(vec3 p){
 vec3 q=p-vec3(0.,.114,0.);
 vec3 side=vec3(abs(q.x),q.yz);
 float r=length(q.xy);
 vec2 d=part(rodz(q,.023,-.042,.320),RUBBER);
 if(p.z<.087){
  // Grooved, rubberised eyecup, stepped rings and an etched focus collar.
  d=near(d,part(ringz(q,.030,.003,-.100,-.032),RUBBER));
  float knurl=abs(cell(atan(q.y,q.x),.19634954));
  d=near(d,part(max(ringz(q,.033,.0015,-.096,-.045),.032*(.038-knurl)),RUBBER));
  d=near(d,part(ringz(q,.027,.00175,-.096,-.086),STEEL));
  d=near(d,part(ringz(q,.025,.0011,-.091,-.087),COPPER));
  d=near(d,part(rodz(q,.026,-.087,-.080),GLASS));
  d=near(d,part(rodz(q,.034,-.049,-.036),STEEL));
  d=near(d,part(rodz(q,.031,-.039,.034),RUBBER));
  d=near(d,part(rodz(q,.032,-.030,-.006),STEEL));
  d=near(d,part(max(ringz(q,.032,.0008,-.016,-.009),.032*(knurl-.026)),RUBBER));
  d=near(d,part(rodz(q,.032,.004,.025),PLATE));
  d=near(d,part(rodz(q,.032,.028,.033),COPPER));
 }
 if(p.z>-.044&&p.z<.285){
  // Two narrow clamps on the rail with through pins below the instrument.
  vec3 foot=p-vec3(0.,0.,p.z<.108?.018:.194);
  d=near(d,part(slab(foot,-.023,.023,.044,.054,-.028,.028,.002),STEEL));
  d=near(d,part(slab(foot,-.016,.016,.050,.081,-.016,.016,.002),PLATE));
  d=near(d,part(slab(foot,-.020,.020,.065,.074,-.022,.022,.001),RUBBER));
  vec3 pin=vec3(abs(foot.x),foot.y-.053,foot.z);
  d=near(d,part(rodx(pin,.006,.014,.024),RUBBER));
  d=near(d,part(hexz(pin.zyx,.004,.023,.026),STEEL));
  // Bridge on top of the rings and bevelled control block.
  d=near(d,part(slab(p,-.018,.018,.068,.091,.002,.221,.003),STEEL));
  float casing=slab(q,-.036,.036,-.040,.041,.035,.228,.004);
  casing=max(casing,(side.x+abs(q.y)-.065)*.7071);
  d=near(d,part(casing,PLATE));
  d=near(d,part(slab(side,.035,.037,-.028,.029,.042,.222,.001),PLATE));
  vec3 studs=vec3(side.x,abs(q.y)-.023,p.z-(p.z<.12?.052:.211));
  d=near(d,part(rodx(studs,.004,.036,.038),STEEL));
  d=near(d,part(hexz(studs.zyx,.0017,.0379,.0382),RUBBER));
  // Sealed adjustment drum and side dial, visible on both faces.
  vec3 drum=q-vec3(0.,0.,.083);
  d=near(d,part(rody(drum,.021,.037,.044),RUBBER));
  d=near(d,part(rody(drum,.016,.042,.056),STEEL));
  d=near(d,part(rody(drum,.017,.046,.054),RUBBER));
  d=near(d,part(slab(drum,-.0015,.0015,.048,.055,-.018,-.015,.0005),COPPER));
  d=near(d,part(rody(q-vec3(0.,0.,.136),.011,.040,.044),STEEL));
  vec3 dial=side-vec3(0.,0.,.063);
  d=near(d,part(rodx(dial,.016,.036,.042),RUBBER));
  d=near(d,part(rodx(dial,.014,.039,.050),STEEL));
  d=near(d,part(rodx(dial,.012,.047,.053),RUBBER));
  d=near(d,part(slab(side,.037,.038,-.002,.002,.087,.113,.0005),STEEL));
  d=near(d,part(slab(side,.037,.039,-.002,.002,.087,.094,.0004),COPPER));
 }
 if(q.z>.20){
  d=near(d,part(rodz(q,.030,.227,.283),RUBBER));
  d=near(d,part(rodz(q,.031,.249,.268),STEEL));
  d=near(d,part(rodz(q,.0315,.263,.267),COPPER));
  // Enlarged objective bell, a dark underside and a broken octagonal hood.
  float flare=clamp((q.z-.273)/.096,0.,1.);
  float width=.030+flare*.024;
  float bell=max(max(side.x-width,abs(q.y)-width),(side.x+abs(q.y)-width*1.58)*.7071);
  bell=max(bell*.94,max(.272-q.z,q.z-.527));
  float cavity=max(.494-q.z,r-.046);
  d=near(d,part(max(bell,-cavity),q.y<-.014?RUBBER:PLATE));
  d=near(d,part(ringz(q,.046,.003,.492,.536),RUBBER));
  d=near(d,part(ringz(q,.045,.002,.531,.540),STEEL));
  d=near(d,part(ringz(q,.042,.002,.501,.529),RUBBER));
  d=near(d,part(ringz(q,.040,.001,.505,.509),COPPER));
  d=near(d,part(rodz(q,.041,.497,.504),GLASS));
  vec3 rivet=side-vec3(0.,-.006,p.z<.452?.389:.507);
  d=near(d,part(rodx(rivet,.004,.052,.055),STEEL));
  d=near(d,part(hexz(rivet.zyx,.002,.054,.056),RUBBER));
  d=near(d,part(slab(side,.053,.055,-.022,-.017,.376,.514,.0008),STEEL));
 }
 return d;
}
// Made smaller about the foot of its clamps, so that it still sits on the rail.
const float SIZE=.7;
const vec3 FOOT=vec3(0.,.047,0.);
vec2 solid(vec3 p){vec2 d=full((p-FOOT)/SIZE+FOOT);return vec2(d.x*SIZE,d.y);}
