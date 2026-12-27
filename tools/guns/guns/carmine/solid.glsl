// The same shapes drive aim, inspection, hand-held poses and native inventory.
// Local +Z points forward, +Y up. Pressurized vanes hinge along the sight line.
uniform float ventLift;
// The slide is as slim as a handgun's: only the barrel keeps its roundness, and the grip the width the hands hold.
const float SLIM=.74,BORE=.80;
vec2 slim(vec2 d,float by){return vec2(d.x*by,d.y);}
const vec2 BODY[8]=vec2[8](
 vec2(.126,.007),vec2(.138,.029),vec2(.149,.037),vec2(.408,.037),
 vec2(.409,.016),vec2(.382,.016),vec2(.374,-.004),vec2(.126,-.004));
const vec2 FRAME[8]=vec2[8](
 vec2(.104,-.036),vec2(.104,-.012),vec2(.126,.016),vec2(.162,.019),
 vec2(.286,.019),vec2(.286,-.038),vec2(.155,-.038),vec2(.138,-.040));
const vec2 HANDLE[8]=vec2[8](
 vec2(.122,-.121),vec2(.137,-.082),vec2(.138,-.057),vec2(.125,-.031),
 vec2(.191,-.028),vec2(.182,-.061),vec2(.176,-.085),vec2(.178,-.127));
const vec2 SCALES[8]=vec2[8](
 vec2(.130,-.118),vec2(.142,-.080),vec2(.142,-.059),vec2(.137,-.043),
 vec2(.180,-.042),vec2(.175,-.069),vec2(.170,-.088),vec2(.171,-.120));
