// Captive power unit. A stepped armor plate protects the charge gauge and
// leaves a diagonal strip of the black, ribbed heat sink visible.
vec2 core(vec3 p){
 vec3 q=vec3(abs(p.x),p.yz);
 vec2 d=part(slab(p,-.028,.028,-.160,-.040,.052,.146,.006),RUBBER);
 d=near(d,part(slab(p,-.032,.032,-.081,-.044,.050,.149,.003),PLATE));
 d=near(d,part(slab(p,-.031,.031,-.163,-.152,.055,.143,.003),STEEL));
 d=near(d,part(slab(p,-.030,.030,-.166,-.160,.059,.139,.0015),RUBBER));
 float diagonal=p.y+.110+.86*max(0.,p.z-.086);
 float panel=slab(q,.024,.031,-.154,-.078,.054,.132,.003);
 d=near(d,part(max(panel,.002-diagonal),PLATE));
 d=near(d,part(max(panel+.0007,diagonal+.003),STEEL));
 d=near(d,part(slab(q,.028,.032,-.150,-.084,.134,.142,.001),RUBBER));
 d=near(d,part(max(slab(q,.028,.033,-.147,-.087,.135,.142,.001),abs(cell(p.y,.009))-.002),PLATE));
 d=near(d,part(slab(q,.030,.032,-.126,-.086,.108,.126,.001),RUBBER));
 d=near(d,part(slab(q,.031,.033,-.122,-.089,.113,.121,.001),COPPER));
 d=near(d,part(max(slab(q,.0325,.0335,-.122,-.089,.115,.119,.0003),abs(cell(p.y+.001,.008))-.0026),BEAD));
 d=near(d,part(slab(q,.030,.033,-.101,-.088,.063,.078,.001),STEEL));
 d=near(d,part(slab(q,.032,.0335,-.098,-.091,.066,.075,.0005),RUBBER));
 d=near(d,part(rodx(q-vec3(0.,-.141,.072),.006,.029,.032),RUBBER));
 d=near(d,part(hexz((q-vec3(0.,-.141,.072)).zyx,.003,.031,.033),PLATE));
 return d;
}
// As slim as the gun it sits in.
const float SLIM=.76;
vec2 solid(vec3 p){vec2 d=core(vec3(p.x/SLIM,p.yz));return vec2(d.x*SLIM,d.y);}
