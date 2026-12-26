// All three reservoirs hang from the same black socket, behind the grip. The paired
// registration bars and the blue level window stay readable at inventory scale.
vec2 solid(vec3 p) {
  float z = p.z - .106, x = abs(p.x), y = -p.y;
  vec3 q = vec3(x,y,z);
  vec2 d = part(box(q-vec3(0,.062,0),vec3(.015,.019,.043),.003),PLATE);
  // Three exposed valve bosses under the socket.
  vec3 port = vec3(p.x,y,cell(z+.013,.026));
  if (abs(z)<.039) {
    d=near(d,part(rody(port,.011,.038,.045),STEEL));
    d=near(d,part(rody(port,.007,.036,.039),RUBBER));
    d=near(d,part(rody(port,.0045,.035,.037),COPPER));
  }
  d=near(d,part(box(q-vec3(.015,.057,0),vec3(.001,.004,.033),.001),COPPER));
  d = near(d,part(box(q-vec3(0,.073,0),vec3(.02,.006,.055),.002),RUBBER));
#if OPEN == 1
  float w = .014, h = .168, b = .044;
  d = near(d,part(box(q-vec3(0,.121,0),vec3(.011,.046,.039),.004),GLASS));
  d = near(d,part(box(q-vec3(0,.136,0),vec3(.012,.027,.038),.003),COPPER));
  float cage = max(box(q-vec3(0,.122,0),vec3(w,.046,b),.005),
                   -box(q-vec3(0,.121,.008),vec3(.02,.031,.023),.005));
  d = near(d,part(cage,BRASS));
  if (x>.013 && z<-.023 && y>.091 && y<.126) d.y=float(PLATE);
#else
  bool deep = LONG > .15;
  float w = deep ? .022 : .018, h = deep ? .226 : .186, b = .054;
  vec3 c = vec3(0.,(h+.076)*.5,0.);
  float body = box(q-c,vec3(w,(h-.076)*.5,b),.005);
  int coat = BRASS;
  if (x > w-.003 && y>.083) {
    if (abs(abs(z+.024)-.011)<.0065 && y<.152 && y>.092) coat=PLATE;
    if (z<-.004 && y>.161) coat=RUBBER;
    if (z<-.016 && z>-.034 && y>.166 && y<.174) coat=CYAN;
    if (z>.013 && z<.031 && y>.12 && y<.173 &&
        mod(floor((z-.013)/.009)+floor(y/.009),2.)<1.) coat=PLATE;
  }
  d=near(d,part(body,coat));
  d=near(d,part(box(q-vec3(w,.132,.041),vec3(.001,.041,.005),.001),GLASS));
  d=near(d,part(box(q-vec3(w+.001,.147,.041),vec3(.001,.024,.004),.001),COPPER));
  if (deep) {
    d=near(d,part(box(q-vec3(0,.2,0),vec3(.024,.019,.056),.003),STEEL));
    d=near(d,part(box(q-vec3(0,.199,0),vec3(.025,.006,.057),.002),COPPER));
  }
#endif
  // A recessed charge spine is legible edge on during the exchange.
  d=near(d,part(box(q-vec3(0,.121,-b),vec3(.009,.032,.002),.001),RUBBER));
  d=near(d,part(box(q-vec3(0,.121,-b-.002),vec3(.005,.026,.001),.001),COPPER));
  d=near(d,part(box(q-vec3(0,.058,-.043),vec3(.009,.005,.0015),.001),COPPER));
  d=near(d,part(box(q-vec3(0,h,0),vec3(w+.001,.006,b+.001),.002),RUBBER));
  return d;
}