float profile(vec3 q,vec2 outline[8],float halfWidth,float r){
 vec2 w=vec2(poly(q.zy,outline),q.x-halfWidth)+r;
 return min(max(w.x,w.y),0.)+length(max(w,0.))-r;
}
vec2 stud(vec3 q,float z,float y,float x){
 vec3 pin=q-vec3(x,y,z);
 vec2 d=part(rodx(pin,.0045,-.003,.0006),RUBBER);
 d=near(d,part(rodx(pin,.0032,.0002,.00155),STEEL));
 return near(d,part(hexz(pin.zyx,.00135,.001,.0019),PLATE));
}
// The grip, its guard and the trigger.
vec2 hold(vec3 p,vec3 q){
 vec2 d=part(profile(q,HANDLE,.017,.006),RUBBER);
 float inset=profile(q,SCALES,.019,.003);
 float knurl=abs(cell(p.y+p.z,.005))+abs(cell(p.y-p.z,.005));
 d=near(d,vec2(inset+clamp(.002-knurl,0.,.00085),float(RUBBER)+(knurl<.0018?DARK:0.)));
 d=near(d,part(bar(p,vec2(.120,-.121),vec2(.182,-.128),.004,.019),PLATE));
 d=near(d,part(bar(p,vec2(.119,-.126),vec2(.182,-.133),.0035,.020),STEEL));
 d=near(d,stud(q,.149,-.109,.019));
 d=near(d,stud(q,.159,-.055,.019));
 float guard=slab(p,-.009,.009,-.062,-.029,.176,.223,.007);
 guard=max(guard,-slab(p,-.025,.025,-.057,-.030,.182,.218,.006));
 d=near(d,part(guard,PLATE));
 d=near(d,part(bar(p,vec2(.194,-.033),vec2(.192,-.048),.0038,.006),STEEL));
 d=near(d,part(bar(p,vec2(.193,-.047),vec2(.189,-.054),.003,.006),STEEL));
 return d;
}
vec2 muzzle(vec3 p){
 // Large cross-port through the exposed cylindrical nose. There is a
 // separate dark bore, luminous liner and rolled edge at the mouth.
 float port=rodx(p-vec3(0.,0.,.395),.011,-.044,.044);
 float muzzle=ringz(p,.016,.005,.356,.422);
 vec2 d=part(max(muzzle,-port),STEEL);
 d=near(d,part(max(rodz(p,.012,.357,.381),-port),RUBBER));
 d=near(d,part(ringz(p,.018,.003,.416,.424),PLATE));
 d=near(d,part(ringz(p,.012,.0017,.415,.421),COPPER));
 d=near(d,part(max(ringz(p,.0215,.001,.385,.405),-port),PLATE));
 return d;
}
vec2 sights(vec3 p,vec3 q){
 // Crimson's cradle, cut small for a handgun, and its blade.
 vec2 d=part(slab(p,-.0125,.0125,.034,.0385,.192,.228,.0015),STEEL);
#if RAIL==1
 d=near(d,part(slotted(p-vec3(0.,.0108,0.),.0232,.140,.234),PLATE));
#else
 // Farther from the eye than a long gun's, so its walls are over twice as thick.
 vec2 c=cradle((p-vec3(0.,.062,.200))*.42,.0078,.0100,.0040);
 d=near(d,vec2(max(c.x/.42,p.y<.0425?abs(p.x)-.0190:-1.),c.y)); // its foot no wider than the slide
#endif
 d=near(d,part(slab(p,-.0024,.0024,.036,.062,.368,.380,.0006),STEEL));
 return near(d,part(slab(p,-.0019,.0019,.0570,.0622,.3668,.3685,.0004),BEAD));
}
vec2 body(vec3 p){
 vec3 q=vec3(abs(p.x),p.yz);
 // Recessed frame underneath the slide. The guard joins the lip of the cell.
 vec2 d=part(profile(q,FRAME,.024,.003),PLATE);
 if(p.z<.246){
  // Concentric rear pivot and tapered heel. A short latch crosses the frame.
  vec3 pivot=q-vec3(0.,-.018,.125);
  d=near(d,part(rodx(pivot,.017,.020,.026),RUBBER));
  d=near(d,part(ringz(pivot.zyx,.014,.0014,.025,.028),STEEL));
  d=near(d,part(rodx(pivot,.0117,.025,.027),PLATE));
  d=near(d,part(rodx(pivot,.0085,.026,.028),STEEL));
  d=near(d,part(rodx(pivot,.0068,.027,.029),PLATE));
  d=near(d,part(slab(q,.022,.025,-.026,-.014,.151,.197,.002),RUBBER));
  d=near(d,part(bar(q-vec3(.025,0.,0.),vec2(.155,-.021),vec2(.194,-.019),.004,.0018),STEEL));
  d=near(d,part(slab(q,.026,.027,-.021,-.018,.160,.175,.0006),COPPER));
  d=near(d,part(slab(p,-.020,.020,-.034,-.014,.098,.110,.003),STEEL));
  d=near(d,part(slab(p,-.016,.016,-.030,-.017,.097,.100,.001),RUBBER));
  d=near(d,part(slab(p,-.006,.006,-.009,.009,.103,.135,.002),RUBBER));
 }
 if(p.y>-.080){
  // A long, plain armour shell, chamfered along both top shoulders.
  float casing=profile(q,BODY,.029,.0025);
  casing=max(casing,(q.x+p.y-.059)*.707107);
  // The inset behind the rear gate is directly under the eye. Steel edges
  // catch the light along a recessed charge indicator and two guide tracks.
  float trough=slab(q,-.002,.010,.034,.044,.144,.188,.002);
  casing=max(casing,-trough);
  d=near(d,part(slab(p,-.009,.009,.033,.035,.145,.188,.001),RUBBER));
  d=near(d,part(slab(p,-.006,.006,.034,.036,.151,.183,.001),PLATE));
  d=near(d,part(slab(p,-.003,.003,.035,.0365,.154,.180,.0006),RUBBER));
  d=near(d,part(slab(p,-.0014,.0014,.036,.037,.161,.177,.0004),COPPER));
  d=near(d,part(slab(q,.010,.013,.035,.038,.147,.190,.001),STEEL));
  d=near(d,part(slab(q,.016,.021,.035,.0377,.151,.193,.0009),RUBBER));
  d=near(d,part(slab(q,.017,.019,.037,.038,.158,.188,.0004),PLATE));
  vec3 screwTop=q-vec3(.016,.037,.146);
  d=near(d,part(rody(screwTop,.0032,-.002,.0004),RUBBER));
  d=near(d,part(rody(screwTop,.0022,-.001,.001),STEEL));
  d=near(d,part(slab(screwTop,-.0016,.0016,.0009,.0012,-.0005,.0005,.0001),PLATE));
  float saddle=slab(p,-.029,.029,-.037,.014,.226,.289,.003);
  float gate=slab(q,.024,.041,.005,.017,.244,.314,.005);
  float recess=rodx(q-vec3(0.,-.009,.214),.017,.021,.041);
  d=near(d,part(max(min(casing,saddle),-min(gate,recess)),PLATE));
  d=near(d,part(slab(p,-.027,.027,-.002,.016,.281,.374,.002),PLATE));
  d=near(d,part(slab(q,.028,.0295,.023,.025,.152,.399,.00055),STEEL));
  d=near(d,part(slab(q,.027,.0295,.019,.021,.155,.394,.00055),RUBBER));
  // Large slotted takedown pivot with a milled outer lip.
  vec3 hub=q-vec3(0.,-.009,.214);
  d=near(d,part(rodx(hub,.0165,.020,.026),RUBBER));
  d=near(d,part(ringz(hub.zyx,.014,.0018,.025,.030),STEEL));
  vec3 screw=hub;screw.yz=turn(.46)*hub.yz;
  d=near(d,part(max(rodx(hub,.011,.024,.029),-slab(screw,.027,.033,-.012,.012,-.0014,.0014,.0006)),STEEL));
  d=near(d,part(slab(screw,.026,.028,-.011,.011,-.001,.001,.0005),RUBBER));
  d=near(d,stud(q,.139,.001,.029));
  d=near(d,stud(q,.139,.018,.029));
  d=near(d,stud(q,.238,-.026,.029));
  d=near(d,stud(q,.400,.023,.029));
  // Recessed energy witness. A travelling cover uncovers the hot comb.
  d=near(d,part(slab(q,.023,.025,.005,.017,.244,.314,.001),RUBBER));
  float comb=max(slab(q,.024,.026,.008,.014,.249,.308,.0008),abs(cell(p.z-.246,.009))-.0027);
  d=near(d,part(comb,ventLift>.50?BEAD:COPPER));
  vec3 shutter=q-vec3(0.,0.,.057*ventLift);
  d=near(d,part(slab(shutter,.025,.028,.006,.016,.267,.312,.0015),STEEL));
  d=near(d,part(slab(shutter,.027,.0285,.009,.013,.273,.306,.0008),PLATE));
  // Stepped rear cap. The paired status lamps remain below the aiming notch.
  d=near(d,part(slab(p,-.022,.022,-.004,.019,.120,.137,.002),STEEL));
  d=near(d,part(slab(p,-.019,.019,-.001,.017,.118,.124,.001),RUBBER));
  d=near(d,part(slab(p,-.013,.013,.003,.013,.117,.119,.0008),PLATE));
  d=near(d,part(slab(p,-.009,.009,.006,.009,.116,.118,.0006),COPPER));
  d=near(d,part(slab(q,.009,.015,-.017,-.013,.104,.111,.001),RUBBER));
 }
 if(p.z>.270){
  // Four U-shaped grooves cut through a silver jacket. The steel fingers
  // wrap around the underside. Each has its own separate dark channel.
  float z=p.z-.314-clamp(round((p.z-.314)/.024),0.,3.)*.024;
  vec3 slot=vec3(q.xy,z);
  float grooves=slab(slot,.023,.039,-.070,-.026,-.0069,.0069,.0066);
  float jacket=slab(p,-.030,.030,-.063,-.002,.295,.411,.004);
  float top=max(p.y+.004,min((p.y+p.z-.369)*.707107,p.y+.021));
  jacket=max(jacket,top);
  jacket=max(jacket,(q.x-p.y-.085)*.707107);
  d=near(d,part(max(jacket,-grooves),STEEL));
  d=near(d,part(max(slab(slot,.021,.025,-.061,-.026,-.0066,.0066,.005),p.y+.024),PLATE));
  d=near(d,part(slab(p,-.025,.025,-.060,-.039,.287,.300,.002),PLATE));
  d=near(d,part(slab(p,-.014,.014,-.055,-.050,.409,.415,.001),PLATE));
  d=near(d,stud(q,.304,-.014,.030));
  d=near(d,stud(q,.402,-.027,.030));
 }
 if(p.y>.009){
  // Paired flush vents rise at the sides of the central sight channel.
  d=near(d,part(slab(p,-.010,.010,.035,.038,.239,.357,.001),RUBBER));
  d=near(d,part(slab(p,-.004,.004,.037,.039,.249,.347,.001),PLATE));
  d=near(d,part(rodz(q-vec3(.012,.037,0.),.002,.235,.359),STEEL));
  vec3 flap=q-vec3(.012,.037,0.);
  flap.xy=turn(1.29*ventLift)*flap.xy;
  float leaf=slab(flap,-.001,.012,-.002,.002,.239,.354,.001);
  d=near(d,part(max(leaf,-max(abs(cell(p.z-.239,.019))-.0018,.006-flap.x)),PLATE));
  d=near(d,part(slab(flap,.001,.003,.001,.0025,.242,.350,.0005),STEEL));
  if(ventLift>.04)d=near(d,part(slab(q,.014,.021,.036,.038,.243,.350,.001),BEAD));
 }
 return d;
}
vec2 solid(vec3 p){
 vec3 q=vec3(abs(p.x),p.yz);
 vec2 d=slim(body(vec3(p.x/SLIM,p.yz)),SLIM);
 if(p.z<.246)d=near(d,hold(p,q));
 if(p.z>.270)d=near(d,slim(muzzle(vec3(p.xy/BORE,p.z)),BORE));
 if(p.y>.009)d=near(d,sights(p,q));
 return d;
}
