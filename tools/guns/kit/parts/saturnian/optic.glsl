// Saturnian folded prism. A rounded ocular fits inside a broad, bevelled
// housing. Four breaks in the light ring line up with the four axial marks.
float shell(vec2 q) {
  vec2 a = abs(q);
  return max(max(a.x, a.y + .0015), (a.x + a.y - .002) * .70710678);
}
vec2 solid(vec3 p) {
  vec3 q = p - vec3(0., .064, 0.);
  float x = abs(q.x), y = q.y, z = p.z;
  float r = length(q.xy), h = shell(q.xy);
  float edge = max(h - .024, .0216 - r), span = max(-.008 - z, z - .019);
  float cup = max(max(edge, span), (edge + span + .0012) * .70710678);
  vec2 d = part(cup, PLATE);
  d = near(d, part(ringz(q, .0212, .0009, -.0077, .003), STEEL));
  float band = max(ringz(q, .0200, .00064, -.0068, .002), .005 - min(x, abs(y)));
  d = near(d, part(band, COPPER));
  d = near(d, part(ringz(q, .0198, .001, -.005, .006), RUBBER));
  d = near(d, part(rodz(q, .019, -.003, 0.), GLASS));
  // Two broad armour strips alongside the ocular, each with a locking pin.
  vec3 side = vec3(x, y, z);
  d = near(d, part(slab(side, .0230, .0252, -.007, .007, -.005, .014, .0009), STEEL));
  d = near(d, part(rodx(side, .0051, .024, .0262), RUBBER));
  d = near(d, part(rodx(side, .0032, .025, .0268), PLATE));
  // The bridge is shorter than the hood, leaving both ends visible in profile.
  d = near(d, part(max(h - .0218, max(.015 - z, z - .092)), STEEL));
  d = near(d, part(max(h - .023, abs(z - .021) - .003), COPPER));
  d = near(d, part(max(h - .0228, abs(z - .076) - .006), PLATE));
  d = near(d, part(slab(side, .020, .0226, -.006, .006, .030, .065, .001), PLATE));
  d = near(d, part(slab(side, .022, .023, -.002, .002, .036, .059, .0004), RUBBER));
  d = near(d, part(rodz(q, .016, .089, .135), RUBBER));
  d = near(d, part(rodz(q, .019, .109, .131), PLATE));
  d = near(d, part(rodz(q, .0195, .111, .117), STEEL));
  d = near(d, part(ringz(q, .017, .003, .130, .141), PLATE));
  d = near(d, part(rodz(q, .014, .133, .136), GLASS));
  // A low cap covers the elevation spindle. The windage wheel sits on the left.
  vec3 spindle = q - vec3(0., 0., .046);
  d = near(d, part(rody(spindle, .010, .019, .029), RUBBER));
  d = near(d, part(rody(spindle, .012, .029, .033), STEEL));
  d = near(d, part(rodx(spindle, .009, -.030, -.021), RUBBER));
  d = near(d, part(rodx(spindle, .010, -.035, -.030), STEEL));
  float mount = slab(p, -.0165, .0165, .033, .049, .004, .102, .001);
  mount = max(mount, -slab(p, -.011, .011, .030, .038, 0., .105, .0005));
  d = near(d, part(mount, PLATE));
  vec3 bolt = vec3(x - .013, p.y - .04, z);
  d = near(d, part(rodz(bolt, .0031, .002, .007), STEEL));
  d = near(d, part(hexz(bolt, .0015, .0015, .003), RUBBER));
  return d;
}
