// Fixed photonic accumulator. The inspection slot exposes three ceramic
// jackets, with a captive lock wheel set low on the rear corner.
vec2 core(vec3 p){
 vec3 q=vec3(abs(p.x),p.yz);
 vec2 d=part(slab(p,-.040,.040,-.177,-.045,.056,.177,.016),RUBBER);
 float win=slab(q,.028,.064,-.134,-.070,.115,.159,.007);
 float casting=slab(p,-.047,.047,-.174,-.055,.059,.172,.014);
 d=near(d,part(max(casting,-win),PLATE));
 d=near(d,part(slab(p,-.049,.049,-.065,-.046,.054,.177,.004),STEEL));
 d=near(d,part(slab(p,-.047,.047,-.069,-.064,.061,.170,.001),RUBBER));
 d=near(d,part(max(slab(q,.034,.049,-.137,-.067,.112,.162,.007),-win),STEEL));
 vec3 tube=vec3(q.x-.039,p.y+.102-clamp(floor((p.y+.112)/.020),-1.,1.)*.020,p.z);
 d=near(d,part(rodz(tube,.008,.108,.166),STEEL));
 d=near(d,part(rodz(tube,.0086,.121,.151),COPPER));
 d=near(d,part(rodz(tube,.009,.142,.147),BRASS));
 d=near(d,part(slab(tube,.0075,.0095,-.002,.002,.123,.141,.001),BEAD));
 vec3 hub=q-vec3(0.,-.147,.086);
 d=near(d,part(rodx(hub,.029,.034,.049),RUBBER));
 d=near(d,part(rodx(hub,.024,.045,.051),STEEL));
 d=near(d,part(rodx(hub,.020,.050,.052),PLATE));
 d=near(d,part(rodx(hub,.013,.051,.053),STEEL));
 d=near(d,part(hexz(hub.zyx,.006,.052,.054),RUBBER));
 d=near(d,part(slab(q,.045,.048,-.116,-.080,.073,.099,.003),RUBBER));
 d=near(d,part(slab(q,.047,.049,-.112,-.084,.077,.095,.002),PLATE));
 float skirt=slab(p,-.048,.048,-.182,-.150,.064,.171,.011);
 d=near(d,part(max(skirt,abs(cell(p.z+.003,.026))-.0045),STEEL));
 return d;
}
// As slim as the gun it sits in.
const float SLIM=.70;
vec2 solid(vec3 p){vec2 d=core(vec3(p.x/SLIM,p.yz));return vec2(d.x*SLIM,d.y);}
