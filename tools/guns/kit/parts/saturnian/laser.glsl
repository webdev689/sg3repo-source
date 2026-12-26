// Left rail. A dark, solid rear cap faces the player. The emitter window
// sits at the forward end of the bezel, on the kit's original light socket.
const vec2 SEAT = vec2(-.0278, .0210);
vec2 solid(vec3 p) {
  vec3 q = vec3(p.xy - SEAT, p.z);
  float clampArm = prism(p,
                         vec2[8](vec2(-.0278, .0150), vec2(-.0278, .0300), vec2(-.0180, .0312), vec2(-.0085, .0312),
                                 vec2(-.0085, .0262), vec2(-.0118, .0225), vec2(-.0150, .0160), vec2(-.0210, .0110)),
                         .2480, .2700);
  vec2 d = part(clampArm, RUBBER);
  // The saddle spans the jacket. Its far catch is visible in a true
  // right profile, even when the left-side emitter is fully occluded.
  d = near(d, part(slab(p,-.020,.029,.022,.032,.246,.272,.002),STEEL));
  d = near(d, part(slab(p,.016,.032,.005,.030,.241,.278,.003),PLATE));
  d = near(d, part(slab(p,.030,.033,.009,.026,.244,.275,.0015),RUBBER));
  d = near(d, part(slab(p,.032,.034,.013,.023,.248,.271,.001),COPPER));
  d = near(d, part(rodz(q, .0096, .208, .300), STEEL));
  d = near(d, part(rodz(q, .0101, .208, .216), PLATE));
  d = near(d, part(rodz(q, .011, .234, .243), RUBBER));
  d = near(d, part(rodz(q, .0116, .248, .270), PLATE));
  // Raised thumb switch on the outside of the collar.
  d = near(d, part(slab(q, -.0122, -.009, -.0064, .0064, .246, .272, .0015), STEEL));
  d = near(d, part(slab(q, -.0128, -.011, -.0045, .0045, .248, .270, .001), RUBBER));
  d = near(d, part(slab(q, -.0132, -.012, -.0019, .0019, .252, .263, .0006), COPPER));
  d = near(d, part(conez(q, .0096, .0126, .286, .292), RUBBER));
  d = near(d, part(rodz(q, .0126, .292, .304), PLATE));
  d = near(d, part(rodz(q, .0125, .3038, .3075), COPPER));
  d = near(d, part(ringz(q, .0099, .0023, .3074, .310), STEEL));
  return near(d, part(rodz(q, .0078, .306, .310), BEAD));
}
