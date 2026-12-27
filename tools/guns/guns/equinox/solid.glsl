// Equinox. The upper casting is pierced through. A single lens fires
// below it, in a tapered dark shoe enclosed by the lower silver jacket.
const vec2 BACK[8] = vec2[8](
  vec2(.107,-.035),vec2(.100,-.011),vec2(.123,.015),vec2(.143,.026),
  vec2(.166,.023),vec2(.166,-.040),vec2(.149,-.050),vec2(.126,-.046));
const vec2 HANDLE[8] = vec2[8](
  vec2(.090,-.125),vec2(.095,-.082),vec2(.106,-.051),vec2(.122,-.027),
  vec2(.178,-.031),vec2(.179,-.056),vec2(.157,-.084),vec2(.148,-.133));
const vec2 SCALE[8] = vec2[8](
  vec2(.094,-.122),vec2(.099,-.083),vec2(.111,-.054),vec2(.125,-.036),
  vec2(.174,-.040),vec2(.175,-.054),vec2(.151,-.082),vec2(.142,-.128));
float forged(vec3 q,vec2 edge[8], float w, float r) {
  vec2 u=vec2(poly(q.zy,edge),q.x-w)+r;
  return length(max(u,0.))+min(max(u.x,u.y),0.)-r;
}
vec2 solid(vec3 p) {
  vec3 q=vec3(abs(p.x),p.yz);
  float x=q.x,y=p.y,z=p.z;
  vec2 d=part(forged(q,BACK,.015,.003),PLATE);
  if(z<.255){
    // Curved dark scales follow the two shared palm contacts.
    d=near(d,part(forged(q,HANDLE,.015,.003),STEEL));
    float pad=forged(q,SCALE,.019,.0065);
    float foot=max(pad,y+.116);
    d=near(d,part(pad,RUBBER));
    d=near(d,part(foot-.0008,PLATE));
    vec3 pin=q-vec3(0.,-.070,.134);
    d=near(d,part(rodx(pin,.0058,.018,.020),PLATE));
    d=near(d,part(hexz(pin.zyx,.0029,.019,.021),STEEL));
    // Half-round trigger bow, clipped into the front of the bottom strap.
    float bow=max(slab(p,-.030,.030,-.071,-.032,.162,.237,.018),x-.006);
    bow=max(bow,-slab(p,-.021,.021,-.065,-.029,.168,.231,.015));
    d=near(d,part(bow,PLATE));
    d=near(d,part(bar(p,vec2(.191,-.034),vec2(.189,-.052),.0035,.005),STEEL));
    d=near(d,part(bar(p,vec2(.189,-.052),vec2(.196,-.059),.003,.005),STEEL));
    // The rear shield stays in view as the rotor moves out to the left.
    d=near(d,part(rodz(p,.030,.153,.167),PLATE));
    d=near(d,part(ringz(p,.027,.002,.150,.156),STEEL));
    d=near(d,part(rodz(p,.024,.148,.155),RUBBER));
    d=near(d,part(rodz(p,.020,.145,.150),STEEL));
    d=near(d,part(ringz(p,.017,.0014,.144,.148),ACCENT));
    float back=slab(p,-.013,.013,-.021,.034,.112,.156,.005);
    d=near(d,part(max(back,(x+y-.040)*.707107),PLATE));
    // Black recess and a horizontal jade charge bar on the rear face.
    d=near(d,part(slab(p,-.011,.011,.009,.023,.109,.117,.001),RUBBER));
    d=near(d,part(slab(p,-.008,.008,.014,.018,.108,.110,.0006),ACCENT));
    d=near(d,part(slab(p,-.004,.004,-.001,.009,.099,.118,.001),STEEL));
    d=near(d,part(bar(p,vec2(.111,.005),vec2(.098,.019),.004,.006),PLATE));
    d=near(d,part(slab(p,-.007,.007,.017,.022,.087,.101,.001),STEEL));
  }
  // Silver swept brow over a captive drum. Longitudinal edges are parallel.
  float brow=slab(p,-.019,.019,.026,.043,.124,.265,.002);
  brow=max(brow,(x+y-.056)*.707107);
  brow=max(brow,(z-y-.222)*.707107);
  d=near(d,part(brow,STEEL));
  d=near(d,part(slab(p,-.010,.010,.041,.044,.156,.241,.001),PLATE));
  d=near(d,part(slab(p,-.002,.002,.043,.045,.173,.224,.0007),ACCENT));
  d=near(d,part(slab(p,-.013,.013,-.039,-.029,.135,.268,.002),PLATE));
  d=near(d,part(slab(q,.012,.015,-.037,-.033,.164,.245,.001),STEEL));
  d=near(d,part(slab(p,-.018,.018,-.043,.038,.251,.266,.003),STEEL));
  // A fork, guided by the same lateral travel as the cylinder.
  float travel=0.;
#ifdef MOVED
  travel=pull;
#endif
  vec3 axle=p+vec3(travel,0.,0.);
  d=near(d,part(slab(p,-travel-.007,.009,-.006,.006,.251,.260,.002),PLATE));
  d=near(d,part(rodz(axle,.007,.245,.264),RUBBER));
  d=near(d,part(ringz(axle,.006,.001,.241,.248),STEEL));
  if (travel>.003) {
    d=near(d,part(rodz(p,.013,.167,.188),RUBBER));
    d=near(d,part(rodz(p,.013,.231,.245),RUBBER));
    d=near(d,part(rodz(p,.010,.169,.243),ACCENT));
    d=near(d,part(slab(p,-.024,-.010,.030,.036,.164,.240,.001),ACCENT));
  }
  if(z>.234){
    // Cut-away prow with the lens below the lightening rib.
    float body=slab(p,-.019,.019,-.025,.015,.261,.515,.0025);
    body=max(body,(x-y-.036)*.707107);
    body=max(body,(z+.56*y-.502)*.8725);
    float seam=slab(q,.018,.026,-.018,.010,.274,.476,.002);
    d=near(d,part(max(body,-seam),STEEL));
    d=near(d,part(slab(q,.017,.0185,-.017,.009,.276,.474,.001),PLATE));
    d=near(d,part(slab(q,.0175,.019,-.016,.004,.278,.472,.001),STEEL));
    float zap=slab(q,.018,.020,-.002,.003,.282,.310,.0006);
    d=near(d,part(max(zap,abs(z-.296+.63*y)-.010),ACCENT));
    d=near(d,part(slab(p,-.013,.013,-.028,-.021,.267,.506,.002),PLATE));
    d=near(d,part(slab(p,-.017,.017,-.046,-.022,.237,.263,.003),PLATE));
    d=near(d,part(rodx(q-vec3(0.,-.014,.258),.005,.016,.020),PLATE));
    d=near(d,part(hexz((q-vec3(0.,-.014,.258)).zyx,.002,.019,.021),RUBBER));
    float snout=slab(p,-.015,.015,-.016,.013,.485,.516,.002);
    snout=max(snout,(x-y-.024)*.707107);
    d=near(d,part(snout,RUBBER));
    d=near(d,part(ringz(p,.010,.002,.514,.520),PLATE));
    d=near(d,part(ringz(p,.0068,.0014,.514,.518),ACCENT));
    // Pierced dorsal rail with a narrow dark lining, two short ports and
    // one long slot. Leave uninterrupted highlights along both shoulders.
    float beam=slab(p,-.012,.012,.013,.039,.246,.497,.0018);
    beam=max(beam,(z-y-.459)*.707107);
    float cut=min(min(
      slab(p,-.032,.032,.019,.033,.274,.299,.006),
      slab(p,-.032,.032,.019,.033,.305,.433,.006)),
      slab(p,-.032,.032,.019,.033,.440,.475,.006));
    d=near(d,part(max(beam,-cut),STEEL));
    float lining=slab(p,-.011,.011,.016,.036,.268,.478,.001);
    d=near(d,part(max(lining,-(cut+.002)),RUBBER));
    d=near(d,part(slab(p,-.004,.004,.037,.040,.271,.471,.001),PLATE));
    d=near(d,part(slab(q,.011,.017,.012,.016,.274,.472,.001),PLATE));
    // The two bright flats meet at a recessed dark joint.
    d=near(d,part(slab(q,.017,.0195,-.021,.010,.314,.319,.001),PLATE));
    d=near(d,part(slab(q,.017,.0195,-.014,.008,.321,.325,.001),STEEL));
    d=near(d,part(slab(q,.018,.020,-.003,.002,.436,.459,.0008),PLATE));
  }
  // The same two open hooks as the long guns, lowered and set into the
  // raised brow. The blade stays on the shared axis through recoil.
  if(y>.010){
#if RAIL==1
    d=near(d,part(slotted(p-vec3(0.,.0108,0.),.0220,.128,.250),PLATE));
#else
    vec3 s=p-vec3(0.,.0067,.145);
    vec2 sights=collectiveIron(s/vec3(z<.300?1.18:.82,.70,.75),.448);
    d=near(d,vec2(sights.x*.70,sights.y));
#endif
  }
  return d;
}
