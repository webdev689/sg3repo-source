// Long grip: a ribbed column hung from a clamp under the handguard, raked a little forward, flared at its foot.
const vec3 HUNG = vec3(0., -.0300, .3650);
vec2 solid(vec3 p) {
  vec2 d = vec2(9., 0.);
  vec3 q = p - HUNG;
  q.z -= -q.y * .10;
  float t = -q.y;
  d = near(d, part(slab(p, -.0150, .0150, -.0345, -.0250, .3350, .3970, .0016), PLATE));
  float r = .0148 + .0020 * smoothstep(.095, .116, t);
  float c = max((length(q.xz / vec2(1., 1.15)) - r) * .9, abs(q.y + .0600) - .0580);
  d = near(d, vec2(c, float(RUBBER) + (t > .016 && t < .108 && abs(cell(t, .0165)) > .0066 ? DARK : 0.)));
  d = near(d, part(max((length(q.xz / vec2(1., 1.15)) - .0174) * .9, abs(q.y + .1210) - .0035), STEEL));
  d = near(d, part(rodx(p - vec3(0., -.0300, .3830), .0046, -.0180, -.0140), STEEL));
  return d;
}
