// A low transverse charge bank under the breech. The three sizes sit flush
// against the same stop. A heat sink is visible on the expanded pack.
vec2 solid(vec3 p) {
  bool large = LONG>.15;
  float h=large?.079:(OPEN==1?.054:.063);
  float w=large?.023:(OPEN==1?.018:.021);
  vec3 s=vec3(abs(p.x),p.y,p.z);
  vec2 d=part(slab(p,-.016,.016,-.043,-.024,.071,.187,.002),STEEL);
  float bank=slab(p,-w,w,-h,-.036,.068,.191,.004);
  bank=max(bank,(p.z-p.y-.179-h)*.707);
  d=near(d,part(bank,PLATE));
  d=near(d,part(slab(s,w-.002,w+.001,-h+.005,-.040,.082,.152,.001),RUBBER));
  d=near(d,part(slab(s,w,w+.002,-.048,-.042,.092,.141,.001),COPPER));
  d=near(d,part(slab(p,-w,w,-h-.004,-h+.004,.073,.171,.002),RUBBER));
  d=near(d,part(slab(s,w-.003,w+.002,-h,-.036,.075,.083,.001),STEEL));
  if(large){
    float sink=slab(s,.022,.0255,-.074,-.055,.083,.156,.001);
    d=near(d,part(max(sink,abs(cell(p.z+.004,.016))-.0045),STEEL));
  }
#if OPEN == 1
  d=near(d,part(slab(p,-.018,.018,-h-.005,-h-.002,.103,.161,.001),COPPER));
#endif
  return d;
}
