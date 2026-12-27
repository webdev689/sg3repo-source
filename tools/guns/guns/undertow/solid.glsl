// Undertow. The graphite casting has three real openings for the guard,
// the support loop and the fingers. All three are visible in the flat icon.
const vec2 WEB[8]=vec2[8](
 vec2(.092,-.023),vec2(.235,-.023),vec2(.229,-.078),vec2(.214,-.088),
 vec2(.214,-.151),vec2(.112,-.151),vec2(.064,-.112),vec2(.108,-.057));
const vec2 GRIPPAD[8]=vec2[8](
 vec2(.116,-.034),vec2(.155,-.036),vec2(.164,-.065),vec2(.159,-.123),
 vec2(.152,-.146),vec2(.114,-.146),vec2(.070,-.112),vec2(.112,-.056));
vec2 stud(vec3 p,float x,float y,float z) {
 vec3 q=p-vec3(x,y,z);
 vec2 d=part(rodx(q,.005,-.002,.002),RUBBER);
 return near(d,part(hexz(q.zyx,.0027,.001,.003),STEEL));
}
vec2 frame(vec3 p) {
 vec3 q=vec3(abs(p.x),p.yz);
 // A rounded rectangular loop in front of the trigger, with a red release.
 float deck=slab(p,-.020,.020,-.031,-.011,.093,.405,.002);
 float beam=slab(p,-.012,.012,-.080,-.023,.222,.311,.008);
 float opening=slab(p,-.027,.027,-.072,-.032,.230,.302,.019);
 vec2 d=part(min(deck,max(beam,-opening)),PLATE);
 d=near(d,part(bar(p,vec2(.263,-.032),vec2(.292,-.032),.004,.009),HOT));
 d=near(d,part(bar(p,vec2(.290,-.031),vec2(.298,-.040),.003,.008),HOT));
 // The blue trigger is inside the opening, just forward of the curled index.
 float ring=rodx(p-vec3(0.,-.050,.199),.029,-.034,.034);
 float loop=slab(p,-.031,.031,-.140,-.081,.165,.205,.019);
 float shell=prism(p.zyx,WEB,-.016,.016);
 shell=max(shell,(abs(p.x)-.010-max(.175-p.z,0.))*.7071);
 d=near(d,part(max(shell,-min(ring,loop)),PLATE));
 d=near(d,part(bar(p,vec2(.210,-.029),vec2(.216,-.057),.005,.007),AMBER));
 d=near(d,part(bar(p,vec2(.216,-.056),vec2(.212,-.061),.004,.006),AMBER));
 d=near(d,part(slab(q,.014,.022,-.033,-.017,.144,.170,.002),STEEL));
 d=near(d,part(slab(q,.021,.024,-.030,-.019,.147,.164,.001),BRASS));
 // Recessed black palm pad, keyed heel and an inlaid two-pin strap.
 d=near(d,part(prism(p.zyx,GRIPPAD,-.019,.019),RUBBER));
 vec3 rib=q;rib.y=cell(q.y+.28*q.z,.005);
 float ribs=max(slab(rib,.018,.020,-.001,.001,.113,.145,.0005),abs(q.y+.059)-.016);
 d=near(d,part(ribs,PLATE));
 vec3 link=q-vec3(0.,-.114,.139);
 link.zy=turn(.44)*link.zy;
 d=near(d,part(slab(link,.018,.022,-.021,.021,-.010,.010,.008),BRASS));
 link.y=abs(link.y)-.011;
 d=near(d,part(rodx(link,.005,.021,.023),STEEL));
 d=near(d,part(slab(q,.018,.020,-.116,-.112,.084,.116,.0007),BRASS));
 d=near(d,part(slab(q,.018,.020,-.131,-.097,.098,.102,.0007),BRASS));
 d=near(d,stud(q,.010,-.079,.219));
 d=near(d,stud(q,.010,-.142,.207));
 d=near(d,stud(q,.020,-.023,.340));
 return d;
}
vec2 nose(vec3 p) {
 vec3 q=vec3(abs(p.x),p.yz);
 // Squared shroud with a recessed vertical pressure window.
 float apron=slab(p,-.028,.028,-.018,.020,.306,.407,.003);
 float vent=slab(q,.018,.033,-.012,.014,.384,.398,.006);
 float bore=rodz(p,.013,.393,.434);
 vec2 d=part(max(apron,-min(bore,vent)),STEEL);
 d=near(d,part(slab(q,.017,.022,-.012,.014,.383,.399,.002),RUBBER));
 d=near(d,part(slab(q,.021,.023,-.005,.006,.388,.394,.002),HOT));
 d=near(d,part(ringz(p,.017,.005,.402,.424),RUBBER));
 d=near(d,part(ringz(p,.018,.002,.420,.424),STEEL));
 float fin=abs(cell(p.y,.004))-.0006;
 d=near(d,part(max(slab(q,.027,.029,-.015,.017,.314,.377,.0004),fin),PLATE));
 float pad=abs(cell(p.z,.005))-.0012;
 d=near(d,part(max(slab(q,.019,.024,-.029,-.018,.371,.406,.0005),pad),RUBBER));
 d=near(d,part(slab(q,.019,.023,-.030,-.018,.353,.364,.001),BRASS));
 // Raised black compressor cage with a red valve and two parallel skids.
 d=near(d,part(slab(p,-.024,.024,.018,.044,.304,.407,.002),PLATE));
 d=near(d,part(slab(q,.023,.025,.023,.040,.344,.403,.001),RUBBER));
 d=near(d,part(slab(q,.024,.026,.030,.033,.349,.400,.0006),STEEL));
 d=near(d,part(slab(q,.010,.016,.042,.046,.319,.406,.001),STEEL));
 d=near(d,part(slab(p,-.006,.006,.043,.045,.322,.377,.0005),RUBBER));
 d=near(d,part(rodx(p-vec3(0.,.026,.401),.005,-.027,.027),HOT));
 d=near(d,part(slab(p,-.005,.005,.043,.052,.394,.405,.001),RUBBER));
 return near(d,part(slab(p,-.0025,.0025,.047,.051,.393,.395,.0006),HOT));
}
vec2 slide(vec3 p) {
 vec3 q=vec3(abs(p.x),p.yz);
 float top=slab(p,-.026,.026,-.016,.022,.095,.309,.0025);
 top=max(top,(q.x+p.y-.044)*.7071);
 float bed=slab(p,-.022,.022,.012,.035,.220,.305,.001);
 vec2 d=part(max(top,-bed),BRASS);
 d=near(d,part(slab(p,-.021,.021,.011,.016,.221,.304,.001),RUBBER));
 // Spring-loaded cobalt lock backs off to expose the two fill ports.
 d=near(d,part(slab(p,-.023,.023,.020,.032,.195-pull,.226-pull,.002),PLATE));
 d=near(d,part(slab(q,.014,.022,.031,.034,.198-pull,.222-pull,.001),AMBER));
 d=near(d,part(slab(p,-.009,.009,.031,.034,.205-pull,.215-pull,.0005),BRASS));
 vec3 valve=q-vec3(.009,0.,.277);
 d=near(d,part(rody(valve,.006,.014,.019),AMBER));
 // A flush inspection strip. Three diagonal pressure marks and a dot matrix.
 d=near(d,part(slab(q,.025,.027,-.009,.016,.106,.172,.001),RUBBER));
 for(int i=0;i<3;i++) {
   float z=.135+.013*float(i);
   d=near(d,part(bar(vec3(q.x-.027,q.yz),vec2(z,.011),vec2(z+.007,.004),.002,.001),BRASS));
   d=near(d,part(bar(vec3(q.x-.027,q.yz),vec2(z+.007,.004),vec2(z,-.004),.002,.001),BRASS));
 }
 vec3 check=q-vec3(0.,.003,.119);
 d=near(d,part(rodx(check,.003,.026,.028),BRASS));
 d=near(d,part(rodx(vec3(check.x,abs(check.y)-.006,abs(check.z)-.006),.0026,.026,.028),BRASS));
 // Panel join and stencilled gauge.
 d=near(d,part(slab(q,.025,.0265,-.014,.018,.192,.194,.0003),STEEL));
 d=near(d,part(slab(q,.025,.027,-.009,-.007,.204,.253,.0003),PLATE));
 d=near(d,part(slab(q,.025,.027,-.004,.011,.283,.292,.0005),PLATE));
 d=near(d,part(slab(q,.025,.027,.004,.011,.265,.284,.0005),PLATE));
 d=near(d,part(slab(q,.025,.027,-.006,.002,.257,.265,.0004),PLATE));
 // Four ceramic seals in a red heel block, legible from the firing hand.
 d=near(d,part(slab(p,-.021,.021,-.014,.018,.081,.098,.003),HOT));
 d=near(d,part(slab(p,-.019,.019,-.013,.017,.079,.083,.002),RUBBER));
 vec3 seal=vec3(q.x-.007,abs(q.y-.002)-.006,p.z);
 d=near(d,part(rodz(seal,.004,.077,.081),BRASS));
 d=near(d,part(slab(p,-.006,.006,-.002,.006,.064,.081,.001),PLATE));
 // Low, open rear gate for the integral holographic sight.
 d=near(d,part(slab(p,-.023,.023,.021,.031,.109,.150,.002),RUBBER));
 d=near(d,part(slab(p,-.016,.016,.024,.028,.107,.111,.0007),AMBER));
#if RAIL==1
 // The lock slides back underneath, so the rail stands clear of it on the one block.
 d=near(d,part(slab(p,-.016,.016,.028,.036,.109,.150,.0015),PLATE));
 d=near(d,part(slotted(p-vec3(0.,.0108,0.),.0240,.109,.192),PLATE));
#else
 float gate=slab(q,.010,.023,.028,.046,.111,.130,.001);
 d=near(d,part(max(gate,(q.x+p.y-.063)*.7071),PLATE));
 d=near(d,part(slab(q,.012,.017,.038,.043,.109,.112,.0008),BRASS));
 d=near(d,part(slab(q,.021,.024,.030,.038,.115,.124,.0008),AMBER));
#endif
 d=near(d,part(slab(q,.014,.018,.021,.024,.151,.191,.0008),STEEL));
 return d;
}
vec2 solid(vec3 p) {
 vec2 d=slide(p);
 if(p.y<.004) d=near(d,frame(p));
 if(p.z>.277) d=near(d,nose(p));
 return d;
}
