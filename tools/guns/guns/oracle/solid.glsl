// Oracle. One long pressure lance, the reservoir behind the firing hand,
// and a recirculation block ahead of it. The two sling loops are open.
// Grazing rays can run nearly parallel to the foredeck before reaching
// the far collar. Allow them to converge instead of losing a strip of barrel.
#define MARCH_STEPS 220

vec2 swivel(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  vec2 d = part(slab(q,.025,.043,-.024,.016,-.021,.021,.005), RUBBER);
  d=near(d,part(rodx(q,.012,.039,.047),STEEL));
  d=near(d,part(slab(q,.046,.048,-.006,.006,-.006,.006,.001),AMBER));
  q.zy=turn(-.31)*q.zy;
  float tab=slab(q,.036,.043,-.076,-.009,-.022,.022,.003);
  float hole=slab(q,.031,.050,-.068,-.047,-.015,.015,.001);
  return near(d,part(max(tab,-hole),STEEL));
}

vec2 shoulder(vec3 p) {
  vec3 q = vec3(abs(p.x),p.yz);
  vec2 d=part(slab(p,-.028,.028,-.054,.024,-.319,-.038,.006),RUBBER);
  d=near(d,part(slab(p,-.033,.033,-.137,.039,-.337,-.306,.006),RUBBER));
  d=near(d,part(slab(p,-.031,.031,-.128,-.038,-.310,-.269,.004),PLATE));
  d=near(d,part(slab(q,.029,.034,-.115,-.083,-.317,-.301,.002),STEEL));
  // Enamel cheekpiece wraps around the breech with a recessed sight glass.
  float cheek = slab(p,-.033,.033,-.060,.033,-.264,-.082,.006);
  cheek=max(cheek,(p.z-.3*p.y+.084)*.95);
  float pane=slab(q,.024,.040,-.043,-.026,-.214,-.134,.003);
  float bed=slab(q,.027,.040,-.009,.014,-.225,-.111,.003);
  d=near(d,part(max(cheek,-min(pane,bed)),AMBER));
  d=near(d,part(slab(q,.027,.031,-.043,-.027,-.213,-.135,.002),RUBBER));
  d=near(d,part(slab(q,.030,.032,-.039,-.031,-.207,-.170,.001),GLASS));
  d=near(d,part(slab(q,.026,.038,.001,.016,-.197,-.115,.003),STEEL));
  d=near(d,part(slab(q,.036,.039,.005,.014,-.183,-.118,.001),BRASS));
  d=near(d,part(slab(p,-.029,.029,-.071,-.051,-.247,-.119,.004),PLATE));
  // Registration stripe runs from the player's cheek to the two lock lights.
  d=near(d,part(slab(q,.013,.021,.031,.034,-.249,-.094,.001),BRASS));
  d=near(d,part(slab(p,-.030,.030,.020,.034,-.093,-.011,.001),PLATE));
  d=near(d,part(slab(q,.005,.017,.033,.036,-.083,-.053,.001),AMBER));
  return near(d,swivel(p-vec3(0.,-.016,-.285)));
}

vec2 action(vec3 p) {
  vec3 q=vec3(abs(p.x),p.yz);
  vec2 d=part(slab(p,-.025,.025,-.060,.026,-.097,.264,.004),RUBBER);
  d=near(d,part(slab(p,-.029,.029,.003,.029,-.077,.208,.003),PLATE));
  d=near(d,part(slab(q,.022,.032,-.058,-.027,-.072,.202,.003),PLATE));
  d=near(d,part(slab(q,.032,.034,-.051,-.042,.089,.160,.001),STEEL));
  d=near(d,part(slab(q,.032,.035,-.041,-.032,.134,.178,.001),BRASS));
  d=near(d,part(slab(q,.032,.035,-.049,-.039,.173,.192,.001),BRASS));
  // A short cobalt shuttle runs in a black race, with a forked locking tab.
  vec3 u=q-vec3(0.,0.,.063-pull);
  d=near(d,part(slab(q,.023,.032,-.024,.007,-.073,.136,.002),RUBBER));
  d=near(d,part(slab(u,.030,.038,-.021,.004,-.042,.043,.002),AMBER));
  d=near(d,part(slab(u,.035,.055,-.020,-.003,-.016,.052,.002),AMBER));
  d=near(d,part(slab(u,.049,.057,-.016,-.005,.033,.049,.001),BRASS));
  d=near(d,part(slab(q,.025,.034,-.024,.021,.135,.189,.003),STEEL));
  // Compact trapezoidal pump ahead of the trigger opening.
  float tank=slab(p,-.029,.029,-.149,-.043,.066,.234,.007);
  tank=max(tank,(-p.z+.58*p.y+.115)*.85);
  d=near(d,part(tank,RUBBER));
  float cover=slab(q,.027,.032,-.136,-.061,.083,.220,.004);
  cover=max(cover,(-p.z+.58*p.y+.127)*.85);
  d=near(d,part(cover,PLATE));
  vec3 knob=vec3(q.x,p.y+.083,p.z-.122);
  knob.zy=turn(.30)*knob.zy;
  d=near(d,part(slab(knob,.029,.035,-.020,.020,-.024,.024,.002),RUBBER));
  d=near(d,part(slab(vec3(knob.xy,abs(knob.z)),.033,.038,-.010,.012,.004,.017,.002),AMBER));
  d=near(d,part(slab(q,.031,.033,-.116,-.110,.171,.202,.001),STEEL));
  return d;
}

