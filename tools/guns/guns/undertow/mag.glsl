// High caliber has a short blue cap with two gauges. Quickdraw carries
// a taller third chamber and a dark band around the valve end.
vec2 solid(vec3 p) {
  bool tall=LONG>.15;
  float w=tall?.021:.020,h=tall?.019:.014,b=tall?.039:.036;
  vec3 q=vec3(abs(p.x),p.yz);
  vec2 d=part(slab(p,-w,w,-.014,h,-b,b,.003),AMBER);
  d=near(d,part(slab(p,-.014,.014,-.018,-.013,-.030,.029,.002),PLATE));
  d=near(d,part(slab(p,-w-.001,w+.001,-.014,h,-b,-b+.007,.001),tall?RUBBER:AMBER));
  for(int i=0;i<3;i++){
    if(i==2&&!tall)break;
    float y=h-.006-.006*float(i);
    d=near(d,part(slab(q,w-.001,w+.001,y-.0016,y+.0016,-.020,.030,.0006),BRASS));
  }
  d=near(d,part(slab(q,.007,.012,h-.001,h+.001,-.021,.031,.0006),BRASS));
  d=near(d,part(slab(p,-.014,.014,h-.001,h+.002,-.030,-.025,.001),PLATE));
  d=near(d,part(rodz(p,.010,b-.003,b+.003),STEEL));
  d=near(d,part(rodz(p,.006,b+.002,b+.004),GLASS));
  d=near(d,part(slab(p,-.013,.013,-.006,.008,-b-.001,-b+.002,.002),RUBBER));
  d=near(d,part(slab(p,-.008,.008,-.003,.005,-b-.002,-b,.001),AMBER));
  return d;
}
