// The optic, a short prism scope, in the hand and before the eye the one model. Its own axes: the tube's middle at 0, z
// 0 at the cup's near edge, the rail's top 25.5 mm below.
vec2 solid(vec3 p) {
  p -= vec3(0., .0547, .0200);
  vec2 d = vec2(9., 0.);
  float x = p.x, y = p.y, z = p.z, r = length(p.xy), a = atan(p.y, p.x), ax = abs(x);
  // The rubber cup, cut into grips, its lip rolled in.
  float c = max(max(r - .0186, .0163 - r), abs(z - .0060) - .0060);
  c = max(c, (r - .0186 - z + .0016) * .7071);
  c = max(c, (.0163 - r - z + .0010) * .7071);
  float g = abs(fract(a * 16. / 6.2832) - .5) * 6.2832 / 16. * r;
  c = max(c, -max(g - .00058, .0174 - r));
  d = near(d, part(c * .9, RUBBER));
  // Inside: a turned step, the violet ring, the seat of the glass.
  d = near(d, part(max(max(r - .0170, .0154 - r), abs(z - .0042) - .0010), RUBBER));
  d = near(d,
           part(max(max(max(r - .0158, .0142 - r), abs(z - .0056) - .0010), (.0142 - r - z + .0052) * .7071), COPPER));
  d = near(d, part(max(max(r - .0150, .0137 - r), abs(z - .0070) - .0010), STEEL));
  // The tube's shoulder behind the cup, the bridge, its bolts, the clamp.
  d = near(d, part(max(rodz(p, .0192, .0130, .0260), .0160 - r), PLATE));
  float b = slab(p, -.0112, .0112, -.0240, -.0120, .0060, .0800, .0008);
  b = max(b, -slab(p, -.0072, .0072, -.0228, -.0196, -.0100, .0075, .0002));
  d = near(d, part(b, PLATE));
  d = near(d, part(slab(p, -.0056, .0056, -.0222, -.0203, .0066, .0100, .0003), COPPER));
  float j = slab(p, -.0154, .0154, -.0300, -.0222, .0020, .0800, .0010);
  j = max(j, (ax - .0154 + y + .0222 + .0026) * .7071);
  j = max(j, -slab(p, -.0101, .0101, -.0320, -.0255, -.0300, .1000, .0002));
  d = near(d, part(j, PLATE));
  // Beyond what the eye behind it sees: the tube, its square middle, the wider front with Dorset's band, the caps on
  // top and at the left, the glass.
  d = near(d, part(rodz(p, .0126, .0200, .1100), PLATE));
  d = near(d, part(slab(p, -.0145, .0145, -.0145, .0140, .0320, .0720, .0034), PLATE));
  d = near(d, part(conez(p, .0130, .0176, .0800, .1020), PLATE));
  d = near(d, part(rodz(p, .0176, .1020, .1220), PLATE));
  d = near(d, part(rodz(p, .0178, .0800, .0870), COPPER));
  d = near(d, part(rody(p - vec3(0., 0., .0520), .0072, .0130, .0190), STEEL));
  d = near(d, part(rodx(p - vec3(0., -.0010, .0520), .0062, -.0186, -.0140), STEEL));
  d = near(d, part(rodz(p, .0137, .0074, .0100), GLASS));
  return d;
}
