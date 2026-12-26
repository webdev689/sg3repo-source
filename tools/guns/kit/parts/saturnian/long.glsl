// The original hand seat and rake run through a ribbed carbon sleeve.
// Both cheeks of the clamp carry the same latch and charge window.
const vec3 HUNG = vec3(0., -.0300, .3650);
vec2 solid(vec3 p) {
  vec3 q = p - HUNG;
  q.z += q.y * .10;
  float t = -q.y;
  float radius = length(q.xz / vec2(1., 1.15));
  float r = .0148 + .002 * smoothstep(.095, .116, t);
  float cut = max(abs(cell(t - .020, .018)) - .0024, abs(t - .065) - .039);
  float shell = max((radius - r) * .9, abs(t - .060) - .058);
  shell = max(shell, -max(cut, r - .0016 - radius));
  vec2 d = part(shell, RUBBER);
  float foot = max((radius - .0174) * .9, abs(t - .121) - .0035);
  d = near(d, part(foot, STEEL));
  // A short ferrule closes the jacket at the clamp.
  d = near(d, part(max((radius - .0164) * .9, abs(t - .012) - .009), PLATE));
  vec3 side = vec3(abs(p.x), p.yz);
  d = near(d, part(slab(p, -.015, .015, -.0345, -.025, .335, .397, .0016), STEEL));
  d = near(d, part(slab(side, .010, .017, -.041, -.028, .345, .388, .002), PLATE));
  d = near(d, part(slab(side, .016, .0178, -.038, -.031, .351, .372, .001), COPPER));
  vec3 screw = side - vec3(0., -.0335, .382);
  d = near(d, part(rodx(screw, .0046, .014, .018), STEEL));
  return near(d, part(rodx(screw, .0023, .017, .0184), RUBBER));
}
