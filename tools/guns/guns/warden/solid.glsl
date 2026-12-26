// Warden. A split ceramic jacket with one central bore and one fluid cell.
// Everything forward of the collar tips about the pin in the fixed chin.
uniform float ventLift;
vec2 upper(vec3 p) {
  vec3 q=vec3(abs(p.x),p.yz);
  float r=length(p.xy);
  float shell=slab(p,-.040,.040,-.032,.037,.207,.724,.006);
  // Recessed centre channel, narrow parting lines and exposed readout.
  shell=max(shell,-slab(p,-.005,.005,.031,.050,.202,.733,.001));
  float window=slab(q,.013,.046,-.018,.016,.220,.302,.004);
  shell=max(shell,-window);
  shell=max(shell,-slab(p,-.044,.044,-.035,.042,.637,.643,.001));
  shell=max(shell,-slab(p,-.044,.044,-.035,.042,.319,.323,.001));
  shell=max(shell,-rodz(p,.028,.180,.343));
  shell=max(shell,-rodz(p,.021,.528,.738));
  vec2 d=part(shell,BRASS);
  d=near(d,part(max(slab(p,-.037,.037,-.030,.034,.635,.645,.003),.021-r),RUBBER));
  d=near(d,part(max(slab(p,-.038,.038,-.031,.035,.317,.325,.003),.028-r),STEEL));
  // Annular door seal, gasket, three guide lights and deep empty socket.
  d=near(d,part(ringz(p,.030,.003,.202,.217),PLATE));
  d=near(d,part(max(ringz(p,.0275,.001,.209,.342),-window),STEEL));
  d=near(d,part(rodz(p,.026,.341,.345),RUBBER));
  d=near(d,part(ringz(p,.016,.003,.335,.342),COPPER));
  d=near(d,part(slab(q,.030,.039,-.006,.006,.201,.209,.001),COPPER));
  d=near(d,part(slab(p,-.006,.006,.027,.034,.200,.209,.001),STEEL));
  // Recessed return spine shows only when the upper tips away from the bed.
  d=near(d,part(slab(p,-.019,.019,-.035,-.031,.260,.596,.002),STEEL));
  d=near(d,part(slab(p,-.013,.013,-.036,-.034,.296,.571,.0008),RUBBER));
  d=near(d,part(slab(p,-.009,.009,-.037,-.035,.318,.424,.0008),COPPER));
  d=near(d,part(slab(p,-.007,.007,-.037,-.035,.444,.470,.0008),COPPER));
  d=near(d,part(slab(q,.026,.041,-.033,.035,.314,.324,.001),PLATE));
  // The opposed cheeks wrap around a single dark muzzle cup.
  d=near(d,part(ringz(p,.022,.004,.683,.724),RUBBER));
  d=near(d,part(ringz(p,.019,.002,.704,.723),STEEL));
  d=near(d,part(slab(q,.037,.041,-.008,.008,.674,.709,.001),STEEL));
  d=near(d,part(slab(q,.039,.042,-.005,.005,.684,.709,.001),RUBBER));
  d=near(d,part(slab(p,-.014,.014,.030,.037,.602,.658,.002),PLATE));
  d=near(d,part(slab(q,.016,.031,.036,.038,.659,.671,.0006),COPPER));
  // Printed alignment bars and a flush textured pad at the breech.
  d=near(d,part(slab(q,.039,.041,-.023,-.018,.264,.299,.0005),PLATE));
  d=near(d,part(slab(q,.039,.041,-.005,.013,.342,.392,.0005),STEEL));
  d=near(d,part(slab(q,.039,.042,-.003,.003,.614,.641,.001),RUBBER));
  d=near(d,part(slab(q,.038,.042,-.031,-.019,.477,.493,.001),COPPER));
  return d;
}

vec2 bed(vec3 p) {
  vec3 q=vec3(abs(p.x),p.yz);
  // Lower cooling bed. Its two rails frame the return piston when open.
  float base=slab(p,-.030,.030,-.099,-.038,.126,.654,.006);
  float trough=slab(p,-.021,.021,-.063,-.026,.197,.610,.004);
  base=max(base,-trough);
  vec2 d=part(base,PLATE);
  d=near(d,part(slab(p,-.018,.018,-.067,-.060,.194,.61,.002),RUBBER));
  d=near(d,part(rodz(p+vec3(0.,.054,0.),.009,.195,.602),STEEL));
  d=near(d,part(rodz(p+vec3(0.,.054,0.),.012,.243,.337),COPPER));
  d=near(d,part(slab(q,.020,.031,-.056,-.034,.231,.504,.003),RUBBER));
  float rail=slab(q,.028,.032,-.093,-.061,.243,.494,.002);
  float pit=length(vec2(cell(p.z,.023),p.y+.078))-.004;
  d=near(d,part(max(rail,-pit),STEEL));
  // The stepped white shoe and its two locks stop behind the pivot.
  d=near(d,part(slab(p,-.033,.033,-.101,-.034,.492,.646,.005),BRASS));
  d=near(d,part(slab(p,-.034,.034,-.101,-.034,.490,.508,.002),COPPER));
  d=near(d,part(slab(p,-.034,.034,-.101,-.052,.516,.531,.002),COPPER));
  d=near(d,part(slab(q,.032,.035,-.050,-.033,.528,.556,.001),COPPER));
  d=near(d,part(slab(p,-.035,.035,-.105,-.047,.612,.652,.003),RUBBER));
  d=near(d,part(slab(q,.033,.036,-.080,-.074,.600,.633,.001),PLATE));
  d=near(d,part(slab(q,.012,.023,-.087,-.075,.651,.653,.001),BRASS));
  vec3 axle=q-vec3(0.,-.032,.650);
  d=near(d,part(rodx(axle,.017,-.004,.041),RUBBER));
  d=near(d,part(rodx(axle,.012,.039,.044),STEEL));
  return near(d,part(rodx(axle,.006,.043,.045),PLATE));
}

