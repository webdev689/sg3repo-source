// Fixed fore-cell and its lower lip. The front catch and twin contacts are
// visible above the recessed band. The power housing stays locked in place.
vec2 core(vec3 p){
 vec3 q=vec3(abs(p.x),p.yz);
 vec2 d=part(slab(p,-.024,.024,-.095,-.026,.217,.288,.003),PLATE);
 d=near(d,part(slab(q,.022,.025,-.093,-.034,.224,.286,.002),STEEL));
 float panel=slab(q,.024,.026,-.091,-.036,.234,.283,.0016);
 float score=abs(cell(p.z,.004))-.00065;
 d=near(d,vec2(panel+clamp(-score,0.,.00035),float(PLATE)+(score<0.?DARK:0.)));
 d=near(d,part(slab(q,.023,.026,-.093,-.035,.219,.232,.002),RUBBER));
 d=near(d,part(slab(q,.024,.028,-.070,-.043,.218,.231,.002),STEEL));
 d=near(d,part(max(slab(q,.027,.029,-.067,-.046,.221,.229,.0006),abs(cell(p.y,.004))-.0011),PLATE));
 d=near(d,part(slab(q,.024,.026,-.089,-.075,.223,.227,.0009),COPPER));
 d=near(d,part(slab(p,-.027,.027,-.096,-.091,.215,.290,.0015),STEEL));
 d=near(d,part(slab(p,-.026,.026,-.102,-.095,.216,.289,.001),RUBBER));
 d=near(d,part(slab(q,.025,.0265,-.100,-.098,.236,.277,.0005),PLATE));
 return near(d,part(max(slab(p,-.022,.022,-.104,-.101,.218,.287,.001),abs(cell(p.z-.216,.017))-.004),STEEL));
}
// As slim as the gun it sits in.
const float SLIM=.74;
vec2 solid(vec3 p){vec2 d=core(vec3(p.x/SLIM,p.yz));return vec2(d.x*SLIM,d.y);}
