// Insurgent. One casting and five open windows along the sight rib.
// Shapes are shared by both cameras, the inspection bench and inventory.
uniform float ventLift;
const vec2 TANG[8]=vec2[8](
 vec2(-.058,-.010),vec2(-.027,.021),vec2(.019,.021),vec2(.037,-.015),
 vec2(.036,-.089),vec2(-.021,-.089),vec2(-.057,-.056),vec2(-.058,-.038));
const vec2 BIRD[8]=vec2[8](
 vec2(-.161,-.125),vec2(-.137,-.101),vec2(-.091,-.073),vec2(-.065,-.071),
 vec2(-.037,-.046),vec2(-.048,-.100),vec2(-.112,-.157),vec2(-.118,-.181));
const vec2 INSET[8]=vec2[8](
 vec2(-.146,-.124),vec2(-.130,-.108),vec2(-.093,-.085),vec2(-.072,-.086),
 vec2(-.064,-.103),vec2(-.103,-.137),vec2(-.121,-.161),vec2(-.141,-.143));
const vec2 SIDEWALL[8]=vec2[8](
 vec2(-.014,.022),vec2(-.003,.033),vec2(.489,.033),vec2(.505,.017),
 vec2(.505,-.034),vec2(.497,-.042),vec2(.001,-.042),vec2(-.014,-.036));
const vec2 RIB[8]=vec2[8](
 vec2(.061,.032),vec2(.088,.056),vec2(.099,.058),vec2(.467,.058),
 vec2(.481,.054),vec2(.481,.030),vec2(.137,.030),vec2(.061,.031));
