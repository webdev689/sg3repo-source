// Solstice. Two straight spars hold the lens assembly in tension. Between
// them a fluted beam conductor tapers to the small, isolated forward pupil.
vec2 solid(vec3 p) {
  float x=abs(p.x),y=p.y,z=p.z;
  vec3 s=vec3(x,y,z);
  float yoke=slab(p,-.024,.024,-.035,.026,-.048,.235,.003);
  yoke=max(yoke,(x+y-.040)*.7071);
  float port=slab(s,.018,.028,-.015,.013,.023,.183,.003);
  vec2 d=part(max(yoke,-port),PLATE);
  d=near(d,part(slab(s,.017,.021,-.019,.015,.018,.185,.0015),RUBBER));
  d=near(d,part(slab(s,.018,.025,-.028,-.012,-.037,.206,.002),STEEL));
  // The sliding bolt passes under the bridge. The crescent and the index
  // on the back of the carriage register on the last click.
  vec3 shuttle=s-vec3(0.,0.,.98*pull);
  d=near(d,part(rodz(shuttle-vec3(.021,-.001,0.),.007,.027,.114),STEEL));
  d=near(d,part(slab(shuttle,.020,.029,-.011,.009,.026,.059,.002),PLATE));
  d=near(d,part(slab(shuttle,.028,.031,-.006,.005,.034,.051,.001),COPPER));
  d=near(d,part(slab(s,.021,.026,-.018,.019,.183,.223,.002),STEEL));
  d=near(d,part(rodx(s-vec3(0.,-.009,.202),.011,.023,.029),RUBBER));
  d=near(d,part(rodx(s-vec3(0.,-.009,.202),.006,.028,.031),STEEL));
  float bed=slab(p,-.017,.017,.017,.033,-.032,.279,.002);
  float vents=slab(p,-.021,.021,.020,.030,.046,.212,.001);
  d=near(d,part(max(bed,-vents),RUBBER));
  d=near(d,part(slab(s,.010,.020,.023,.029,-.033,.254,.001),STEEL));
  float rail=slab(p,-.014,.014,.029,.038,-.032,.277,.001);
#ifndef AIMED
  rail=max(rail,-max(max(.034-y,x-.009),abs(cell(z,.024))-.006));
#endif
  d=near(d,part(rail,STEEL));
  d=near(d,part(slab(s,.013,.017,.031,.036,-.032,.280,.001),PLATE));
  vec3 dial=p-vec3(0.,.000,-.049);
  float socket=slab(dial,-.024,.024,-.026,.033,-.006,.013,.002);
  socket=max(socket,(x+y-.037)*.7071);
  socket=max(socket,(y-dial.z-.027)*.7071);
  d=near(d,part(max(socket,-rodz(dial,.017,-.014,.002)),STEEL));
  d=near(d,part(rodz(dial,.0168,-.006,.005),RUBBER));
  vec3 phase=dial-vec3(-.006+pull*.21,.003,0.);
  float crescent=max(rodz(dial,.0134,-.007,.001),-rodz(phase,.0124,-.011,.004));
  d=near(d,part(crescent,COPPER));
  d=near(d,part(rodz(dial,.004,-.008,.002),STEEL));
  d=near(d,part(slab(s,.016,.023,-.022,.012,-.076,-.050,.002),PLATE));
  d=near(d,part(slab(s,.020,.0235,-.010,.008,-.068,-.058,.001),COPPER));

#ifndef AIMED
  // Hollow lunar stock, negative space open above the arch. A thin
  // separate tie bears the heel, leaving the tip free.
  // The inner edge sweeps behind the trigger wrist at full roll.
  vec2 arch=vec2((z+.221)*1.16,y+.008);
  float bow=length(arch)-.108;
  float inset=length(arch-vec2(-.010,.024))-.087;
  float horn=max(max(bow,-inset),y-.005);
  horn=max(horn,abs(p.x)-.015);
  d=near(d,part(horn,PLATE));
  float bevel=max(max(abs(bow+.005)-.003,-inset),y-.004);
  d=near(d,part(max(bevel,abs(p.x)-.016),STEEL));
  d=near(d,part(slab(p,-.018,.018,-.026,.006,-.159,-.029,.003),PLATE));
  d=near(d,part(slab(p,-.018,.018,-.021,.006,-.110,-.096,.002),STEEL));
  d=near(d,part(slab(p,-.020,.020,-.015,.010,-.087,-.065,.001),RUBBER));
  d=near(d,part(slab(s,.014,.021,-.010,.002,-.082,-.073,.001),COPPER));
  d=near(d,part(slab(p,-.018,.018,-.098,.007,-.336,-.317,.004),RUBBER));
  d=near(d,part(slab(p,-.018,.018,-.098,.003,-.321,-.308,.003),STEEL));
  d=near(d,part(bar(p,vec2(-.320,-.084),vec2(-.196,-.083),.006,.012),STEEL));
  d=near(d,part(bar(p,vec2(-.202,-.083),vec2(-.049,-.127),.005,.011),PLATE));
  d=near(d,part(rodx(s-vec3(0.,-.084,-.245),.010,.011,.019),RUBBER));
  d=near(d,part(rodx(s-vec3(0.,-.084,-.245),.006,.018,.020),COPPER));
#ifdef RIFLE_PROFILE
  d=near(d,profileGrip(p));
#else
  d=near(d,grip(p));
#endif
  d=near(d,part(bar(p,vec2(.020,-.035),vec2(.011,-.064),.004,.005),STEEL));
  d=near(d,part(slab(p,-.008,.008,-.076,-.068,-.015,.063,.002),STEEL));
  d=near(d,part(slab(p,-.011,.011,-.075,-.039,.047,.062,.002),PLATE));
  d=near(d,part(slab(p,-.022,.022,-.047,-.027,-.025,.207,.003),PLATE));
  d=near(d,part(slab(s,.016,.025,-.053,-.036,.057,.204,.002),STEEL));
  d=near(d,part(rodx(s-vec3(0.,-.040,.182),.012,.021,.027),RUBBER));
  d=near(d,part(rodx(s-vec3(0.,-.040,.182),.006,.026,.028),STEEL));
#endif

  // Handguard floats below the lower spar and ends well short of the lens.
  float shoe=slab(p,-.022,.022,-.049,-.023,.188,.550,.004);
  shoe=max(shoe,(x-y-.063)*.7071);
  shoe=max(shoe,(z-y-.583)*.7071);
  d=near(d,part(shoe,PLATE));
  d=near(d,part(slab(p,-.024,.024,-.036,.018,.209,.315,.003),PLATE));
  d=near(d,part(slab(s,.018,.025,-.041,-.031,.232,.535,.0015),STEEL));
  d=near(d,part(slab(s,.020,.026,-.038,-.026,.312,.514,.001),RUBBER));
  d=near(d,part(slab(s,.023,.027,-.039,-.029,.319,.381,.001),COPPER));
  d=near(d,part(slab(p,-.020,.020,-.050,-.041,.516,.542,.002),STEEL));

  // Continuous, deep-section guide blades. Clear sky must remain visible
  // either side of the emitter even with a barrel attachment installed.
  vec3 edge=vec3(x,abs(y),z);
  d=near(d,part(slab(edge,-.011,.011,.027,.039,.244,.948,.0015),PLATE));
  d=near(d,part(slab(edge,.005,.012,.034,.0395,.274,.933,.0007),STEEL));
  d=near(d,part(slab(edge,-.012,.012,.023,.043,.917,.948,.001),STEEL));
  d=near(d,part(slab(edge,.006,.012,.029,.039,.883,.910,.0008),COPPER));
  // Hexagonal field spine, isolated by two translating collars.
  d=near(d,part(hexz(p,.016,.284,.493),STEEL));
  d=near(d,part(hexz(p,.013,.46,.614),PLATE));
  d=near(d,part(hexz(p,.009,.608,.836),STEEL));
  d=near(d,part(slab(s,.010,.015,-.004,.005,.406,.609,.0008),COPPER));
  d=near(d,part(slab(p,-.004,.004,.008,.012,.564,.795,.001),COPPER));
  float bearing = abs(z-.451)-(.094+1.14*pull);
  vec3 race=vec3(p.xy,bearing);
  d=near(d,part(hexz(race,.023,-.017,.017),RUBBER));
  d=near(d,part(hexz(race,.026,-.014,-.004),STEEL));
  d=near(d,part(hexz(race,.024,.003,.013),COPPER));
  d=near(d,part(slab(vec3(x,abs(y),bearing),-.008,.008,.018,.034,-.011,.011,.001),STEEL));
  // V stays reach from the straight spars to the two offset lens rings.
  vec3 u=vec3(x,abs(y),z);
  d=near(d,part(limb(u,vec3(.010,.034,.728),vec3(.019,.006,.817),.0035),STEEL));
  d=near(d,part(limb(u,vec3(.018,.006,.817),vec3(.010,.034,.874),.0035),PLATE));
  d=near(d,part(hexz(p,.018,.782,.807),PLATE));
  d=near(d,part(hexz(p,.021,.789,.801),STEEL));
  d=near(d,part(ringz(p,.015,.004,.807,.839),RUBBER));
  d=near(d,part(ringz(p,.019,.003,.817,.829),COPPER));
  d=near(d,part(slab(edge,-.009,.009,.014,.038,.813,.833,.002),STEEL));
  d=near(d,part(rodz(p,.011,.826,.913),STEEL));
  d=near(d,part(ringz(p,.010,.003,.902,.940),PLATE));
#if RAIL == 0
  d=near(d,collectiveIron(p,.812));
#endif
  return d;
}
