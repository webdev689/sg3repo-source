// The ceramic contact plate is captive in the rifle. A twin window reveals
// the charged stack only when the plate pivots clear of the receiver.
vec2 solid(vec3 p) {
  float h=LONG>.15 ? .176 : (OPEN==1 ? .118 : .144);
  float w=LONG>.15 ? .019 : (OPEN==1 ? .015 : .018);
  vec3 q=vec3(abs(p.x),p.yz);
  vec2 d=part(slab(p,-.013,.013,-.063,-.034,.069,.184,.003),RUBBER);
  d=near(d,part(slab(q,.012,.014,-.052,-.038,.077,.148,.001),COPPER));
  float case_=slab(p,-w,w,-h,-.048,.062,.192,.003);
  float windows=slab(q,w-.006,w+.007,-h+.034,-.043,.078,.130,.002);
  windows=max(windows,.005-abs(p.z-.104));
  d=near(d,part(max(case_,-windows),PLATE));
  d=near(d,part(slab(q,w-.005,w-.003,-h+.031,-.046,.077,.135,.0015),RUBBER));
  d=near(d,part(slab(q,w-.004,w-.002,-h+.041,-.056,.082,.126,.001),COPPER));
  d=near(d,part(slab(q,w-.004,w+.003,-h+.003,-.052,.148,.188,.0016),STEEL));
  d=near(d,part(slab(q,w+.002,w+.004,-h+.019,-.068,.158,.178,.001),RUBBER));
  d=near(d,part(slab(q,w+.003,w+.005,-h+.031,-.075,.165,.173,.001),COPPER));
  d=near(d,part(slab(p,-w-.002,w+.002,-h-.003,-h+.009,.060,.193,.0025),RUBBER));
  d=near(d,part(slab(p,-w-.002,w+.002,-h-.008,-h+.006,.147,.195,.002),STEEL));
  if (LONG>.15) d=near(d,part(slab(q,w-.002,w+.002,-.146,-.132,.064,.151,.001),STEEL));
  return d;
}