float profile(vec3 q,vec2 polyline[8],float thick,float radius){
 vec2 w=vec2(poly(q.zy,polyline),q.x-thick)+radius;
 return min(max(w.x,w.y),0.)+length(max(w,0.))-radius;
}
vec2 stud(vec3 q,float z,float y,float x){
 vec3 pin=q-vec3(x,y,z);
 vec2 d=part(rodx(pin,.0063,-.004,.001),RUBBER);
 d=near(d,part(hexz(pin.zyx,.0046,0.,.0025),STEEL));
 return near(d,part(hexz(pin.zyx,.0019,.002,.0028),PLATE));
}
vec2 solid(vec3 p){
 vec3 q=vec3(abs(p.x),p.yz);
 // Exposed return tube under the slab-sided upper casing.
 vec3 lower=p+vec3(0.,.064,0.);
 vec2 d=part(rodz(lower,.020,.017,.509),RUBBER);
 d=near(d,part(slab(p,-.025,.025,-.061,-.034,.014,.485,.003),PLATE));
 d=near(d,part(slab(q,.019,.026,-.071,-.066,.166,.272,.002),STEEL));
 if(p.z<.067){
  d=near(d,part(profile(q,TANG,.031,.005),PLATE));
  d=near(d,part(profile(q,BIRD,.020,.007),STEEL));
  float pad=profile(q,INSET,.022,.004);
  float checkering=min(abs(cell(p.y+p.z,.009)),abs(cell(p.y-p.z,.009)));
  d=near(d,vec2(pad+clamp(.0009-checkering,0.,.00065),float(RUBBER)+(checkering<.001?DARK:0.)));
  d=near(d,part(bar(p,vec2(-.162,-.125),vec2(-.120,-.179),.004,.021),PLATE));
  d=near(d,part(ringz((p-vec3(0.,-.149,-.154)).zyx,.008,.003,-.005,.005),PLATE));
  d=near(d,stud(q,-.125,-.124,.022));
  // A recessed pivot and short dog-leg latch sit above the web of the hand.
  vec3 pivot=q-vec3(0.,-.010,-.033);
  d=near(d,part(rodx(pivot,.014,.028,.032),RUBBER));
  d=near(d,part(ringz(pivot.zyx,.011,.0018,.031,.034),STEEL));
  d=near(d,part(rodx(pivot,.009,.030,.033),PLATE));
  d=near(d,part(slab(p,-.023,.023,-.042,-.007,-.066,-.052,.004),STEEL));
  d=near(d,part(slab(p,-.020,.020,-.037,-.010,-.068,-.064,.002),RUBBER));
  vec3 latch=q-vec3(0.,-.069,.014);
  d=near(d,part(rodx(latch,.016,.027,.034),RUBBER));
  d=near(d,part(rodx(latch,.010,.032,.036),STEEL));
  d=near(d,part(bar(q-vec3(.034,0.,0.),vec2(-.019,-.061),vec2(.015,-.069),.004,.003),STEEL));
  d=near(d,stud(q,.014,-.069,.036));
  // Bowed guard and curved trigger, with clear space between the two.
  d=near(d,part(bar(p,vec2(-.063,-.095),vec2(-.034,-.125),.004,.011),PLATE));
  d=near(d,part(bar(p,vec2(-.036,-.124),vec2(-.012,-.128),.004,.011),PLATE));
  d=near(d,part(bar(p,vec2(-.014,-.129),vec2(.003,-.084),.005,.011),PLATE));
  d=near(d,part(bar(p,vec2(-.025,-.083),vec2(-.022,-.105),.003,.006),STEEL));
  d=near(d,part(bar(p,vec2(-.021,-.103),vec2(-.030,-.113),.003,.006),STEEL));
 }
 if(p.z>-.063){
  float body=profile(q,SIDEWALL,.039,.005);
  float gate=slab(q,.031,.06,-.014,.005,.058,.144,.008);
  float front=slab(q,.031,.063,-.053,-.024,.452,.519,.005);
  d=near(d,part(max(body,-min(gate,front)),PLATE));
  d=near(d,part(slab(q,.036,.0395,.023,.026,.001,.491,.001),STEEL));
  d=near(d,part(slab(q,.038,.0395,-.037,-.034,.201,.426,.0007),RUBBER));
  // The window stays black at rest. Opening exposes a row of heated vanes.
  d=near(d,part(slab(q,.029,.033,-.015,.006,.055,.147,.003),RUBBER));
  vec3 shutter=q-vec3(0.,0.,ventLift*.078);
  d=near(d,part(slab(shutter,.033,.037,-.012,.003,.060,.142,.004),RUBBER));
  d=near(d,part(slab(shutter,.036,.0375,-.010,-.007,.071,.101,.001),COPPER));
  float fin=max(slab(q,.031,.035,-.012,.003,.061,.142,.001),abs(cell(p.z-.063,.012))-.003);
  d=near(d,part(fin,ventLift>.5?BEAD:COPPER));
  d=near(d,stud(q,.000,-.027,.039));
  d=near(d,stud(q,.048,-.004,.039));
  d=near(d,stud(q,.154,-.004,.039));
  d=near(d,stud(q,.490,.005,.039));
  d=near(d,part(max(slab(p,-.035,.035,-.073,-.028,.027,.162,.005),-slab(q,.027,.051,-.102,-.060,.065,.148,.002)),PLATE));
  vec3 lug=q-vec3(0.,0.,clamp(round((p.z-.055)/.104),0.,1.)*.104);
  d=near(d,part(slab(lug,-.032,.037,-.097,-.034,.044,.065,.003),PLATE));
  d=near(d,part(slab(lug,.034,.0375,-.092,-.084,.045,.064,.001),STEEL));
  d=near(d,part(bar(p,vec2(.155,-.081),vec2(.187,-.034),.009,.035),PLATE));
  // Reserve the notch between the lower straps for the captive core.
 }
 if(p.y>.000){
  // Five actual through slots, with steel decking above. The side shutters
  // rotate around longitudinal pins, away from the sight path.
  float rz=p.z-.165-.063*clamp(round((p.z-.165)/.063),0.,4.);
  float hole=length(vec2(max(abs(rz)-.020,0.),p.y-.044))-.0063;
  d=near(d,part(max(profile(q,RIB,.020,.002),-hole),PLATE));
  d=near(d,part(slab(p,-.016,.016,.055,.0585,.092,.467,.001),STEEL));
  d=near(d,part(slab(p,-.011,.011,.058,.059,.109,.450,.0004),RUBBER));
  d=near(d,part(rodz(q-vec3(.022,.034,0.),.0027,.125,.454),STEEL));
  vec3 leaf=vec3(q.x-.022,p.y-.034,rz);
  leaf.xy=turn(ventLift*1.24)*leaf.xy;
  d=near(d,part(slab(leaf,-.001,.015,-.001,.003,-.028,.028,.001),PLATE));
  d=near(d,part(slab(leaf,.010,.014,.002,.004,-.023,.023,.0006),STEEL));
  if(ventLift>.05){
   d=near(d,part(slab(vec3(q.xy,rz),.024,.034,.032,.034,-.022,.022,.0005),BEAD));
  }
#if RAIL==0
  d=near(d,part(slab(p,-.023,.023,.031,.055,.006,.047,.004),PLATE));
  float notch=min(max(q.x-.0065,.067-p.y),length(p.xy-vec2(0.,.067))-.0065);
  d=near(d,part(max(slab(p,-.021,.021,.048,.073,.009,.029,.002),-notch),STEEL));
  d=near(d,part(slab(q,.008,.019,.059,.071,.007,.011,.001),RUBBER));
  d=near(d,part(slab(q,.010,.016,.066,.069,.006,.008,.0005),BEAD));
  d=near(d,part(slab(p,-.013,.013,.041,.044,.005,.008,.0008),COPPER));
  d=near(d,part(bar(p,vec2(.441,.052),vec2(.461,.064),.004,.015),PLATE));
  d=near(d,part(slab(p,-.0035,.0035,.055,.0695,.456,.467,.0008),STEEL));
  d=near(d,part(slab(p,-.002,.002,.064,.0695,.454,.457,.0005),BEAD));
  d=near(d,part(slab(q,.013,.018,.052,.073,.457,.480,.002),PLATE));
#else
  d=near(d,part(slab(p,-.020,.020,.031,.052,.006,.110,.002),STEEL));
  d=near(d,part(slab(p,-.023,.023,.050,.0575,.004,.155,.001),PLATE));
  d=near(d,part(max(slab(p,-.018,.018,.056,.060,.007,.147,.001),abs(cell(p.z,.014))-.005),STEEL));
#endif
 }
 if(p.z>.198){
  // Ribbed support shoe with five rounded finger recesses and two end stops.
  vec3 flank=vec3(q.xy,p.z-.288-.023*clamp(round((p.z-.288)/.023),0.,4.));
  float channel=slab(flank,.036,.058,-.118,-.077,-.008,.008,.0075);
  d=near(d,part(max(slab(p,-.043,.043,-.111,-.043,.248,.411,.006),-channel),PLATE));
  d=near(d,part(slab(flank,.035,.038,-.110,-.078,-.007,.007,.003),RUBBER));
  d=near(d,part(slab(q,.041,.0435,-.054,-.050,.259,.400,.001),STEEL));
  d=near(d,part(slab(p,-.041,.041,-.116,-.074,.393,.410,.004),STEEL));
  d=near(d,part(slab(p,-.040,.040,-.112,-.083,.247,.260,.004),STEEL));
  d=near(d,stud(q,.398,-.062,.043));
  // Offset lower plug, scallop in the nose, and perforated sling lug.
  d=near(d,part(max(slab(p,-.038,.038,-.092,-.026,.418,.505,.005),-slab(q,.031,.063,-.053,-.024,.452,.519,.005)),PLATE));
  d=near(d,part(slab(q,.030,.034,-.052,-.024,.451,.505,.003),RUBBER));
  d=near(d,part(slab(q,.033,.035,-.043,-.039,.461,.494,.001),COPPER));
  d=near(d,stud(q,.490,-.066,.038));
  float sling=slab(p,-.013,.013,-.117,-.080,.451,.491,.005);
  sling=max(sling,(-p.z-p.y+.354)*.7071);
  d=near(d,part(max(sling,-rodx(p-vec3(0.,-.104,.477),.0058,-.018,.018)),STEEL));
  d=near(d,part(rodz(lower,.017,.495,.515),STEEL));
  d=near(d,part(rodz(lower,.014,.514,.518),RUBBER));
  d=near(d,part(ringz(lower,.009,.0015,.517,.5185),PLATE));
  d=near(d,part(ringz(p,.022,.005,.492,.521),RUBBER));
  d=near(d,part(ringz(p,.022,.004,.514,.527),STEEL));
  d=near(d,part(ringz(p,.023,.004,.511,.515),PLATE));
  d=near(d,part(ringz(p,.017,.0017,.502,.524),COPPER));
  d=near(d,part(rodz(p,.016,.504,.514),RUBBER));
 }
 return d;
}
