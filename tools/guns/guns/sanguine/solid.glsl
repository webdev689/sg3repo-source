// Sanguine • fixed receiver, two ported blast doors and twin recoil spars.
uniform float ventLift;
vec2 fastener(vec3 q,float y,float z,float h){
 vec3 pin=q-vec3(h,y,z);
 return near(part(rodx(pin,.007,-.006,.001),RUBBER),part(hexz(pin.zyx,.0048,0.,.0026),STEEL));
}
vec2 solid(vec3 p){
 vec3 q=vec3(abs(p.x),p.yz);
 // Rear bridge and exposed guide rods. The butt pad is recessed between teeth.
 vec2 d=part(slab(p,-.033,.033,-.043,.034,-.134,.121,.008),PLATE);
 if(p.z<.147){
  d=near(d,part(slab(p,-.023,.023,-.069,.029,-.246,-.223,.008),RUBBER));
  d=near(d,part(slab(p,-.024,.024,-.065,.025,-.237,-.222,.005),STEEL));
  vec3 spar=vec3(p.x,abs(p.y+.020)-.026,p.z);
  d=near(d,part(rodz(spar,.0085,-.23,-.095),STEEL));
  d=near(d,part(rodz(spar,.014,-.225,-.216),RUBBER));
  d=near(d,part(rodz(spar,.014,-.148,-.122),PLATE));
  d=near(d,part(slab(p,-.033,.033,-.059,.021,-.142,-.080,.010),STEEL));
  d=near(d,part(slab(p,-.038,.038,-.047,.033,-.098,-.047,.006),PLATE));
  vec3 wheel=q-vec3(0.,-.014,-.111);
  d=near(d,part(rodx(wheel,.022,.029,.039),RUBBER));
  d=near(d,part(rodx(wheel,.017,.037,.041),STEEL));
  d=near(d,part(rodx(wheel,.013,.040,.042),PLATE));
  d=near(d,fastener(q,-.034,-.069,.038));
  d=near(d,fastener(q,.018,-.071,.038));
  // Breech seam, return spring and bolt race.
  d=near(d,part(slab(p,-.037,.037,-.045,.029,-.048,.118,.006),STEEL));
  d=near(d,part(slab(q,.035,.040,-.027,-.002,-.034,.083,.004),RUBBER));
  d=near(d,part(rodz(q-vec3(.038,-.014,0.),.005,-.029,.066),STEEL));
  d=near(d,part(slab(q,.038,.049,-.023,-.005,.042,.061,.003),PLATE));
  d=near(d,part(rodz(p-vec3(0.,.019,0.),.024,-.047,.096),RUBBER));
  d=near(d,part(rodz(p-vec3(0.,.019,0.),.026,-.024,.060),PLATE));
  d=near(d,part(ringz(p-vec3(0.,.019,0.),.026,.0015,-.010,-.004),COPPER));
  d=near(d,part(slab(q,.024,.037,.018,.033,-.034,.079,.003),RUBBER));
  d=near(d,part(slab(q,.027,.035,.031,.034,-.027,.072,.001),COPPER));
  d=near(d,part(slab(q,.029,.033,.033,.035,.004,.055,.001),BEAD));
  d=near(d,part(slab(p,-.041,.041,-.050,.041,.078,.121,.004),PLATE));
  d=near(d,fastener(q,.025,.094,.041));
  // Trigger, tang and standard right-hand grip.
  d=near(d,part(max(slab(p,-.009,.009,-.090,-.040,-.012,.057,.009),
                    -slab(p,-.020,.020,-.082,-.033,-.007,.049,.004)),STEEL));
  d=near(d,part(bar(p,vec2(.021,-.041),vec2(.010,-.073),.003,.005),RUBBER));
  vec3 hand=p+vec3(0.,.025,.006);
  d=near(d,part(slab(p,-.016,.016,-.067,-.040,-.040,.005,.006),PLATE));
  d=near(d,part(bar(p,vec2(-.050,-.042),vec2(-.034,-.074),.007,.014),RUBBER));
  d=near(d,grip(hand));
  vec3 handle=hand-vec3(0.,-.079,-.025);
  handle.zy=turn(-.4115)*handle.zy;
  d=near(d,part(box(handle+vec3(0.,.046,0.),vec3(.020,.009,.025),.0045),STEEL));
  d=near(d,part(box(handle+vec3(0.,.053,0.),vec3(.018,.004,.023),.002),RUBBER));
  d=near(d,part(max(box(handle,vec3(.016,.032,.021),.004),abs(cell(handle.y+.012,.028))-.0035),STEEL));
 }
#if RAIL==0
 // A toothed carry bridge with the notch cut through its rear stop.
 d=near(d,part(bar(p,vec2(-.052,.028),vec2(-.032,.069),.010,.021),PLATE));
 d=near(d,part(bar(p,vec2(.092,.033),vec2(.077,.069),.010,.021),PLATE));
 d=near(d,part(slab(p,-.021,.021,.058,.066,-.039,.098,.002),STEEL));
 float bridge=slab(p,-.020,.020,.064,.071,-.042,.098,.0015);
 d=near(d,part(max(bridge,abs(cell(p.z+.043,.018))-.0065),PLATE));
 vec3 back=p-vec3(0.,0.,-.040);
 float notch=min(max(abs(p.x)-.007,.074-p.y),length(p.xy-vec2(0.,.074))-.007);
 d=near(d,part(max(slab(back,-.022,.022,.054,.083,-.012,.010,.003),-notch),STEEL));
 d=near(d,part(slab(q,.008,.020,.069,.080,-.054,-.051,.001),RUBBER));
 d=near(d,part(slab(q,.010,.017,.073,.076,-.055,-.053,.0006),BEAD));
 d=near(d,part(slab(p,-.014,.014,.052,.056,-.051,-.049,.0008),COPPER));
 d=near(d,fastener(q,.060,.084,.021));
 vec3 front=p-vec3(0.,0.,.537);
 d=near(d,part(bar(front,vec2(-.036,.041),vec2(0.,.058),.006,.015),STEEL));
 d=near(d,part(slab(front,-.004,.004,.051,.076,-.006,.005,.001),STEEL));
 d=near(d,part(slab(front,-.0025,.0025,.070,.076,-.007,-.005,.0005),BEAD));
 vec3 ear=vec3(q.x-max(0.,p.y-.059)*.20,p.y,front.z);
 d=near(d,part(slab(ear,.014,.019,.040,.085,-.007,.008,.0015),STEEL));
#else
 d=near(d,part(slab(p,-.022,.022,.028,.043,-.052,.148,.002),STEEL));
 d=near(d,part(slab(p,-.025,.025,.037,.043,-.046,.142,.001),PLATE));
#endif
 // The carrier stops short of the removable rail. Eleven separate crosscuts.
 d=near(d,part(slab(p,-.015,.015,.039,.046,.129,.501,.001),STEEL));
 float teeth=slab(p,-.018,.018,.044,.052,.143,.494,.001);
 d=near(d,part(max(teeth,abs(cell(p.z-.143,.032))-.011),PLATE));
 if(p.z>.070&&p.z<.601){
  // Deep black plenum visible behind two rolled stainless oval lips.
  vec3 port=q-vec3(0.,-.012,p.z<.4045?.357:.452);
  float oval=length(vec2(port.y,max(abs(port.z)-.011,0.)));
  d=near(d,part(slab(p,-.032,.032,-.059,.041,.103,.554,.006),PLATE));
  float skin=slab(p,-.040,.040,-.065,.041,.113,.556,.005);
  float split=abs(p.y+.012)-.003;
  d=near(d,part(max(max(skin,-split),.025-oval),STEEL));
  float face=slab(p,-.042,.042,-.061,.037,.117,.551,.004);
  float score=abs(abs(p.y+.43*(p.z-.539)-.012)-.0075)-.002;
  float cut=max(score,max(.480-p.z,p.z-.543));
  d=near(d,part(max(max(max(face,-split+.001),.028-oval),-cut),PLATE));
  d=near(d,part(max(abs(oval-.0225)-.004,abs(q.x-.038)-.006),RUBBER));
  d=near(d,part(max(abs(oval-.021)-.002,abs(q.x-.043)-.0025),STEEL));
  d=near(d,part(max(oval-.018,abs(q.x-.032)-.002),RUBBER));
  d=near(d,part(max(oval-.013,abs(q.x-.034)-.0025),PLATE));
  d=near(d,part(slab(port,.036,.037,-.002,.002,-.013,.013,.0005),COPPER));
  d=near(d,fastener(q,.025,.537,.042));
  d=near(d,fastener(q,-.049,.537,.042));
  d=near(d,fastener(q,-.010,.506,.042));
  d=near(d,part(slab(q,.040,.045,-.006,.004,.103,.174,.002),STEEL));
  d=near(d,part(slab(q,.044,.046,-.003,.001,.122,.168,.001),BRASS));
  // Grip ribs wrap around the underside.
  vec3 f=p-vec3(0.,-.046,0.);
  float pad=slab(f,-.045,.045,-.035,.032,.125,.317,.009);
  float groove=max(abs(cell(p.z-.133,.022))-.0038,max(p.y+.029,max(.133-p.z,p.z-.281)));
  d=near(d,part(max(pad,-groove),RUBBER));
  d=near(d,part(slab(f,-.041,.041,-.032,.023,.130,.314,.006),PLATE));
  d=near(d,fastener(q,-.022,.140,.045));
  d=near(d,fastener(q,-.022,.302,.045));
  // Cooling doors swing upright about the two longitudinal hinge pins.
  vec3 fin=q-vec3(.019,.042,0.);
  fin.xy=turn(ventLift*1.32)*fin.xy;
  float lid=slab(fin,-.001,.021,-.001,.005,.145,.369,.0015);
  float slots=max(abs(cell(p.z-.156,.026))-.003,max(.157-p.z,p.z-.356));
  d=near(d,part(max(lid,-slots),PLATE));
  d=near(d,part(rodz(q-vec3(.019,.042,0.),.003,.137,.374),STEEL));
  d=near(d,part(slab(q,.020,.036,.040,.0415,.146,.366,.0006),RUBBER));
  d=near(d,part(slab(q,.024,.032,.041,.042,.150,.360,.0004),COPPER));
  if(ventLift>.001){
   d=near(d,part(max(slab(q,.021,.034,.041,.041+.014*ventLift,.15,.359,.001),slots),BEAD));
  }
 }
 if(p.z>.479){
  // Short upper tube over a ported, two-step muzzle shroud.
  vec3 top=p-vec3(0.,.047,0.);
  d=near(d,part(rodz(top,.016,.516,.563),PLATE));
  d=near(d,part(ringz(top,.010,.003,.550,.622),STEEL));
  d=near(d,part(rodz(top,.008,.553,.614),RUBBER));
  d=near(d,part(rodz(p,.037,.538,.581),RUBBER));
  d=near(d,part(ringz(p,.035,.003,.561,.577),PLATE));
  float hole=length(vec2(p.y,p.z-.627))-.014;
  d=near(d,part(max(ringz(p,.027,.007,.578,.663),-hole),STEEL));
  d=near(d,part(rodz(p,.021,.575,.659),RUBBER));
  d=near(d,part(ringz(p,.025,.006,.660,.671),PLATE));
  d=near(d,part(ringz(p,.018,.002,.655,.665),COPPER));
  d=near(d,part(slab(p,-.012,.012,-.054,-.042,.549,.617,.002),STEEL));
  d=near(d,part(slab(p,-.012,.012,-.082,-.056,.524,.550,.005),PLATE));
  d=near(d,part(ringz((p-vec3(0.,-.088,.537)).zyx,.012,.003,-.003,.003),STEEL));
 }
 return d;
}
