// Claret C01. A single boxed upper receiver, with no shoulder stock.
// Local Z runs toward the emitter. Every fillet, recess and bolt casts its own shadow.
// Travel supplied by the vent animation. Unset for ready, aim and inventory.
uniform float ventLift;
float shell(vec3 p,float halfwidth,float y0,float y1,float z0,float z1,float bevel){
  float boxd=slab(p,-halfwidth,halfwidth,y0,y1,z0,z1,.00125);
  return max(boxd,(abs(p.x)-halfwidth+max(p.y-y1,y0-p.y)+bevel)*.7071);
}
vec2 cabinet(vec3 p){
  vec3 q=vec3(abs(p.x),p.yz);
  vec2 d=part(shell(p,.0345,-.033,.029,-.050,.426,.005),PLATE);
  // Rear breech cap. The two softened heels are visible in the permanent ready view.
  float heel=shell(p,.035,-.033,.026,-.089,-.042,.008);
  heel=max(heel,(-p.z-.089+max(p.y-.026,-.033-p.y)+.015)*.7071);
  d=near(d,part(heel,STEEL));
  d=near(d,part(shell(p,.0365,-.035,.027,-.057,-.050,.006),RUBBER));
  d=near(d,part(slab(p,-.023,.023,-.017,.012,-.091,-.088,.002),PLATE));
  d=near(d,part(max(slab(p,-.018,.018,-.012,.007,-.092,-.090,.001),abs(cell(p.x+.019,.012))-.0038),RUBBER));
  d=near(d,part(max(slab(p,-.016,.016,-.009,.004,-.093,-.0915,.0005),abs(cell(p.x+.018,.012))-.0025),COPPER));
  // Twin channels break up the broad top face seen over the cap.
  d=near(d,part(slab(q,.012,.025,.026,.0269,-.073,-.057,.00035),RUBBER));
  d=near(d,part(slab(q,.015,.021,.0265,.0285,-.071,-.059,.0006),STEEL));
  d=near(d,part(slab(p,-.005,.005,.026,.027,-.071,-.061,.00035),BRASS));
  d=near(d,part(slab(p,-.003,.003,.027,.0275,-.069,-.063,.00015),PLATE));
  // Locking rivets in the rear and upper service plate.
  d=near(d,part(hexz(vec3(q.x-.028,p.y-.001,p.z),.004,-.091,-.087),PLATE));
  float cheek=slab(q,.033,.037,-.024,.028,-.023,.416,.0015);
  vec3 stud=q-vec3(0.,-.012,.018);
  cheek=max(cheek,-rodx(stud,.021,.033,.046));
  float casement=slab(q,.035,.042,.003,.022,.075,.167,.0016);
  d=near(d,part(max(cheek,-casement),PLATE));
  d=near(d,part(slab(q,.035,.0358,.006,.019,.078,.164,.00035),STEEL));
  d=near(d,part(max(slab(q,.0355,.0362,.008,.017,.081,.161,.0003),abs(cell(q.y-.008,.005))-.0013),RUBBER));
  d=near(d,part(rodx(stud,.0185,.033,.039),RUBBER));
  d=near(d,part(max(rodx(stud,.0155,.037,.040),-rodx(stud,.0132,.038,.042)),STEEL));
  d=near(d,part(max(rodx(stud,.012,.038,.039),.0013-abs((stud.z+stud.y)*.7071)),PLATE));
  vec3 k=q-vec3(0.,-.010,.108);
  d=near(d,part(rodx(k,.0125,.036,.038),STEEL));
  d=near(d,part(rodx(k,.010,.037,.039),PLATE));
  vec3 screw=vec3(q.z<.073?q.z-.055:q.z<.29?q.z-.175:q.z-.405,abs(q.y-.002)-.017,q.x);
  d=near(d,part(hexz(screw,.0045,.036,.039),STEEL));
  // The fluted iron cooling bank rolls under the front half of the receiver.
  vec3 f=p-vec3(0.,-.040,.297);
  float bank=max(rodz(f,.040,-.126,.126),p.y+.022);
  vec3 flute=vec3(abs(f.x)-.038,f.y+.009,cell(f.z+.123,.041));
  float hollows=max(box(flute,vec3(.011,.026,.013),.010),abs(f.z)-.120);
  d=near(d,part(max(bank,-hollows),STEEL));
  d=near(d,part(max(max(rodz(f,.0345,-.122,.122),-hollows-.004),p.y+.026),RUBBER));
  d=near(d,part(slab(q,.031,.040,-.030,-.023,.171,.422,.0013),STEEL));
  d=near(d,part(slab(q,.037,.041,-.0265,-.024,.173,.420,.0004),PLATE));
  d=near(d,part(rodz(f,.041,-.134,-.124),PLATE));
  d=near(d,part(rodz(f,.041,.124,.133),PLATE));
  d=near(d,part(max(slab(p,-.013,.013,-.082,-.077,.181,.418,.0015),abs(cell(p.z-.181,.034))-.013),PLATE));
  // Core socket and the broad silver thumb release.
  d=near(d,part(shell(p,.0325,-.065,-.022,.042,.165,.006),STEEL));
  d=near(d,part(slab(p,-.030,.030,-.071,-.061,.042,.165,.002),RUBBER));
  d=near(d,part(slab(q,.031,.035,-.057,-.029,.050,.075,.004),RUBBER));
  d=near(d,part(slab(q,.033,.038,-.051,-.030,.051,.073,.006),STEEL));
  d=near(d,part(slab(p,-.016,.016,-.051,-.030,-.061,.047,.002),PLATE));
  d=near(d,part(max(slab(p,-.009,.009,-.090,-.040,-.012,.055,.009),
                    -slab(p,-.020,.020,-.082,-.033,-.007,.049,.004)),STEEL));
  d=near(d,part(bar(p,vec2(.021,-.048),vec2(.010,-.073),.003,.005),RUBBER));
  vec3 hand=p+vec3(0.,.025,.006);
  // A broad tang carries the curving backstrap into the heel of the receiver.
  d=near(d,part(slab(p,-.016,.016,-.067,-.040,-.040,.005,.006),PLATE));
  d=near(d,part(bar(p,vec2(-.050,-.042),vec2(-.034,-.074),.007,.014),RUBBER));
  d=near(d,grip(hand));
  vec3 handle=hand-vec3(0.,-.079,-.025);
  handle.zy=turn(-.4115)*handle.zy;
  d=near(d,part(box(handle+vec3(0.,.046,0.),vec3(.020,.009,.025),.0045),STEEL));
  d=near(d,part(box(handle+vec3(0.,.053,0.),vec3(.018,.004,.023),.002),RUBBER));
  d=near(d,part(max(box(handle,vec3(.016,.032,.021),.004),abs(cell(handle.y+.012,.028))-.0035),STEEL));
  // Plain graphite service panel. The front sleeve slides towards the muzzle,
  // uncovering the staggered heat pipes without crossing the accessory mount.
  vec3 cover=q-vec3(.038,.001,.186);
  float jamb=slab(cover,-.002,.0005,-.019,.019,0.,.208,.002);
  d=near(d,part(jamb,RUBBER));
  d=near(d,part(slab(cover,0.,.0011,-.015,.015,.004,.206,.00045),PLATE));
  if(ventLift>.001){
    float slots=slab(cover,.0008,.002,-.011,.011,.008,.081,.0004);
    d=near(d,part(max(slots,abs(cell(cover.z-.008+cover.y*.31,.0145))-.0038),COPPER));
  }
  cover.z-=.078*ventLift;
  float facet=slab(cover,0.,.0045,-.017,.017,.002,.126,.0016);
  facet=max(facet,(abs(cover.y)+abs(cover.z-.064)-.069)*.7071);
  d=near(d,part(facet,PLATE));
  d=near(d,part(slab(cover,.004,.005,-.014,-.012,.015,.113,.0004),STEEL));
  return d;
}
vec2 emitter(vec3 p){
  vec3 q=p-vec3(0.,0.,.427);
  vec2 d=part(rodz(q,.029,-.006,.084),RUBBER);
  float barrel=ringz(q,.026,.0055,.007,.078);
  vec3 side=vec3(abs(q.x),q.y,q.z-.040);
  d=near(d,part(max(barrel,-rodx(side,.017,.028,.033)),STEEL));
  d=near(d,part(rodx(side,.014,.028,.0305),PLATE));
  d=near(d,part(ringz(q,.028,.0065,.074,.081),PLATE));
  d=near(d,part(ringz(q,.026,.006,.081,.087),STEEL));
  d=near(d,part(ringz(q,.017,.004,.084,.086),COPPER));
  d=near(d,part(rodz(q,.010,.082,.085),HOT));
  vec3 guide=q-vec3(0.,.039,0.);
  d=near(d,part(rodz(guide,.012,-.014,.038),STEEL));
  d=near(d,part(rodz(guide,.013,.025,.031),PLATE));
  d=near(d,part(rodz(guide,.008,.036,.039),RUBBER));
  d=near(d,part(rodz(guide,.005,.037,.040),COPPER));
  return near(d,part(slab(q,-.014,.014,-.061,-.038,-.005,.059,.002),PLATE));
}
vec2 upper(vec3 p){
  vec3 q=vec3(abs(p.x),p.yz);
  // Ribbed top spine with two continuous edge runners, and lateral cooling shutters.
  // The optic foot sits at .0292. Mill the rail flat under the clamp.
#if RAIL==1
  float teeth=slab(p,-.0112,.0112,.024,.0292,-.018,.394,.0006);
#else
  float teeth=slab(p,-.0112,.0112,.024,.032,-.018,.394,.001);
  teeth=max(teeth,-max(max(.029-p.y,abs(p.x)-.0078),abs(cell(p.z+.018,.022))-.005));
#endif
  vec2 d=part(teeth,STEEL);
  d=near(d,part(slab(q,.0115,.030,.026,.030,.032,.156,.001),STEEL));
  d=near(d,part(slab(q,.0135,.028,.029,.031,.039,.148,.00075),RUBBER));
  float seam=abs(cell(q.z-.039,.026));
  d=near(d,part(max(slab(q,.016,.026,.030,.0315,.039,.143,.0005),seam-.005),COPPER));
  // Each shoulder has four physical lift vanes. A fixed guide and inner
  // radiator rise clear of the stock optical rail. The cap descends onto its stop.
  if(ventLift>.001){
    vec3 fin=vec3(q.x-.031,q.y-.029,cell(q.z-.039,.026));
    float ext=.031*ventLift;
    float ends=abs(q.z-.091)-.052;
    float post=slab(fin,-.003,.003,-.004,ext,-.008,.008,.001);
    float window=slab(fin,.001,.004,-.001,ext-.001,-.004,.004,.0006);
    d=near(d,part(max(ends,post),PLATE));
    d=near(d,part(max(ends,window),COPPER));
    float cap=box(fin-vec3(-.001,ext+.002,0.),vec3(.007,.003,.010),.0012);
    d=near(d,part(max(ends,cap),STEEL));
  }
  d=near(d,part(slab(q,.024,.030,.027,.032,-.027,.022,.001),PLATE));
  d=near(d,part(rody(q-vec3(.027,0.,-.012),.004,.029,.033),STEEL));
  d=near(d,part(slab(q,.029,.035,.023,.029,.166,.406,.001),STEEL));
  d=near(d,part(slab(q,.0295,.032,.028,.030,.180,.397,.0005),BRASS));
#if RAIL==0
  // Two pin lights frame a deep U. The raised front blade carries the third point.
  d=near(d,part(shell(p,.021,.027,.041,-.013,.016,.003),STEEL));
  vec3 sight=p-vec3(0.,0.,-.002);
  float cov=slab(sight,-.019,.019,.035,.071,-.009,.009,.0015);
  float notch=min(max(abs(p.x)-.008,.064-p.y),length(p.xy-vec2(0.,.064))-.008);
  cov=max(cov,(abs(p.x)-.019+p.y-.071+.005)*.7071);
  d=near(d,part(max(cov,-notch),PLATE));
  d=near(d,part(slab(q,.010,.016,.060,.064,-.012,-.010,.0005),COPPER));
  d=near(d,part(slab(q,.011,.015,.061,.063,-.0126,-.011,.0003),HOT));
  d=near(d,part(slab(p,-.013,.013,.041,.048,-.0118,-.010,.001),RUBBER));
  d=near(d,part(slab(p,-.010,.010,.043,.046,-.0121,-.011,.0005),BRASS));
  d=near(d,part(rodx(p-vec3(0.,.045,.001),.0045,-.022,.022),STEEL));
  // Screw heads, witness marks and a copper inlay on the shooter-facing shoulders.
  vec3 pin=q-vec3(.014,.051,-.012);
  d=near(d,part(rodz(pin,.0035,-.0004,.003),RUBBER));
  d=near(d,part(max(hexz(pin,.0024,-.0009,.0003),.00045-abs(pin.x+pin.y)),STEEL));
  d=near(d,part(slab(q,.009,.017,.066,.067,-.0113,-.010,.00035),STEEL));
  d=near(d,part(slab(q,.006,.017,.038,.039,-.014,-.012,.00035),BRASS));
  vec3 front=p-vec3(0.,0.,.409);
  d=near(d,part(shell(front,.017,.021,.052,-.020,.016,.005),PLATE));
  d=near(d,part(slab(front,-.004,.004,.047,.0655,-.005,.004,.001),STEEL));
  d=near(d,part(slab(front,-.0025,.0025,.060,.066,-.006,-.003,.0006),BEAD));
  d=near(d,part(slab(vec3(abs(front.x)-max(front.y-.05,0.)*.23,front.yz),.012,.017,.047,.075,-.008,.007,.0008),STEEL));
#endif
  return d;
}
vec2 solid(vec3 p){
  vec2 d=cabinet(p);
  if(.388-p.z<d.x)d=near(d,emitter(p));
  if(.019-p.y<d.x)d=near(d,upper(p));
  return d;
}
