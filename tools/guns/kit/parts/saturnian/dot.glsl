// Saturnian reflex. The brow is narrower than the cheeks. Each cheek runs down
// into a swept strut that meets the clamp at the back of the emitter.
float hood(vec2 p, float w, float h, float top, float bottom) {
  float x = abs(p.x);
  return max(max(x - w, abs(p.y) - h), max(x - w + p.y - h + top, x - w - p.y - h + bottom) * .70710678);
}
vec2 solid(vec3 p) {
  vec3 q = p - vec3(0., .064, .033);
  float x = abs(q.x), y = q.y, z = q.z;
  float rim = hood(q.xy, .0192, .0188, .008, .003);
  float opening = hood(q.xy, .0162, .0154, .0065, .002);
  float span = max(-z, z - .018);
  float arch = max(max(rim, -opening), span);
  arch = max(arch, (max(rim, -opening) + span + .0009) * .70710678);
  vec2 d = part(arch, STEEL);
  // The rear cut takes a dark gasket and one short light on each shoulder.
  float seal = max(hood(q.xy, .0172, .0164, .007, .002), -opening);
  d = near(d, part(max(seal, abs(z) - .0003), RUBBER));
  float light = max(abs((x + y - .0282) * .70710678) - .00058, abs(x - .0150) - .0027);
  d = near(d, part(max(light, abs(z) - .00035), COPPER));
  d = near(d, part(max(opening, abs(z - .0045) - .0005), GLASS));
  vec3 side = vec3(x, y, z);
  float leg = slab(side, .0161, .0203, -.021, .005, -.022, .024, .0008);
  leg = max(leg, max((y - z - .004) * .70710678, (z + .48 * y - .017) * .9));
  d = near(d, part(leg, PLATE));
  // The inlaid slash follows the strut and remains visible on a small side icon.
  vec3 slash = side;
  slash.zy = turn(.78539816) * (side.zy + vec2(.006, .008));
  d = near(d, part(slab(slash, .020, .0207, -.0026, .0026, -.009, .009, .0003), RUBBER));
  d = near(d, part(slab(slash, .0205, .021, -.00145, .00145, -.0075, .0075, .0002), COPPER));
  d = near(d, part(rodx(side - vec3(0., -.009, .005), .004, .017, .0216), STEEL));
  d = near(d, part(rodx(side - vec3(0., -.009, .005), .0025, .021, .022), RUBBER));
  // The optical deck slopes out of view below the glass.
  float bridge = slab(q, -.0192, .0192, -.023, -.0154, -.024, .033, .0014);
  bridge = max(bridge, (y + .0154 - .21 * max(-.023, min(z, 0.))) * .9786);
  bridge = max(bridge, -slab(q, -.0048, .0048, -.0206, -.012, -.018, -.004, .0007));
  d = near(d, part(bridge, PLATE));
  d = near(d, part(slab(q, -.0039, .0039, -.021, -.0192, -.018, -.011, .0005), RUBBER));
  d = near(d, part(slab(q, -.0027, .0027, -.0194, -.0183, -.014, -.011, .0002), COPPER));
  d = near(d, part(slab(q, -.008, .008, -.0233, -.0195, -.025, -.020, .0007), RUBBER));
  d = near(d, part(slab(q, -.004, .004, -.0221, -.0208, -.0255, -.024, .0002), COPPER));
  vec3 bolt = vec3(x - .013, y + .021, z);
  d = near(d, part(rodz(bolt, .003, -.0256, -.021), STEEL));
  d = near(d, part(hexz(bolt, .00155, -.026, -.025), RUBBER));
  // Dovetail jaws with knurled side wheels.
  float foot = slab(p, -.016, .016, .0335, .0415, .005, .082, .0003);
  d = near(d, part(max(foot, -slab(p, -.011, .011, .030, .038, 0., .085, .0003)), STEEL));
  vec3 wheel = vec3(x, p.y - .038, p.z - .027);
  d = near(d, part(rodx(wheel, .006, .015, .019), RUBBER));
  d = near(d, part(rodx(wheel, .004, .018, .0196), STEEL));
  d = near(d, part(rodx(wheel, .002, .0192, .020), RUBBER));
  return d;
}
