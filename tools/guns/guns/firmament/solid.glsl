// Firmament. A continuous ceramic jacket over two inspection ports and
// a separate bottom skid. The frame behind the grip is open to the light.
vec2 stock(vec3 p) {
  vec3 q = vec3(abs(p.x),p.yz);
  // The upright heel closes the thumbhole and houses the return bottle.
  float butt = slab(p,-.033,.033,-.183,.030,-.343,-.209,.008);
  butt = max(butt,(-p.z-p.y-.493)*.707);
  butt = max(butt,(p.z+p.y*.28+.241)*.96);
  vec2 d = part(butt, RUBBER);
  d=near(d,part(slab(p,-.029,.029,-.154,.021,-.358,-.333,.006),PLATE));
  d=near(d,part(slab(q,.027,.031,-.129,-.011,-.351,-.337,.002),COPPER));
  d=near(d,part(slab(q,.031,.035,-.155,-.139,-.308,-.274,.002),STEEL));
  d=near(d,part(slab(p,-.029,.029,-.045,.027,-.277,.032,.005),PLATE));
  float comb=slab(p,-.031,.031,.007,.031,-.230,-.032,.004);
  d=near(d,part(comb,BRASS));
  d=near(d,part(slab(q,.028,.033,-.038,.011,-.217,-.037,.004),STEEL));
  // A return gauge bracketed by the hard stops under the cheek piece.
  d=near(d,part(slab(q,.032,.036,-.021,.004,-.179,-.066,.002),RUBBER));
  d=near(d,part(slab(q,.034,.037,-.016,-.002,-.153,-.083,.001),COPPER));
  vec3 pin=vec3(q.x,q.y+.008,abs(p.z+.119)-.044);
  d=near(d,part(rodx(pin,.006,.034,.038),STEEL));
  // A wide ceramic toe runs under the grip, with a dark, isolated return.
  float toe=slab(p,-.025,.025,-.182,-.139,-.235,.112,.005);
  toe=max(toe,(-p.y-.168+p.z*.38)*.93);
  d=near(d,part(toe,BRASS));
  d=near(d,part(slab(p,-.026,.026,-.182,-.103,-.233,-.186,.004),PLATE));
  d=near(d,part(bar(p,vec2(-.225,-.156),vec2(-.172,-.176),.009,.025),STEEL));
  d=near(d,part(slab(q,.023,.027,-.180,-.161,-.122,-.069,.002),RUBBER));
  d=near(d,part(slab(q,.023,.027,-.174,-.151,-.185,-.168,.001),STEEL));
  return d;
}

vec2 valveBody(vec3 p) {
  vec3 q = vec3(abs(p.x),p.yz);
  vec2 d=part(slab(p,-.028,.028,-.062,.026,-.064,.231,.004),PLATE);
  // Suspended handle in a sunken track. Its stop and the pressure key
  // stay fixed while the left hand hauls the cobalt slide backwards.
  d=near(d,part(slab(q,.026,.034,-.027,.015,-.037,.190,.003),RUBBER));
  d=near(d,part(slab(q,.033,.038,-.013,.002,-.018,.163,.002),STEEL));
  d=near(d,part(slab(q,.034,.040,-.011,.001,.024,.157,.001),RUBBER));
  vec3 key=q-vec3(0.,-.006,.128-pull);
  d=near(d,part(slab(key,.032,.058,-.009,.009,-.019,.022,.003),PLATE));
  d=near(d,part(slab(key,.049,.066,-.014,.014,-.014,.019,.003),COPPER));
  d=near(d,part(slab(key,.048,.062,-.008,.008,-.016,-.012,.001),BRASS));
  d=near(d,part(rodx(key,.006,.064,.068),RUBBER));
  d=near(d,part(slab(q,.026,.037,-.053,-.026,-.024,.124,.004),PLATE));
  d=near(d,part(slab(q,.035,.039,-.046,-.037,.006,.049,.001),BRASS));
  // The top meter faces the shooter. The blue segments fill as the
  // pressure block seals, with a dark step between them.
  float meter=slab(p,-.025,.025,.023,.036,-.111,-.018,.002);
  int face=RUBBER;
  if(p.y>.034 && p.z>-.101 && p.z<-.037){
    if (p.x>-.019 && p.x<.001) face=COPPER;
    if (p.x>.007 && p.x<.019) {
      if(p.z>-.064 && p.z<-.044) face=BRASS;
      if(p.z>-.081 && p.z<-.071) face=STEEL;
    }
  }
  d=near(d,part(meter,face));
  // Canted seat over the cartridge, and the open guard behind it.
  d=near(d,part(slab(p,-.032,.032,-.074,-.031,.116,.257,.005),RUBBER));
  d=near(d,part(slab(q,.029,.037,-.069,-.028,.170,.254,.003),BRASS));
  d=near(d,part(slab(p,-.035,.035,-.077,-.065,.111,.243,.003),STEEL));
  d=near(d,part(bar(p,vec2(.116,-.053),vec2(.096,-.145),.012,.023),PLATE));
  d=near(d,part(slab(p,-.024,.024,-.152,-.127,-.05,.105,.005),PLATE));
  d=near(d,part(slab(q,.021,.025,-.140,-.131,-.012,.083,.001),STEEL));
  d=near(d,part(bar(p,vec2(.033,-.058),vec2(.017,-.097),.008,.009),STEEL));
  return d;
}

