// Rouge • integral stock, armored case, full length exposed emitter.
// All measurements in the local gun frame. The guard at the bottom of the
// barrel is a closed extrusion with a recessed round cap at its forward end.
uniform float ventLift;
// The case is as slim as a Dorset receiver. The barrel keeps its roundness, and what the hand holds or a sight clamps to
// keeps the kit's own width.
const float SLIM=.76,BORE=.84;
vec2 slim(vec2 d,float by){return vec2(d.x*by,d.y);}

const vec2 BUTT[8]=vec2[8](
 vec2(-.305,.019),vec2(-.192,.019),vec2(-.162,-.004),vec2(-.056,-.004),
 vec2(-.056,-.062),vec2(-.154,-.062),vec2(-.223,-.127),vec2(-.305,-.121));
const vec2 CHEEK[8]=vec2[8](
 vec2(-.292,.006),vec2(-.196,.006),vec2(-.167,-.016),vec2(-.067,-.016),
 vec2(-.067,-.051),vec2(-.164,-.051),vec2(-.229,-.111),vec2(-.292,-.108));
const vec2 CASTING[8]=vec2[8](
 vec2(-.074,.024),vec2(-.066,.032),vec2(.293,.032),vec2(.305,.020),
 vec2(.305,-.040),vec2(.216,-.051),vec2(-.070,-.051),vec2(-.074,-.044));
