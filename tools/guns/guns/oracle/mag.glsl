// Squat rear pressure pack. The ceramic spine terminates in a cross key.
// Each capacity uses the same pair of inset valves.
vec2 solid(vec3 p) {
  vec3 q=vec3(abs(p.x),-p.y,p.z-.106);
  vec2 d=part(slab(q,-.004,.015,.044,.088,-.039,.039,.003),STEEL);
  d=near(d,part(rody(p-vec3(0.,0.,.085),.012,-.048,-.031),RUBBER));
  d=near(d,part(rody(p-vec3(0.,0.,.127),.012,-.048,-.031),AMBER));
  d=near(d,part(slab(q,-.003,.021,.064,.078,-.055,.055,.002),RUBBER));
#if OPEN == 1
  float w=.015, h=.140, b=.044;
  float gate=slab(q,-.003,.019,.088,.124,-.028,.028,.004);
  d=near(d,part(max(slab(q,-.003,w,.076,h,-b,b,.004),-gate),BRASS));
  d=near(d,part(slab(q,-.003,.012,.080,.130,-.036,.036,.003),AMBER));
#else
  bool deep=LONG>.15;
  float w=deep?.023:.019, h=deep?.204:.157, b=.053;
  d=near(d,part(slab(q,-.004,w,.076,h,-b,b,.005),PLATE));
  d=near(d,part(slab(q,w-.002,w+.002,.078,h-.004,-.021,-.014,.001),BRASS));
  d=near(d,part(slab(q,w-.002,w+.002,.109,.116,-.049,.043,.001),BRASS));
  d=near(d,part(slab(q,w-.001,w+.003,.087,.103,.005,.043,.001),RUBBER));
  d=near(d,part(slab(q,w+.001,w+.004,.091,.099,.012,.024,.001),AMBER));
  if (deep) {
    d=near(d,part(slab(q,-.003,w+.003,.146,.191,-.057,.057,.004),STEEL));
    d=near(d,part(slab(q,-.003,w+.004,.156,.170,-.058,.058,.002),AMBER));
  }
#endif
  d=near(d,part(slab(q,-.003,w+.002,h-.008,h+.005,-b-.001,b+.001,.003),RUBBER));
  d=near(d,part(slab(q,-.003,.013,.082,h-.01,-b-.003,-b+.003,.001),AMBER));
  d=near(d,part(slab(q,-.003,.006,.093,h-.024,-b-.004,-b+.003,.001),BRASS));
  return d;
}
