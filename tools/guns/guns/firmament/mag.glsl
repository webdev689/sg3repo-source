// The knuckle-shaped ceramic front of each pressure cell forms the
// leading edge of the grip frame. A black strap protects the sight glass.
vec2 solid(vec3 p) {
  float y = -p.y, x = abs(p.x);
  float z = p.z - .106 + .28 * (y - .130);
  vec3 q = vec3(x,y,z);
  // A twin poppet and a rectangular key are visible as the full cell turns.
  vec3 valve = vec3(p.x, y, abs(p.z - .123) - .029);
  vec2 d = part(rody(valve, .014, .041, .066), STEEL);
  d = near(d, part(rody(valve, .010, .037, .043), RUBBER));
  d = near(d, part(rody(valve, .006, .036, .041), COPPER));
  d = near(d, part(slab(q, -.019,.019,.049,.079,-.047,.046,.003), PLATE));
  d = near(d, part(slab(q, .017,.020,.054,.065,-.038,.037,.002), COPPER));
#if OPEN == 1
  float w=.019, h=.165, b=.048;
#else
  float w=LONG > .15 ? .028 : .025, h=LONG > .15 ? .235 : .192, b=.055;
#endif
  // The front ribs are chamfered. They grow with the cell, not the socket.
  float cut = abs(cell(y-.074,.040));
  float jacket = slab(q,-w,w,.071,h,-b,b,.004);
  jacket = max(jacket,(z - b + .012 - .83*cut)*.74);
  d = near(d,part(jacket,BRASS));
  d = near(d,part(slab(q,-w-.002,w+.002,.069,.083,-b-.003,b+.003,.003),BRASS));
  d = near(d,part(slab(q,-w-.003,w+.003,h-.012,h+.003,-b-.004,b+.004,.003),PLATE));
  d = near(d,part(slab(q,-w,w,h+.002,h+.008,-b+.004,b-.004,.002),RUBBER));
  float zone = slab(q,w-.003,w+.003,.083,h-.011,-b+.005,.027,.002);
  float mat = float(RUBBER);
  if(z>.010 && abs(cell(y,.013))<.003) mat=float(PLATE);
  d = near(d,vec2(zone,mat));
  // Light cells have one continuous tube, standard and extended have a
  // guarded level window and a sight line on the edge facing the player.
#if OPEN == 1
  d = near(d,part(slab(q,w+.002,w+.005,.092,h-.019,-.030,.006,.002),STEEL));
  d = near(d,part(slab(q,w+.004,w+.006,.095,h-.022,-.025,.002,.001),COPPER));
#else
  d = near(d,part(slab(q,w+.002,w+.005,.090,h-.019,-.039,-.014,.002),PLATE));
  d = near(d,part(slab(q,w+.004,w+.006,.096,h-.025,-.034,-.020,.001),COPPER));
  if (LONG > .15) {
    d = near(d,part(slab(q,w+.002,w+.006,.098,h-.027,-.008,.002,.001),COPPER));
    d = near(d,part(slab(q,-w-.006,w+.006,.151,.166,-b-.003,b-.008,.002),STEEL));
    d = near(d,part(slab(q,.022,w+.007,.154,.163,-.034,-.020,.001),BRASS));
  }
#endif
  d = near(d,part(slab(q,-.015,.015,.086,h-.014,-b-.003,-b+.002,.002),RUBBER));
  d = near(d,part(slab(q,-.009,.009,.094,h-.021,-b-.005,-b-.002,.001),COPPER));
  d = near(d,part(slab(q,-.013,.013,.129,.135,-b-.006,-b,.001),STEEL));
  return d;
}