vec2 foredeck(vec3 p) {
  vec3 q=vec3(abs(p.x),p.yz);
  // A stepped top channel, four open cooling slots and the lower grip pad.
  float shell=slab(p,-.031,.031,-.052,.031,.174,.650,.005);
  shell=max(shell,(p.z-.66*p.y-.639)*.83);
  float track=slab(p,-.015,.015,.020,.045,.282,.515,.004);
  vec3 rib=vec3(q.xy,cell(p.z-.292,.044));
  float slots=max(slab(rib,.024,.037,-.037,-.006,-.009,.009,.003),abs(p.z-.380)-.085);
  vec2 d=part(max(shell,-min(track,slots)),PLATE);
  d=near(d,part(slab(p,-.026,.026,-.046,-.002,.284,.478,.003),RUBBER));
  d=near(d,part(slab(p,-.013,.013,.019,.023,.293,.503,.002),RUBBER));
  d=near(d,part(slab(q,.015,.024,.029,.033,.212,.508,.001),STEEL));
  d=near(d,part(slab(p,-.026,.026,-.061,-.042,.235,.572,.005),RUBBER));
  d=near(d,part(slab(q,.030,.034,-.025,.025,.200,.277,.004),RUBBER));
  d=near(d,part(slab(q,.031,.035,.003,.018,.239,.249,.001),AMBER));
  float shoe=slab(p,-.030,.030,-.092,-.032,.488,.660,.004);
  shoe=max(shoe,(p.z+.44*p.y-.622)*.91);
  d=near(d,part(shoe,RUBBER));
  d=near(d,part(slab(q,.027,.032,-.085,-.066,.523,.618,.002),PLATE));
  d=near(d,part(slab(q,.031,.034,-.082,-.075,.530,.557,.001),BRASS));
  d=near(d,swivel(p-vec3(0.,-.006,.526)));
  d=near(d,part(slab(p,-.027,.027,.022,.038,.545,.661,.003),STEEL));
  d=near(d,part(slab(p,-.026,.026,.037,.040,.568,.581,.001),BRASS));
  return d;
}

vec2 lance(vec3 p) {
  vec3 q=vec3(abs(p.x),p.yz);
  vec2 d=part(rodz(p,.024,.618,.772),STEEL);
  d=near(d,part(rodz(p,.029,.611,.669),RUBBER));
  d=near(d,part(rodz(p,.021,.761,.920),PLATE));
  d=near(d,part(conez(p,.021,.016,.918,.950),PLATE));
  d=near(d,part(rodz(p,.016,.947,1.109),RUBBER));
  d=near(d,part(rodz(p,.018,.963,.971),STEEL));
  d=near(d,part(rodz(p,.018,.979,.985),BRASS));
  d=near(d,part(rodz(p,.018,.992,.998),STEEL));
  d=near(d,part(rodz(p,.024,1.068,1.105),STEEL));
  // Split square terminal with a deeply inset ceramic pressure key.
  float shell=slab(p,-.028,.028,-.026,.026,1.086,1.195,.004);
  float port=slab(q,.016,.033,-.015,.015,1.085,1.174,.002);
  d=near(d,part(max(max(shell,-port),-rodz(p,.015,1.075,1.208)),PLATE));
  d=near(d,part(slab(q,.018,.026,-.013,.013,1.105,1.133,.002),AMBER));
  d=near(d,part(slab(q,.025,.028,-.006,.006,1.117,1.127,.001),BRASS));
  d=near(d,part(slab(p,-.023,.023,.024,.034,1.083,1.173,.002),STEEL));
  return near(d,part(ringz(p,.017,.004,1.174,1.194),RUBBER));
}

vec2 solid(vec3 p) {
  vec2 d=near(shoulder(p),action(p));
  d=near(d,foredeck(p));
  d=near(d,lance(p));
  d=near(d,sights(p));
#ifdef MOVED
  vec3 h=p+vec3(0.,.035,0.);
#ifdef RIFLE_PROFILE
  d=near(d,profileGrip(h));
#else
  d=near(d,grip(h));
#endif
  d=near(d,part(slab(p,-.015,.015,-.079,-.051,-.056,.002,.003),RUBBER));
  d=near(d,part(bar(p,vec2(.039,-.054),vec2(.019,-.091),.007,.008),STEEL));
#endif
  return d;
}
