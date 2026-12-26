// Captive heat sink between the two receiver lugs. Flush, no box magazine.
vec2 solid(vec3 p){
 vec3 q=vec3(abs(p.x),p.yz);
 vec2 d=part(slab(p,-.031,.031,-.086,-.033,.044,.152,.005),RUBBER);
 d=near(d,part(slab(q,.029,.034,-.083,-.071,.050,.146,.002),STEEL));
 d=near(d,part(slab(q,.031,.033,-.068,-.058,.052,.144,.002),PLATE));
 d=near(d,part(slab(q,.032,.034,-.066,-.063,.063,.116,.001),COPPER));
 return near(d,part(slab(p,-.026,.026,-.089,-.083,.055,.139,.002),PLATE));
}
