// Laser: a short round light, tucked where the handguard's left shoulder meets the rail, so near the bore that its beam
// runs with the barrel. A rubber collar holds it, and the collar's arm hooks over the rail. Its back is closed and
// flat: all its light is at the front, past a violet head wide enough to show from behind, so it can only be read as
// pointing the way the gun does.
const vec2 SEAT = vec2(-.0278, .0210);
vec2 solid(vec3 p) {
  vec2 d = vec2(9., 0.);
  vec3 q = vec3(p.xy - SEAT, p.z);
  d = near(d, part(prism(p,
                         vec2[8](vec2(-.0278, .0150), vec2(-.0278, .0300), vec2(-.0180, .0312), vec2(-.0085, .0312),
                                 vec2(-.0085, .0262), vec2(-.0118, .0225), vec2(-.0150, .0160), vec2(-.0210, .0110)),
                         .2480, .2700),
                   RUBBER));
  d = near(d, part(rodz(q, .0116, .2480, .2700), RUBBER));
  d = near(d, part(rodz(q, .0096, .2080, .3000), STEEL));
  d = near(d, part(rodz(q, .0110, .2340, .2430), COPPER));
  return near(d, part(rodz(q, .0126, .2920, .3100), COPPER));
}
