// The drum of six, in the well's own axes, its back to the eye: a brass head for each round, a brass collar round the
// count of what is left, deep flutes between them, and an amber band near the nose. `pull` turns it on by so much of
// one chamber.
const float STEP = 1.0472;
vec2 solid(vec3 p) {
  vec3 q = p - vec3(-.0020, -.0400, .1700);
  float z = q.z, l = length(q.xy), a = atan(q.x, q.y) + pull * STEP, f = a - floor(a / STEP + .5) * STEP,
        g = a - (floor(a / STEP) + .5) * STEP;
  vec2 m = vec2(l * sin(f), l * cos(f)), u = vec2(l * sin(g), l * cos(g) - .0620);
  float fl = length(u) - .0135 + (z < .0300 ? (.0300 - z) * 1.2 : 0.);
  vec2 d = part(max(rodz(q, .0550, .0040, .0980) - .0012, -fl) * .9, STEEL);
  float tooth = (fract(a * 12. / 6.2832 + .5) - .5) * l * .5236;
  d = near(d, part(max(ringz(q, .0525, .0044, -.0036, .0070), .0036 - abs(abs(tooth) - .0138)), PLATE));
  if (l > .0460) d = near(d, part(max(ringz(q, .0550, .0030, .0700, .0860), .0148 - length(u)), AMBER));
  float v = m.y - .0380;
  vec3 r = vec3(m.x, v, z);
  float e = length(r.xy);
  d.x = max(d.x, -rodz(r, .0156, -.0200, .0040));
  d = near(d, vec2(max(rodz(r, .0144, -.0020, .0180) - .0008, -ringz(r, .0090, .0010, -.0200, -.0016)),
                   float(BRASS) + ((e > .0076 && e < .0104) || e < .0038 ? DARK : LIGHT)));
  d = near(d, part(ringz(q, .0176, .0020, -.0100, .0050) - .0006, BRASS));
  d = near(d, part(rodz(q, .0166, -.0076, .0034), GAUGE));
  return near(d, part(length(vec3(m.x, v, max(abs(z - .0900) - .0070, 0.))) - .0138, COPPER));
}
