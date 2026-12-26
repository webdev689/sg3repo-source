// Furrow. The shoulder bridge and lower yoke wrap around the charge assembly.
// The emitter, return tube, latch, display and both sights are receiver parts.
vec2 solid(vec3 p) {
  float x=p.x, a=abs(x), y=p.y, z=p.z;
  vec3 side=vec3(a,y,z);
  vec2 d=vec2(9.,0.);

  // The dovetailed crown, with a continuous outer rib on each side.
  float crown=slab(p,-.020,.020,-.025,.032,-.028,.209,.003);
  crown=max(crown,(a+y-.044)*.7071);
  crown=max(crown,(-z+y-.054)*.7071);
  d=near(d,part(crown,PLATE));
  float rail=slab(p,-.0125,.0125,.029,.0385,-.031,.215,.0015);
#ifndef AIMED
  float cut=max(max(.034-y, a-.008),abs(cell(z+.034,.024))-.0055);
  rail=max(rail,-cut);
#endif
  d=near(d,part(rail,STEEL));
  d=near(d,part(slab(side,.010,.014,.031,.035,-.030,.212,.0008),RUBBER));

  // Trapezoidal status glass between the side plates. The three etched
  // charge steps disappear in turn under the shutter when the action opens.
  vec3 u=p-vec3(0.,.0205,-.036);
  u.z-=u.y*.52;
  float rim=slab(u,-.0178,.0178,-.017,.015,-.004,.024,.002);
  rim=max(rim,a-.0155-u.y*.21);
  float pane=slab(u,-.0142,.0142,-.012,.012,-.006,.0005,.001);
  pane=max(pane,a-.0113-u.y*.21);
  d=near(d,part(max(rim,-pane),STEEL));
  d=near(d,part(max(pane,-u.z-.0006),RUBBER));
  float bank=max(abs(cell(u.y+.009,.006))-.0013,abs(u.y)-.0085);
  float trace=max(max(bank,a-.0080-u.y*.23),abs(u.z+.0016)-.0011);
  d=near(d,part(max(trace,pull*.36+u.y-.010),COPPER));
  d=near(d,part(slab(u,-.012,.012,.0128,.016,-.005,.0005,.0009),PLATE));

  // Coiled converter. A moving shell on the left exposes the charge strips.
  vec3 sled=side+vec3(0.,0.,pull);
  float cheeks=slab(sled,.014,.024,-.018,.024,-.031,.148,.0025);
  cheeks=max(cheeks,(a+y-.040)*.7071);
  cheeks=max(cheeks,(-sled.z+y-.042)*.7071);
  float window=slab(sled,.013,.031,-.008,.015,.040,.133,.002);
  window=max(window,(-sled.z+y+.033)*.7071);
  window=max(window,(sled.z+y-.135)*.7071);
  float rib=max(abs(cell(sled.z-y*.53+.024,.014))-.003,abs(sled.z-.004)-.021);
  rib=max(max(rib,abs(y-.003)-.014),.0205-a);
  d=near(d,part(max(cheeks,-min(window,rib)),PLATE));
  d=near(d,part(slab(side,.018,.021,-.008,.014,.023,.149,.002),RUBBER));
  float fins=box(vec3(a-.021,y-.003,cell(z-.039,.024)),vec3(.0018,.008,.005),.0008);
  d=near(d,part(max(fins,abs(z-.092)-.051),STEEL));
  d=near(d,part(slab(side,.020,.0225,.001,.005,.039,.151,.001),COPPER));
  d=near(d,part(slab(sled,.020,.026,-.021,-.012,-.048,.163,.0015),STEEL));
  d=near(d,part(rodx(sled-vec3(0.,-.003,.027),.006,.023,.026),RUBBER));
  d=near(d,part(hexz((sled-vec3(0.,-.003,.027)).zyx,.003,.025,.027),STEEL));
  d=near(d,part(slab(sled,.016,.024,.014,.022,.033,.142,.002),STEEL));
  d=near(d,part(slab(sled,.023,.025,.016,.020,.060,.114,.0006),COPPER));
  float clamp=slab(side,.014,.027,-.027,.033,.145,.167,.003);
  clamp=max(clamp,(a+y-.051)*.7071);
  d=near(d,part(clamp,STEEL));
  d=near(d,part(rodx(side-vec3(0.,-.004,.155),.008,.021,.032),PLATE));
  d=near(d,part(hexz((side-vec3(0.,-.004,.155)).zyx,.0047,.031,.033),STEEL));

#ifndef AIMED
  // The stock has a daylight slot above the cheek rail and a triangular toe.
  d=near(d,part(slab(p,-.015,.015,-.042,-.012,-.085,.168,.003),RUBBER));
  float beam=slab(p,-.016,.016,-.043,-.012,-.258,-.039,.002);
  float channel=slab(side,.012,.020,-.031,-.018,-.237,-.121,.003);
  d=near(d,part(max(beam,-channel),PLATE));
  d=near(d,part(slab(side,.012,.014,-.028,-.023,-.222,-.139,.001),STEEL));
  d=near(d,part(slab(p,-.014,.014,-.002,.007,-.256,-.051,.002),STEEL));
  d=near(d,part(slab(p,-.018,.018,-.020,.009,-.104,-.047,.003),PLATE));
  d=near(d,part(slab(p,-.019,.019,-.028,.010,-.094,-.082,.001),RUBBER));
  d=near(d,part(slab(p,-.010,.010,.006,.012,-.076,-.058,.001),STEEL));
  d=near(d,part(bar(p,vec2(-.181,-.037),vec2(-.249,-.087),.008,.013),STEEL));
  float heel=slab(p,-.020,.020,-.107,.018,-.268,-.238,.004);
  heel=max(heel,(y+z+.240)*.7071);
  d=near(d,part(heel,PLATE));
  d=near(d,part(slab(p,-.022,.022,-.104,.016,-.278,-.263,.004),RUBBER));
  d=near(d,part(rodx(side-vec3(0.,-.029,-.249),.005,.018,.022),STEEL));

#ifdef RIFLE_PROFILE
  d=near(d,profileGrip(p));
#else
  d=near(d,grip(p));
#endif
  d=near(d,part(bar(p,vec2(.025,-.037),vec2(.016,-.066),.0035,.004),STEEL));
  d=near(d,part(slab(p,-.006,.006,-.077,-.071,-.011,.081,.002),STEEL));
  d=near(d,part(slab(p,-.019,.019,-.054,-.026,.068,.174,.003),RUBBER));
  float buckle=slab(side,.014,.025,-.062,-.024,.048,.193,.003);
  buckle=max(buckle, (.071-z-(y+.062)*.98)*.7071);
  buckle=max(buckle, (z-.164-(y+.062)*.91)*.7071);
  d=near(d,part(buckle,PLATE));
  d=near(d,part(slab(side,.024,.026,-.045,-.034,.078,.167,.001),STEEL));
  d=near(d,part(rodx(side-vec3(0.,-.039,.158),.0045,.024,.028),RUBBER));
  d=near(d,part(slab(p,-.010,.010,-.146,-.045,.062,.075,.003),PLATE));
  d=near(d,part(bar(p,vec2(-.039,-.118),vec2(.073,-.142),.005,.010),STEEL));
#endif

  // High swept bridge over the return conductor. Wide panels and the four
  // vent cuts remain legible at the native inventory scale.
  d=near(d,part(rodz(p-vec3(0.,.016,0.),.010,.161,.337),RUBBER));
  float roof=slab(p,-.018,.018,.009,.038,.162,.342,.002);
  roof=max(roof,(a+y-.049)*.7071);
  roof=max(roof,(y-.038+(z-.215)*.212)*.976);
  float space=slab(side,.011,.023,.009,.025,.170,.292,.002);
  space=max(space,(y-.025+(z-.204)*.213)*.976);
  d=near(d,part(max(roof,-space),PLATE));
  float jacket=slab(p,-.020,.020,-.025,.015,.168,.556,.004);
  jacket=max(jacket,(a+y-.032)*.7071);
  float flute=slab(side,.015,.024,-.008,.007,.208,.392,.006);
  float louver=max(abs(cell(z+.36*y-.420,.024))-.005,abs(z-.467)-.047);
  louver=max(louver,max(abs(y-.002)-.010,.015-a));
  d=near(d,part(max(jacket,-min(flute,louver)),PLATE));
  d=near(d,part(slab(side,.014,.017,-.009,.012,.209,.520,.003),RUBBER));
  d=near(d,part(slab(side,.016,.018,-.002,.002,.236,.364,.001),COPPER));
  d=near(d,part(slab(p,-.010,.010,.013,.020,.296,.553,.001),STEEL));
  d=near(d,part(slab(p,-.022,.022,-.029,.018,.397,.416,.002),STEEL));
  d=near(d,part(slab(p,-.022,.022,-.030,.020,.538,.554,.002),STEEL));
  d=near(d,part(slab(p,-.023,.023,-.040,-.014,.235,.505,.004),RUBBER));
  d=near(d,part(slab(p,-.015,.015,-.043,-.037,.302,.423,.002),PLATE));
  d=near(d,part(slab(side,.020,.024,-.033,-.019,.266,.476,.002),PLATE));
  d=near(d,part(rodx(side-vec3(0.,-.026,.461),.0045,.022,.025),STEEL));

  // The lower tube terminates behind the aperture. It never emits a shot.
  vec3 ret=p+vec3(0.,.041,0.);
  d=near(d,part(rodz(ret,.010,.471,.667),PLATE));
  d=near(d,part(rodz(ret,.013,.513,.549),STEEL));
  d=near(d,part(rodz(ret,.012,.641,.671),STEEL));
  d=near(d,part(slab(p,-.015,.015,-.044,-.016,.503,.541,.002),RUBBER));
  d=near(d,part(hexz(p,.012,.541,.630),PLATE));
  d=near(d,part(rodz(p,.010,.626,.708),STEEL));
  d=near(d,part(rodz(p,.014,.634,.644),RUBBER));
  d=near(d,part(rodz(p,.012,.653,.663),COPPER));
  d=near(d,part(rodz(p,.013,.676,.706),PLATE));
  float fork=ringz(p,.011,.003,.703,.748);
  d=near(d,part(max(fork,-max(abs(y)-.004,.712-z)),STEEL));
#if RAIL == 0
  d=near(d,collectiveIron(p,.504));
#endif
  return d;
}
