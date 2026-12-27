// The fuel tank, in the well's own axes: pressed flutes between raised bands, an amber band with its hazard marks, a
// glass that shows what is left, and a valve wheel on the face toward the eye.
vec2 solid(vec3 p) {
  vec3 q = p - vec3(-.0160, -.0640, .1880);
  float a = atan(q.y, q.x), l = length(q.xy), z = q.z;
  vec2 d = part(rodz(q, .0370, -.0760, .0640) - .0050, STEEL);
  d = near(d, part(conez(q, .0415, .0230, .0670, .0870), STEEL));
  if (abs(z) < .0640) {
    float c = (fract(a * 10. / 6.2832) - .5) * l * .62832;
    d.x = max(d.x, -max(abs(c) - .0062, max(.0392 - l, abs(z - .0060) - .0400)));
  }
  d = near(d, part(min(ringz(q, .0430, .0036, -.0860, -.0740), ringz(q, .0430, .0036, .0480, .0600)), PLATE));
  float mk = fract(a * 14. / 6.2832 + z * 16.);
  d = near(d, vec2(ringz(q, .0436, .0030, -.0700, -.0440), float(AMBER) + (mk < .38 ? DARK : 0.)));
  // The valve face: dished, a bright collar, a wheel on three spokes.
  d.x = max(d.x, -rodz(q, .0355, -.1200, -.0780));
  d = near(d, part(ringz(q, .0385, .0028, -.0890, -.0760), STEEL));
  d = near(d, part(length(vec2(l - .0225, z + .0960)) - .0044, AMBER));
  float s = a + .5, f = s - floor(s / 2.0944 + .5) * 2.0944;
  d = near(d, part(box(vec3(l * cos(f) - .0115, l * sin(f), z + .0960), vec3(.0115, .0032, .0030), .0012), AMBER));
  d = near(d, part(rodz(q, .0075, -.1010, -.0760), BRASS));
  vec2 r = vec2(cos(2.55) * q.x + sin(2.55) * q.y, cos(2.55) * q.y - sin(2.55) * q.x);
  d = near(d, part(box(vec3(r.x - .0425, r.y, z - .0060), vec3(.0046, .0054, .0360), .0016), GAUGE));
  return near(d, part(max(box(vec3(r.x - .0415, r.y, z - .0060), vec3(.0046, .0080, .0400), .0016),
                          -box(vec3(r.x - .0425, r.y, z - .0060), vec3(.0200, .0056, .0364), .0010)), BRASS));
}
