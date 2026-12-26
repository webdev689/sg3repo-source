// Each polished tooth carries a jade window on the rim and a recessed
// contact on the rear face. The wider Quickdraw rotor has a second band.
vec2 solid(vec3 p) {
  const bool quick = LONG > .15;
  const float r = quick ? .029 : .027;
  const float stepAngle = 6.28318530718 / (quick ? 9. : 6.);
  const float aperture = quick ? .0042 : .0058;
  vec3 q = p - vec3(0.,0.,.209);
  float angle = floor(atan(q.x,q.y+.0000001) / stepAngle + .5) * stepAngle;
  vec3 cellp = vec3(turn(-angle) * q.xy, q.z);
  vec3 plug = cellp - vec3(0.,.018,0.);
  float hole = rodz(plug,aperture+.001,-.051,-.027);
  float flute = limb(cellp,vec3(0.,r+.002,-.026),vec3(0.,r+.002,.022),aperture+.0019);
  float shell = max(rodz(q,r,-.034,.035),-min(hole,flute));
  vec2 d = part(shell,STEEL);
  d = near(d,part(max(rodz(q,r-.003,-.031,.026),-hole),PLATE));
  d = near(d,part(slab(cellp,-.0019,.0019,r-.004,r-.002,-.022,.010,.0007),ACCENT));
  d = near(d,part(max(rodz(q,r+.0004,-.040,-.033),-hole),PLATE));
  d = near(d,part(rodz(plug,aperture,-.0395,-.031),RUBBER));
  d = near(d,part(rodz(plug,aperture*.69,-.0403,-.039),ACCENT));
  d = near(d,part(rodz(plug,aperture*.39,-.0405,-.039),BEAD));
  d = near(d,part(rodz(q,.012,-.040,.040),RUBBER));
  d = near(d,part(ringz(q,.009,.0013,-.0415,-.039),STEEL));
  d = near(d,part(hexz(q,.006,-.042,-.039),PLATE));
  d = near(d,part(rodz(q,r-.001,.034,.041),RUBBER));
  d = near(d,part(ringz(q,r-.0004,.0009,.029,.034),ACCENT));
  if (quick) d = near(d,part(ringz(q,r,.0009,.021,.025),ACCENT));
  return near(d,part(ringz(q,r,.0009,.037,.041),STEEL));
}
