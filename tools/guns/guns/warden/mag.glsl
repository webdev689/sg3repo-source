// One axial fluid cell. The jacket window looks straight onto the liquid.
// The long cell gains a rear collar. The light one has an open cage.
vec2 solid(vec3 p) {
  float tail = LONG > .15 ? -.079 : -.06;
  vec2 d=part(rodz(p,.023,tail+.008,.077),COPPER);
  d=near(d,part(rodz(p,.019,.074,.09),STEEL));
  d=near(d,part(rodz(p,.013,.088,.095),RUBBER));
  d=near(d,part(rodz(p,.025,.053,.076),BRASS));
  d=near(d,part(rodz(p,.026,.061,.068),PLATE));
  d=near(d,part(rodz(p,.026,tail,tail+.021),STEEL));
  d=near(d,part(rodz(p,.027,tail+.009,tail+.016),BRASS));
  d=near(d,part(rodz(p,.019,tail-.003,tail+.004),RUBBER));
  d=near(d,part(rodz(p,.013,tail-.005,tail),COPPER));
  d=near(d,part(slab(p,-.008,.008,-.002,.002,tail-.006,tail-.004,.0005),BRASS));
#if OPEN == 1
  vec3 q=vec3(abs(p.xy),p.z);
  d=near(d,part(slab(q,.012,.021,.012,.021,-.046,.056,.003),BRASS));
  d=near(d,part(rodz(p,.025,.004,.011),STEEL));
#else
  d=near(d,part(rodz(p,.024,-.041,-.029),PLATE));
  d=near(d,part(rodz(p,.024,.028,.033),PLATE));
  if (LONG > .15) {
    d=near(d,part(rodz(p,.026,-.055,-.038),BRASS));
    d=near(d,part(rodz(p,.025,.039,.045),STEEL));
  }
#endif
  return d;
}