vec2 frame(vec3 p) {
  vec3 q=vec3(abs(p.x),p.yz);
  vec2 d=part(slab(p,-.033,.033,-.05,.028,-.117,.161,.007),PLATE);
  d=near(d,part(slab(p,-.029,.029,-.026,.032,-.102,-.029,.004),RUBBER));
  d=near(d,part(slab(q,.010,.024,.029,.034,-.093,-.032,.002),STEEL));
  // Raised thumb catch with guard shoulders and a telltale facing the player.
  d=near(d,part(slab(p,-.030,.030,-.032,.020,-.132,-.109,.004),RUBBER));
  vec3 lever=p-vec3(0.,0.,.016*ventLift);
  d=near(d,part(slab(lever,-.019,.019,-.004,.018,-.166,-.129,.003),HOT));
  d=near(d,part(slab(p,-.023,.023,-.009,.021,-.144,-.126,.002),STEEL));
  d=near(d,part(slab(lever,-.013,.013,-.004,.009,-.167,-.164,.001),PLATE));
  d=near(d,part(slab(p,-.014,.014,.029,.034,-.076,-.051,.001),COPPER));
  d=near(d,part(slab(q,.029,.035,-.029,.017,-.071,.143,.003),PLATE));
  d=near(d,part(slab(q,.034,.036,-.006,.007,-.026,.040,.001),RUBBER));
  d=near(d,part(slab(q,.035,.037,-.006,.007,.026,.04,.001),COPPER));
  d=near(d,part(slab(p,-.002,.002,.033,.035,-.078,-.051,.0008),RUBBER));
  d=near(d,part(slab(q,.011,.021,.032,.035,-.098,-.085,.001),BRASS));
  // White index cross and twin inventory bars.
  d=near(d,part(slab(q,.034,.037,-.014,.012,-.036,-.030,.001),BRASS));
  d=near(d,part(slab(q,.034,.037,-.004,.002,-.046,-.021,.001),BRASS));
  d=near(d,part(slab(q,.034,.037,-.014,.016,.093,.102,.001),BRASS));
  d=near(d,part(slab(q,.034,.037,-.014,.016,.110,.127,.001),BRASS));
  d=near(d,part(slab(p,-.023,.023,-.076,-.038,-.049,.152,.004),RUBBER));
  d=near(d,part(slab(q,.021,.029,-.070,-.046,.057,.161,.002),STEEL));
  d=near(d,part(slab(q,.030,.038,-.071,-.018,.144,.198,.003),PLATE));
  // Unlock first. The keeper on the frame stays back until the upper lands.
  vec3 keeper=q+vec3(0.,0.,.034*ventLift);
  d=near(d,part(slab(keeper,.036,.04,-.05,-.029,.158,.194,.002),HOT));
  d=near(d,part(slab(p,-.021,.021,-.034,.026,.156,.161,.002),STEEL));
  return d;
}

// A continuous faceted loop leaves daylight under the raked grip.
vec2 loopGuard(vec3 p) {
  vec3 q=vec3(abs(p.x),p.yz);
  vec2 d=part(slab(p,-.018,.018,-.159,-.059,.111,.161,.005),PLATE);
  d=near(d,part(bar(p,vec2(.151,-.139),vec2(.011,-.206),.021,.018),PLATE));
  d=near(d,part(bar(p,vec2(.024,-.203),vec2(-.048,-.178),.019,.018),PLATE));
  d=near(d,part(bar(p,vec2(-.034,-.186),vec2(-.070,-.135),.020,.018),PLATE));
  d=near(d,part(bar(p,vec2(-.023,-.100),vec2(-.069,-.166),.026,.019),RUBBER));
  d=near(d,part(bar(q,vec2(-.048,-.162),vec2(-.064,-.141),.004,.021),COPPER));
  d=near(d,part(slab(q,.017,.02,-.123,-.090,.127,.146,.002),RUBBER));
  d=near(d,part(rodx(q-vec3(0.,-.136,.136),.005,.017,.020),STEEL));
  for(int i=0;i<3;i++){
    vec3 v=p-vec3(0.,-.168-.018*float(i),.103-.038*float(i));
    d=near(d,part(bar(v,vec2(.012,.006),vec2(-.013,-.006),.016,.019),RUBBER));
    d=near(d,part(bar(v,vec2(-.004,-.003),vec2(.005,-.019),.002,.020),BRASS));
  }
  d=near(d,part(bar(p,vec2(.038,-.066),vec2(.027,-.106),.007,.007),RUBBER));
  return near(d,part(bar(p,vec2(.030,-.102),vec2(.042,-.115),.005,.007),STEEL));
}

vec2 solid(vec3 p) {
  // Inverse of moves.fore. Only the white upper and the front post tip.
  vec3 pin=vec3(0.,-.032,.65),u=p-pin;
  float a=radians(pull),c=cos(a),s=sin(a);
  u.yz=vec2(c*u.y+s*u.z,-s*u.y+c*u.z);
  u+=pin;
  vec2 d=near(near(frame(p),bed(p)),near(upper(u),sights(p,u)));
#ifdef MOVED
  d=near(d,loopGuard(p));
  vec3 h=p+vec3(0.,.042,0.);
#ifdef RIFLE_PROFILE
  d=near(d,profileGrip(h));
#else
  d=near(d,grip(h));
#endif
#endif
  return d;
}
