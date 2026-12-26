// Sickle. The dark return sits under a single rolled enamel shell. The
// forward end of the shell stays clear of the mouth of the upper lens.
vec2 solid(vec3 p) {
  float x=abs(p.x),y=p.y,z=p.z;
  vec3 s=vec3(x,y,z);
  vec2 d=part(slab(p,-.023,.023,-.038,.014,-.056,.613,.004),RUBBER);
  // Rounded spine. Cut the seams into its skirt, leaving the crown unbroken.
  vec3 axis=p-vec3(0.,.003,0.);
  float sleeve=max(rodz(axis,.0275,-.063,.604),-.008-y);
  float skirt=slab(p,-.0275,.0275,-.014,.004,-.063,.604,.002);
  float cut=abs(z-.363+.67*y)-.104;
  skirt=max(skirt,-max(cut,y+.003));
  float shell=min(sleeve,skirt);
  float bay=slab(s,.020,.036,-.012,.013,.019,.168,.004);
  shell=max(shell,-bay);
  float seam=min(abs(z-.204)-.002,abs(z-.565)-.0017);
  shell=max(shell,-max(seam,.025-length(axis.xy)));
  d=near(d,part(shell,PLATE));
  d=near(d,part(rodz(axis,.025,-.055,.628),STEEL));
  d=near(d,part(slab(s,.021,.025,-.032,-.010,.025,.582,.0015),STEEL));
  d=near(d,part(slab(s,.022,.026,-.031,-.017,.194,.561,.001),RUBBER));
  // Two slashed bands wrap over the jacket into the dark lower half.
  float band=abs(abs(z-.452+.70*y)-.022)-.010;
  float paint=min(max(rodz(axis,.0281,.391,.514),-.005-y),
                  slab(p,-.026,.026,-.029,.004,.393,.514,.001));
  d=near(d,part(max(band,paint),COPPER));
  // Inset fluted rail with a steel lip. The posts and both optics use it.
  float bed=slab(p,-.016,.016,.017,.033,-.021,.204,.002);
  d=near(d,part(bed,PLATE));
  float rib=slab(p,-.013,.013,.031,.0385,-.024,.207,.001);
#ifndef AIMED
  rib=max(rib,-max(max(.034-y,x-.008),abs(cell(z,.022))-.005));
#endif
  d=near(d,part(rib,STEEL));
  d=near(d,part(slab(s,.010,.014,.031,.035,-.020,.205,.0007),RUBBER));
  d=near(d,part(slab(p,-.008,.008,.025,.031,.255,.554,.001),STEEL));
  d=near(d,part(slab(p,-.003,.003,.030,.0316,.317,.502,.0006),RUBBER));
  // The rear lens carries a split ring and a vertical charge bar. The
  // ring closes as the fore-end comes back to the detent.
  vec3 hub=p-vec3(0.,.003,0.);
  d=near(d,part(rodz(hub,.028,-.069,-.056),STEEL));
  d=near(d,part(rodz(hub,.025,-.074,-.066),RUBBER));
  d=near(d,part(ringz(hub,.023,.002,-.076,-.071),PLATE));
  float r=ringz(hub,.017,.0026,-.075,-.073);
  r=max(r,.003-abs(hub.x));
  r=max(r,.003-abs(hub.y));
  d=near(d,part(max(r,hub.y+pull*.31-.02),COPPER));
  d=near(d,part(rodz(hub,.011,-.075,-.073),STEEL));
  d=near(d,part(slab(hub,-.003,.003,-.008,.008,-.076,-.074,.0009),COPPER));
  d=near(d,part(rodx(s-vec3(0.,.002,-.041),.012,.024,.031),RUBBER));
  d=near(d,part(rodx(s-vec3(0.,.002,-.041),.008,.027,.032),STEEL));
  d=near(d,part(hexz((s-vec3(0.,.002,-.041)).zyx,.004,.031,.033),PLATE));
  // The breech cover slides away from three luminous contact bars.
  d=near(d,part(slab(s,.023,.026,-.011,.011,.022,.166,.002),RUBBER));
  d=near(d,part(slab(s,.025,.027,-.005,.005,.027,.089,.001),COPPER));
  float ribs=slab(s,.025,.027,-.007,.007,.095,.163,.001);
  d=near(d,part(max(ribs,abs(cell(z+.003,.021))-.005),COPPER));
  vec3 shutter=s+vec3(0.,0.,pull*.57);
  d=near(d,part(slab(shutter,.026,.029,-.009,.009,.091,.166,.002),STEEL));
  d=near(d,part(slab(shutter,.028,.030,-.007,.004,.106,.159,.001),PLATE));
  // Foundry badge on both cheeks, a pale orbital arc over a jade disc.
  vec3 coin=s-vec3(0.,.001,.234);
  d=near(d,part(rodx(coin,.019,.021,.028),RUBBER));
  d=near(d,part(rodx(coin,.013,.026,.029),COPPER));
  d=near(d,part(slab(vec3(coin.x,coin.y+.38*coin.z,coin.z),.028,.030,-.003,.003,-.027,.027,.001),STEEL));

  // Two unequal mouths with thick outer rings. Only the upper lens fires.
  d=near(d,part(rodz(p,.025,.602,.665),RUBBER));
  d=near(d,part(rodz(p,.026,.619,.629),STEEL));
  d=near(d,part(rodz(p,.0265,.641,.655),PLATE));
  d=near(d,part(rodz(p,.021,.647,.689),STEEL));
  d=near(d,part(ringz(p,.017,.004,.678,.704),RUBBER));
  d=near(d,part(ringz(p,.019,.002,.692,.700),STEEL));
  d=near(d,part(rodz(p,.012,.682,.690),COPPER));
  vec3 lower=p+vec3(0.,.040,0.);
  d=near(d,part(rodz(lower,.014,.164,.626),STEEL));
  d=near(d,part(rodz(lower,.016,.236,.544),RUBBER));
  d=near(d,part(rodz(lower,.015,.478,.504),COPPER));
  d=near(d,part(rodz(lower,.017,.559,.645),PLATE));
  d=near(d,part(rodz(lower,.018,.581,.596),RUBBER));
  d=near(d,part(ringz(lower,.014,.004,.633,.658),STEEL));
  d=near(d,part(rodz(lower,.0095,.642,.650),RUBBER));
  d=near(d,part(slab(p,-.019,.019,-.040,-.009,.597,.646,.002),PLATE));
  // Corrugated hand slide. The bottom flange rides over the return, its
  // square back stop contacting the front of the fixed bank on full pull.
  vec3 f=p+vec3(0.,0.,pull);
  vec3 fs=vec3(abs(f.x),f.y,f.z);
  float slide=slab(f,-.028,.028,-.062,-.020,.284,.513,.005);
  slide=max(slide,(f.z+.48*y-.495)*.9);
  slide=max(slide,(.270-f.z-.36*y)*.94);
  slide=max(slide,(x-y-.078)*.7071);
  d=near(d,part(slide,PLATE));
  float comb=slab(fs,.026,.030,-.051,-.025,.298,.497,.002);
  float tooth=abs(cell(f.z-.4*y,.016))-.004;
  d=near(d,part(max(comb,tooth),RUBBER));
  d=near(d,part(slab(fs,.024,.029,-.043,-.020,.283,.294,.001),STEEL));
  d=near(d,part(slab(fs,.024,.029,-.043,-.020,.499,.511,.001),COPPER));
  d=near(d,part(slab(f,-.017,.017,-.064,-.059,.303,.496,.002),RUBBER));
#if RAIL == 0
  d=near(d,collectiveIron(p,.621));
#endif
#ifndef AIMED
  // Short stock with a high comb, a raked heel and a dark rubber boot.
  d=near(d,part(slab(p,-.018,.018,-.039,-.017,-.151,-.019,.004),STEEL));
  d=near(d,part(slab(p,-.019,.019,-.037,-.015,-.103,-.089,.001),RUBBER));
  float heel=slab(p,-.023,.023,-.089,.003,-.253,-.113,.005);
  heel=max(heel,(z-y+.089)*.7071);
  d=near(d,part(heel,RUBBER));
  float combTop=slab(p,-.024,.024,-.038,.015,-.251,-.115,.005);
  combTop=max(combTop,(y+z+.116)*.7071);
  d=near(d,part(combTop,PLATE));
  d=near(d,part(slab(s,.022,.024,-.043,-.034,-.226,-.164,.001),COPPER));
  d=near(d,part(slab(p,-.025,.025,-.091,.014,-.265,-.248,.003),RUBBER));
  d=near(d,part(slab(p,-.026,.026,-.081,.009,-.258,-.252,.001),STEEL));
#ifdef RIFLE_PROFILE
  d=near(d,profileGrip(p));
#else
  d=near(d,grip(p));
#endif
  d=near(d,part(slab(p,-.016,.016,-.045,-.021,-.044,.080,.002),PLATE));
  d=near(d,part(bar(p,vec2(.022,-.039),vec2(.017,-.064),.004,.004),STEEL));
  d=near(d,part(slab(p,-.010,.010,-.078,-.070,-.022,.066,.002),STEEL));
  d=near(d,part(slab(p,-.011,.011,-.077,-.035,.054,.066,.002),PLATE));
#endif
  return d;
}