// The return line can be seen through the side windows and the long top
// slot. Solid bridges between them carry the laser and the forward post.
vec2 jacket(vec3 p) {
  vec3 q=vec3(abs(p.x),p.yz);
  float shell=slab(p,-.033,.033,-.067,.036,.188,.735,.006);
  float port1=slab(q,.016,.045,-.022,.009,.333,.445,.004);
  float port2=slab(q,.016,.045,-.025,.012,.498,.700,.004);
  float top=slab(p,-.016,.016,.021,.045,.344,.546,.004);
  vec2 d=part(max(shell,-min(top,min(port1,port2))),BRASS);
  d=near(d,part(slab(p,-.021,.021,-.026,.014,.327,.713,.003),RUBBER));
  d=near(d,part(rodz(q-vec3(.013,-.004,0.),.012,.315,.713),COPPER));
  d=near(d,part(slab(p,-.015,.015,.020,.025,.345,.544,.002),RUBBER));
  d=near(d,part(slab(p,-.009,.009,.024,.027,.360,.526,.001),COPPER));
  // Clamp on the pressure line, plus a pale index at the halfway mark.
  vec3 band=vec3(q.x-.013,p.y+.004,abs(p.z-.569)-.032);
  d=near(d,part(rodz(band,.014,-.006,.006),STEEL));
  d=near(d,part(slab(q,.022,.027,-.015,.003,.369,.379,.001),PLATE));
  d=near(d,part(slab(q,.023,.026,.001,.007,.404,.417,.001),BRASS));
  // The back of the jacket breaks over the black track in two steps.
  float cheek=slab(q,.028,.036,-.042,.031,.166,.302,.003);
  cheek=max(cheek,(-p.z-.48*p.y+.169)*.90);
  d=near(d,part(cheek,BRASS));
  d=near(d,part(slab(q,.035,.038,-.027,.003,.215,.232,.001),STEEL));
  d=near(d,part(slab(q,.035,.038,-.027,.003,.240,.249,.001),STEEL));
  d=near(d,part(slab(q,.035,.038,-.027,.003,.257,.266,.001),COPPER));
  d=near(d,part(slab(p,-.025,.025,.033,.041,.196,.299,.003),BRASS));
  d=near(d,part(slab(p,-.019,.019,.040,.042,.217,.244,.001),PLATE));
  d=near(d,part(slab(p,-.014,.014,.041,.043,.221,.232,.001),COPPER));
  d=near(d,part(slab(p,-.026,.026,-.083,-.049,.246,.731,.006),BRASS));
  d=near(d,part(slab(q,.032,.035,-.053,-.041,.305,.451,.002),STEEL));
  d=near(d,part(slab(q,.032,.036,-.033,.023,.462,.478,.002),PLATE));
  d=near(d,part(rodx(q-vec3(0.,.007,.47),.004,.035,.038),BRASS));
  return d;
}

vec2 ram(vec3 p) {
  vec3 q=vec3(abs(p.x),p.yz);
  // Separate bottom accumulator, bracketed by a graphite yoke and end cap.
  float skid=slab(p,-.031,.031,-.119,-.066,.478,.756,.005);
  skid=max(skid,(-p.z-p.y-.392)*.707);
  vec2 d=part(skid,STEEL);
  d=near(d,part(slab(q,.030,.033,-.113,-.079,.521,.698,.002),PLATE));
  d=near(d,part(slab(q,.032,.034,-.104,-.089,.554,.616,.001),RUBBER));
  d=near(d,part(slab(q,.032,.035,-.103,-.090,.632,.644,.001),BRASS));
  d=near(d,part(slab(p,-.035,.035,-.109,-.057,.468,.502,.004),PLATE));
  d=near(d,part(slab(p,-.032,.032,-.118,-.065,.710,.759,.004),RUBBER));
  d=near(d,part(slab(p,-.021,.021,-.110,-.073,.754,.761,.002),BRASS));
  d=near(d,part(slab(p,-.025,.025,-.076,-.020,.705,.752,.003),BRASS));
  d=near(d,part(slab(p,-.024,.024,.029,.042,.592,.690,.004),RUBBER));
  d=near(d,part(slab(p,-.025,.025,.020,.044,.688,.748,.004),PLATE));
  // Boxed muzzle with a deep circular throat and a tie across each port.
  float head=slab(p,-.042,.042,-.034,.034,.687,.778,.006);
  head=max(head,.022-length(p.xy));
  head=max(head,-slab(q,.028,.046,-.017,.017,.717,.752,.003));
  d=near(d,part(head,RUBBER));
  d=near(d,part(ringz(p,.021,.003,.734,.777),STEEL));
  d=near(d,part(slab(q,.030,.052,.007,.021,.631,.706,.003),PLATE));
  d=near(d,part(slab(q,.030,.052,-.029,-.018,.631,.706,.003),PLATE));
  d=near(d,part(slab(q,.036,.052,-.026,.019,.635,.657,.003),RUBBER));
  d=near(d,part(slab(q,.050,.053,-.014,.007,.638,.652,.001),BRASS));
  return d;
}

vec2 solid(vec3 p) {
  vec2 d=near(near(stock(p),valveBody(p)),near(jacket(p),ram(p)));
  d=near(d,sights(p));
#ifdef MOVED
  vec3 h=p+vec3(0.,.042,0.);
#ifdef RIFLE_PROFILE
  d=near(d,profileGrip(h));
#else
  d=near(d,grip(h));
#endif
  d=near(d,part(slab(p,-.018,.018,-.082,-.048,-.058,.004,.005),BRASS));
#endif
  return d;
}
