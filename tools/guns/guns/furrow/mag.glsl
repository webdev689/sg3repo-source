// Slidable charge cell. The outer saddle stays on the rifle during cycling.
vec2 solid(vec3 p) {
  float h=LONG>.15 ? .178 : (OPEN==1 ? .120 : .139);
  float w=LONG>.15 ? .018 : (OPEN==1 ? .014 : .016);
  vec3 s=vec3(abs(p.x),p.y,p.z);
  vec2 d=part(slab(p,-.012,.012,-.054,-.022,.087,.159,.003),PLATE);
  d=near(d,part(slab(s,.011,.014,-.049,-.030,.095,.151,.002),COPPER));
  float cellbox=slab(p,-w,w,-h,-.046,.078,.166,.004);
  float socket=slab(s,w-.004,w+.002,-h+.019,-.071,.094,.148,.003);
  d=near(d,part(max(cellbox,-socket),RUBBER));
  d=near(d,part(slab(s,w-.005,w-.002,-h+.020,-.072,.094,.148,.001),PLATE));
  float fins=slab(s,w-.003,w+.0005,-h+.025,-.079,.127,.140,.001);
  d=near(d,part(max(fins,abs(cell(p.y+.079,.016))-.0045),COPPER));
  d=near(d,part(slab(s,w-.003,w+.001,-h+.024,-.073,.099,.119,.0015),STEEL));
  d=near(d,part(slab(s,w-.003,w+.001,-h+.010,-.054,.151,.161,.0008),STEEL));
  d=near(d,part(slab(p,-w-.002,w+.002,-h-.006,-h+.009,.075,.169,.002),PLATE));
  d=near(d,part(slab(p,-w,w,-h-.008,-h-.004,.082,.162,.001),RUBBER));
#if OPEN == 1
  d=near(d,part(slab(s,w,w+.003,-.096,-.062,.083,.090,.001),COPPER));
#else
  if (LONG>.15) d=near(d,part(slab(p,-.021,.021,-.156,-.145,.072,.174,.002),STEEL));
#endif
  return d;
}