float profile(vec3 q,vec2 polyline[8],float thick,float radius){
 vec2 w=vec2(poly(q.zy,polyline),q.x-thick)+radius;
 return min(max(w.x,w.y),0.)+length(max(w,0.))-radius;
}
vec2 stud(vec3 q,float z,float y,float x){
 vec3 pin=q-vec3(x,y,z);
 vec2 d=part(rodx(pin,.0058,-.004,.001),RUBBER);
 d=near(d,part(hexz(pin.zyx,.004,0.,.0025),STEEL));
 return near(d,part(hexz(pin.zyx,.0016,.002,.0027),PLATE));
}
vec2 hold(vec3 p){
 vec3 hand=p+vec3(0.,.025,.006);
 vec2 d=grip(hand);
 vec3 palm=hand-vec3(0.,-.079,-.025);
 palm.zy=turn(-.4115)*palm.zy;
 d=near(d,part(box(palm+vec3(0.,.045,0.),vec3(.020,.011,.027),.006),RUBBER));
 d=near(d,part(box(palm+vec3(0.,.053,0.),vec3(.019,.004,.026),.002),PLATE));
 d=near(d,part(box(palm+vec3(0.,.004,0.),vec3(.016,.031,.020),.006),RUBBER));
 return d;
}
vec2 emitter(vec3 p){
 // The nose sleeve slides towards the receiver to vent the emitter coils.
 vec2 d=part(rodz(p,.020,.289,.806),STEEL);
 d=near(d,part(rodz(p,.033,.293,.319),RUBBER));
 d=near(d,part(rodz(p,.0255,.305,.400),RUBBER));
 d=near(d,part(max(rodz(p,.028,.320,.394),abs(cell(p.z,.012))-.003),STEEL));
 d=near(d,part(rodz(p,.026,.322,.394),BEAD));
 vec3 sleeve=p+vec3(0.,0.,.058*ventLift);
 d=near(d,part(ringz(sleeve,.030,.004,.309,.402),PLATE));
 d=near(d,part(ringz(sleeve,.030,.005,.394,.406),STEEL));
 d=near(d,part(ringz(sleeve,.032,.0025,.315,.322),PLATE));
 d=near(d,part(ringz(p,.020,.002,.404,.411),RUBBER));
 // Satin floating barrel and metal shroud with an oblique exit plane.
 d=near(d,part(rodz(p,.024,.765,.799),RUBBER));
 float bevel=(p.z-.902-.56*p.y)*.872;
 float hole=length(vec2(p.z-.811+.23*p.y,p.y+.002))-.014;
 float shroud=max(max(ringz(p,.026,.006,.777,.921),bevel),-hole);
 d=near(d,part(shroud,PLATE));
 d=near(d,part(rodz(p,.0205,.803,.845),RUBBER));
 d=near(d,part(ringz(p,.019,.002,.845,.858),COPPER));
 d=near(d,part(max(ringz(p,.026,.0065,.868,.921),abs(bevel+.004)-.004),STEEL));
 d=near(d,part(ringz(p,.029,.003,.780,.786),PLATE));
 return d;
}
// The folding iron set.
vec2 top(vec3 p){
 vec2 d=part(slab(p,-.0150,.0150,.045,.054,-.047,-.018,.002),STEEL);
 d=near(d,part(max(slab(p,-.0140,.0140,.046,.053,-.007,.245,.001),abs(cell(p.z,.019))-.006),STEEL));
 d=near(d,part(slab(p,-.012,.012,.041,.054,.256,.284,.002),PLATE));
 d=near(d,cradle(p-vec3(0.,.070,-.042),.0100,.0185,.0052));
 return near(d,spur(p-vec3(0.,.070,.272),.0185,.0080));
}
vec2 body(vec3 p){
 vec3 q=vec3(abs(p.x),p.yz);
 vec2 d=part(slab(p,-.026,.026,-.070,-.034,.175,.545,.004),PLATE);
 if(p.z<-.008){
  // Thick rubber cheek weld with an inset panel and a serrated butt pad.
  d=near(d,part(profile(q,BUTT,.022,.006),RUBBER));
  d=near(d,part(profile(q,CHEEK,.024,.0035),RUBBER));
  d=near(d,part(slab(p,-.024,.024,-.120,.018,-.313,-.295,.004),PLATE));
  float heel=slab(p,-.025,.025,-.121,.019,-.318,-.301,.004);
  d=near(d,part(max(heel,abs(cell(p.y-.004,.024))-.010),RUBBER));
  d=near(d,part(slab(p,-.021,.021,.015,.021,-.298,-.197,.002),PLATE));
  d=near(d,part(bar(p,vec2(-.199,.019),vec2(-.165,-.007),.002,.020),PLATE));
  d=near(d,part(slab(p,-.025,.025,-.061,-.002,-.089,-.063,.002),STEEL));
  d=near(d,part(slab(p,-.018,.018,-.134,-.118,-.249,-.227,.003),STEEL));
  d=near(d,part(rodx(p-vec3(0.,-.127,-.238),.003,-.020,.020),RUBBER));
 }
 if(p.z<.358){
  d=near(d,part(profile(q,CASTING,.034,.003),PLATE));
  d=near(d,part(slab(p,-.028,.028,.024,.039,-.050,.266,.003),STEEL));
  // Bridge risers taper into the case, a thin tube visible below the rail.
  d=near(d,part(rodz(p-vec3(0.,.035,0.),.0105,-.065,.345),STEEL));
  d=near(d,part(ringz(p-vec3(0.,.035,0.),.010,.002,-.064,-.048),RUBBER));
  d=near(d,part(ringz(p-vec3(0.,.035,0.),.011,.002,.301,.335),RUBBER));
  d=near(d,part(rodz(p-vec3(0.,.035,0.),.008,.344,.346),RUBBER));
  float riser=slab(p,-.026,.026,.025,.045,-.056,.281,.002);
  d=near(d,part(max(riser,min(p.z-.066,.232-p.z)),PLATE));
  d=near(d,part(slab(p,-.019,.019,.036,.048,-.055,.257,.002),PLATE));
  d=near(d,part(slab(q,.019,.025,.039,.045,-.047,.251,.001),STEEL));
  // Low side radiator, opened in two steps. The shutter rolls forward
  // along the case to uncover a hot bank without crossing either eye.
  d=near(d,part(slab(q,.031,.037,-.002,.025,-.054,.059,.003),RUBBER));
  vec3 slide=q-vec3(0.,0.,.036*ventLift);
  d=near(d,part(slab(slide,.036,.038,.000,.023,-.052,.054,.002),PLATE));
  float vents=slab(slide,.037,.041,.003,.020,-.048,.050,.001);
  d=near(d,part(max(vents,abs(cell(slide.z+.050,.010))-.003),RUBBER));
  d=near(d,part(slab(q,.036,.0375,.005,.018,-.049,-.018,.0005),BEAD));
  d=near(d,stud(q,.069,.012,.036));
  d=near(d,stud(q,-.063,.018,.034));
  d=near(d,stud(q,-.061,-.039,.034));
  d=near(d,stud(q,.038,-.041,.034));
  d=near(d,stud(q,.274,.018,.034));
  d=near(d,stud(q,.274,-.031,.034));
  vec3 pivot=q-vec3(0.,-.031,-.015);
  d=near(d,part(rodx(pivot,.012,.033,.039),RUBBER));
  d=near(d,part(rodx(pivot,.008,.038,.040),STEEL));
  d=near(d,part(bar(p,vec2(-.013,-.030),vec2(-.040,-.041),.005,.041),RUBBER));
  // Blank service panel. Only the seam, countersunk screws and a small
  // horizontal charge indicator interrupt the broad enamel face.
  d=near(d,part(slab(q,.033,.035,-.029,.019,.094,.251,.003),RUBBER));
  d=near(d,part(slab(q,.034,.036,-.027,.017,.096,.249,.002),PLATE));
  d=near(d,stud(q,.105,.009,.036));
  d=near(d,stud(q,.239,-.019,.036));
  d=near(d,part(slab(q,.035,.037,-.020,-.007,.109,.159,.001),RUBBER));
  d=near(d,part(slab(q,.036,.0375,-.016,-.011,.115,.153,.0006),COPPER));
  d=near(d,part(slab(q,.037,.038,-.015,-.012,.116,.138,.0005),BEAD));
  // Ribbed core latch and tapered braces around the open trigger guard.
  d=near(d,part(slab(p,-.033,.033,-.088,-.034,.048,.148,.004),PLATE));
  d=near(d,part(slab(q,.031,.036,-.084,-.040,.063,.091,.0015),RUBBER));
  d=near(d,part(max(slab(q,.035,.037,-.078,-.042,.066,.088,.001),abs(cell(p.y,.006))-.0014),STEEL));
  d=near(d,part(slab(q,.034,.037,-.088,-.081,.071,.084,.001),BRASS));
  d=near(d,part(bar(p,vec2(.182,-.039),vec2(.207,-.086),.012,.022),PLATE));
  d=near(d,part(slab(p,-.020,.020,-.089,-.080,.136,.216,.002),RUBBER));
  d=near(d,part(max(slab(p,-.010,.010,-.095,-.044,-.018,.060,.008),
                   -slab(p,-.016,.016,-.087,-.036,-.009,.049,.004)),RUBBER));
  d=near(d,part(bar(p,vec2(.018,-.045),vec2(.027,-.077),.004,.005),RUBBER));
  d=near(d,part(slab(p,-.018,.018,-.070,-.039,-.039,.006,.006),RUBBER));
 }
 if(p.z>.219){
  // Slim lower channel, its exposed trough and recessed nose cap.
  d=near(d,part(slab(p,-.020,.020,-.039,-.031,.280,.537,.002),RUBBER));
  d=near(d,part(slab(q,.020,.026,-.037,-.032,.309,.537,.001),STEEL));
  d=near(d,part(slab(q,.024,.027,-.067,-.061,.248,.534,.001),RUBBER));
  d=near(d,stud(q,.248,-.052,.026));
  d=near(d,stud(q,.521,-.045,.026));
  vec3 cap=p-vec3(0.,-.052,0.);
  d=near(d,part(rodz(cap,.016,.541,.551),STEEL));
  d=near(d,part(rodz(cap,.012,.550,.553),RUBBER));
  d=near(d,part(rodz(cap,.008,.552,.554),PLATE));
 }
 return d;
}
vec2 solid(vec3 p){
 vec2 d=slim(body(vec3(p.x/SLIM,p.yz)),SLIM);
 if(p.z<.358)d=near(d,hold(p));
#if RAIL==0
 if(p.z<.358)d=near(d,top(p));
#endif
 if(p.z>.219)d=near(d,slim(emitter(vec3(p.xy/BORE,p.z)),BORE));
 return d;
}
