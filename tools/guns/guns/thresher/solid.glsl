// Thresher. A loop of short glass capacitors returns down the far side
// of the receiver. The closing stroke draws both ladders into the crown.
vec2 solid(vec3 p) {
  float a=abs(p.x), y=p.y, z=p.z;
  vec3 side=vec3(a,y,z);
  vec2 d=vec2(9.,0.);

  // Split armoured crown. A slotted shoe carries both families of sight.
  float frame=slab(p,-.024,.024,-.033,.032,-.045,.225,.004);
  frame=max(frame,(a+y-.047)*.7071);
  frame=max(frame,(y-z-.053)*.7071);
  d=near(d,part(frame,PLATE));
  float spine=slab(p,-.014,.014,.027,.0385,-.033,.249,.0015);
#ifndef AIMED
  float grooves=max(max(.034-y,a-.009),abs(cell(z-.010,.026))-.006);
  spine=max(spine,-grooves);
#endif
  d=near(d,part(spine,STEEL));
  d=near(d,part(slab(side,.010,.015,.030,.035,-.024,.248,.0008),RUBBER));
  float mantle=slab(side,.016,.031,-.013,.033,-.010,.185,.002);
  mantle=max(mantle,(a+y-.051)*.7071);
  mantle=max(mantle,(.003-y-z)*.7071);
  float channel=slab(side,.022,.039,-.028,.015,.030,.171,.003);
  d=near(d,part(max(mantle,-channel),STEEL));
  d=near(d,part(slab(side,.023,.029,.013,.019,.032,.164,.001),RUBBER));

  // The rear induction ring is keyed at the top, with a hard stop below.
  // The centre slides into its socket and the jade arc opens with the latch.
  vec3 hub=p-vec3(0.,.020,-.035);
  hub.z-=hub.y*.45;
  float surround=slab(hub,-.025,.025,-.028,.015,-.003,.026,.003);
  surround=max(surround,(a+hub.y-.030)*.7071);
  float cut=rodz(hub,.013,-.016,.008);
  d=near(d,part(max(surround,-cut),STEEL));
  d=near(d,part(rodz(hub,.0128,-.004,.010),RUBBER));
  d=near(d,part(ringz(hub,.0128,.0012,-.006,.002),PLATE));
  float arc=ringz(hub,.0096,.0018,-.007,-.004);
  arc=max(arc,max(.0014-a,.0013-abs(hub.y)));
  d=near(d,part(max(arc,-hub.y+pull*.50-.010),COPPER));
  vec3 lock=hub-vec3(0.,0.,.04*pull);
  lock.xy=turn(pull*35.)*lock.xy;
  d=near(d,part(hexz(lock,.0059,-.007,.009),STEEL));
  d=near(d,part(slab(lock,-.0013,.0013,-.004,.004,-.008,-.006,.0003),RUBBER));
  d=near(d,part(slab(hub,-.005,.005,.012,.016,-.005,.001,.0007),PLATE));
  d=near(d,part(slab(hub,-.003,.003,.013,.015,-.006,-.004,.0004),COPPER));
  float heatRib=max(abs(cell(a+.002,.005))-.001,abs(a-.018)-.004);
  heatRib=max(max(heatRib,abs(hub.y+.005)-.011),abs(hub.z+.0035)-.001);
  d=near(d,part(heatRib,RUBBER));
  d=near(d,part(slab(side,.022,.029,-.016,.018,-.043,.008,.002),PLATE));
  d=near(d,part(rodx(side-vec3(0.,.002,-.027),.009,.026,.032),RUBBER));
  d=near(d,part(hexz((side-vec3(0.,.002,-.027)).zyx,.005,.031,.034),STEEL));

  // A raised collar under the sight covers the leading feed wheels.
  float hood=slab(p,-.037,.037,-.002,.033,.044,.165,.003);
  hood=max(hood,(a+y-.055)*.7071);
  hood=max(hood,(y-z+.027)*.7071);
  float mouth=slab(side,.023,.041,-.008,.017,.057,.151,.002);
  float ventsTop=max(abs(cell(z-.062,.024))-.005,abs(z-.108)-.045);
  ventsTop=max(ventsTop,max(abs(a-.025)-.006,.020-y));
  d=near(d,part(max(hood,-min(mouth,ventsTop)),PLATE));
  d=near(d,part(slab(side,.018,.030,.019,.022,.061,.155,.001),RUBBER));
  d=near(d,part(slab(side,.028,.037,.013,.018,.059,.151,.001),STEEL));
  d=near(d,part(slab(side,.034,.038,.014,.017,.078,.134,.0006),COPPER));
  d=near(d,part(slab(side,.025,.032,-.030,.018,.160,.184,.002),STEEL));
  d=near(d,part(rodx(side-vec3(0.,-.007,.173),.008,.030,.035),RUBBER));
  d=near(d,part(rodx(side-vec3(0.,-.007,.173),.004,.033,.036),STEEL));

#ifndef AIMED
  // Seven visible links at rest. More unspool at the top as the drum drops.
  // Short round cells alternate with a narrow black hinge and bright end cap.
  d=near(d,part(slab(side,.021,.029,-.062-pull,.010,.066,.147,.0018),RUBBER));
  float below=clamp(-y-.021,0.,.044);
  float lane=.036+.004*smoothstep(-.015,.008,-y)-.005*below/.044;
  vec3 link=vec3(a-lane,cell(y+pull+.065,.013),z-.108);
  float activeRows=max(y-.014,-.064-pull-y);
  d=near(d,part(max(activeRows,rodz(link,.0059,-.044,.034)),STEEL));
  d=near(d,part(max(activeRows,rodz(link,.0065,-.035,-.026)),PLATE));
  d=near(d,part(max(activeRows,rodz(link,.0066,-.041,-.037)),RUBBER));
  d=near(d,part(max(activeRows,rodz(link,.0039,-.046,-.042)),COPPER));
  d=near(d,part(max(activeRows,rodz(link,.0067,.018,.027)),PLATE));
  d=near(d,part(slab(side,.028,.041,-.062-pull,.014,.098,.108,.002),RUBBER));

  // Low comb with a relieved butt and a stepped, rubberised heel.
  d=near(d,part(slab(p,-.019,.019,-.048,-.012,-.097,.174,.003),RUBBER));
  float comb=slab(p,-.019,.019,-.045,.004,-.259,-.054,.004);
  comb=max(comb,(y-z-.251)*.7071);
  float scoop=slab(side,.014,.025,-.036,-.013,-.242,-.084,.003);
  scoop=max(scoop,(-y+z+.091)*.7071);
  d=near(d,part(max(comb,-scoop),PLATE));
  d=near(d,part(slab(side,.012,.016,-.026,-.022,-.241,-.132,.001),STEEL));
  d=near(d,part(slab(p,-.022,.022,-.044,.010,-.104,-.066,.003),STEEL));
  d=near(d,part(slab(side,.020,.024,-.031,-.005,-.099,-.082,.0015),RUBBER));
  d=near(d,part(slab(side,.023,.025,-.021,-.015,-.098,-.083,.0007),COPPER));
  float butt=slab(p,-.021,.021,-.107,.006,-.286,-.198,.004);
  butt=max(butt,(-y+z+.169)*.7071);
  float slot=slab(p,-.029,.029,-.086,-.044,-.266,-.222,.004);
  slot=max(slot,(-y+z+.193)*.7071);
  d=near(d,part(max(butt,-slot),PLATE));
  d=near(d,part(slab(p,-.023,.023,-.109,.007,-.295,-.279,.004),RUBBER));
  d=near(d,part(rodx(side-vec3(0.,-.017,-.264),.007,.018,.023),STEEL));
#ifdef RIFLE_PROFILE
  d=near(d,profileGrip(p));
#else
  d=near(d,grip(p));
#endif
  d=near(d,part(bar(p,vec2(.022,-.034),vec2(.014,-.062),.003,.005),STEEL));
  d=near(d,part(slab(p,-.006,.006,-.077,-.071,-.011,.074,.0015),STEEL));
  d=near(d,part(slab(p,-.022,.022,-.060,-.033,.060,.188,.003),STEEL));
  d=near(d,part(slab(p,-.012,.012,-.076,-.053,.052,.077,.002),PLATE));
  d=near(d,part(slab(side,.018,.030,-.039,-.017,-.030,.061,.002),STEEL));
  d=near(d,part(slab(side,.028,.032,-.035,-.022,-.025,.036,.001),RUBBER));
#endif

  // A dropped bridge exposes the top of the return sleeve between the
  // shoulder and the long square shroud.
  d=near(d,part(slab(p,-.022,.022,-.030,.014,.191,.617,.004),PLATE));
  d=near(d,part(rodz(p-vec3(0.,.016,0.),.010,.211,.609),STEEL));
  float upper=slab(p,-.030,.030,-.036,.027,.193,.296,.003);
  upper=max(upper,(a+y-.045)*.7071);
  upper=max(upper,(y+z-.298)*.7071);
  float jaw=slab(side,.020,.035,-.014,.010,.201,.269,.001);
  d=near(d,part(max(upper,-jaw),PLATE));
  d=near(d,part(slab(side,.021,.026,-.015,.011,.207,.276,.002),RUBBER));
  d=near(d,part(slab(side,.024,.027,-.006,.002,.217,.254,.001),COPPER));
  d=near(d,part(slab(side,.016,.024,-.010,.014,.252,.444,.002),STEEL));
  float shroud=slab(p,-.025,.025,-.033,.024,.278,.646,.003);
  shroud=max(shroud,(a+y-.040)*.7071);
  shroud=max(shroud,(a-y-.049)*.7071);
  float cleft=slab(p,-.010,.010,.019,.032,.271,.581,.002);
  float pocket=slab(side,.019,.034,-.021,.010,.460,.598,.002);
  pocket=max(pocket,(-y-z+.461)*.7071);
  float vents=max(max(abs(cell(z+.43*y-.321,.030))-.008,abs(z-.366)-.064),max(.019-a,abs(y+.020)-.008));
  d=near(d,part(max(shroud,-min(cleft,min(pocket,vents))),PLATE));
  d=near(d,part(slab(side,.017,.020,-.023,.011,.452,.602,.002),RUBBER));
  d=near(d,part(slab(side,.017,.022,-.016,.006,.494,.586,.002),PLATE));
  d=near(d,part(slab(side,.013,.026,-.039,-.025,.244,.457,.003),RUBBER));
  d=near(d,part(slab(p,-.017,.017,-.044,-.032,.237,.451,.002),STEEL));

  float keel=slab(p,-.022,.022,-.049,-.025,.426,.647,.003);
  keel=max(keel,(-y-z+.401)*.7071);
  float notch=slab(side,.015,.027,-.044,-.033,.469,.591,.002);
  d=near(d,part(max(keel,-notch),PLATE));
  d=near(d,part(slab(side,.013,.017,-.044,-.031,.460,.596,.002),RUBBER));
  d=near(d,part(slab(side,.017,.024,-.051,-.027,.576,.594,.002),STEEL));
  d=near(d,part(slab(p,-.016,.016,.020,.030,.482,.645,.002),STEEL));
  d=near(d,part(slab(p,-.018,.018,.022,.032,.555,.575,.001),RUBBER));
  // Split chevron wraps over the corner. Each strip has its own thickness.
  float stripe=abs(z-.415)-.80*(y+.018);
  float flank=slab(side,.021,.027,-.022,.023,.350,.480,.0008);
  flank=max(flank, (a+y-.043)*.7071);
  float badge=max(flank,abs(stripe)-.008);
  float rank=max(flank,abs(stripe-.022)-.004);
  d=near(d,part(badge,COPPER));
  d=near(d,part(rank,STEEL));
  d=near(d,part(slab(side,.008,.021,.020,.026,.435,.455,.001),COPPER));
  d=near(d,part(slab(side,.008,.021,.020,.026,.377,.397,.001),STEEL));
  d=near(d,part(slab(side,.012,.027,-.033,.020,.596,.614,.002),STEEL));
  d=near(d,part(rodx(side-vec3(0.,-.013,.606),.006,.025,.029),RUBBER));

  // Armoured nose and a short two-level emitter with a lower return plug.
  float nose=slab(p,-.026,.026,-.048,.026,.626,.665,.004);
  nose=max(nose,(a+y-.040)*.7071);
  nose=max(nose,(a-y-.060)*.7071);
  d=near(d,part(nose,STEEL));
  d=near(d,part(slab(p,-.022,.022,-.043,.018,.660,.672,.003),RUBBER));
  d=near(d,part(rodz(p+vec3(0.,.032,0.),.009,.660,.708),PLATE));
  d=near(d,part(ringz(p+vec3(0.,.032,0.),.009,.002,.700,.715),STEEL));
  d=near(d,part(hexz(p,.015,.659,.693),PLATE));
  d=near(d,part(rodz(p,.013,.681,.716),STEEL));
  d=near(d,part(rodz(p,.014,.688,.699),RUBBER));
  d=near(d,part(rodz(p,.0135,.704,.709),COPPER));
  d=near(d,part(ringz(p,.011,.003,.715,.748),PLATE));
#if RAIL == 0
  d=near(d,collectiveIron(p,.587));
#endif
  return d;
}
