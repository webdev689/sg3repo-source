// Common rail, V and front fibre for Jovian long guns.
vec2 sights(vec3 p, vec3 post) {
  vec3 q = vec3(abs(p.x), p.yz);
  vec2 d = part(slab(p, -.017, .017, .021, .031, -.031, .135, .003), PLATE);
  d = near(d, part(slab(q, .012, .018, .030, .035, -.022, .180, .001), STEEL));
#if RAIL == 0
  // The two swept blades share a low pedestal. Their upper bevels frame an
  // open V. The cobalt light pipes are recessed into the face of each blade.
  d = near(d, part(slab(p, -.019, .019, .030, .043, -.017, .027, .002), RUBBER));
  d = near(d, part(slab(p, -.017, .017, .041, .048, -.015, .022, .002), STEEL));
  float inner = (p.y - .050 - .74*q.x) * .804;
  float outer = (q.x - .015 - .44*(p.y - .043)) * .915;
  float blade = slab(q, -.003, .022, .045, .064, -.014, .019, .001);
  blade = max(max(blade, inner), outer);
  // The lip shortens towards the upper edge, leaving daylight behind the tip.
  blade = max(blade,(p.z - .011 + .8*(p.y - .054)) * .78);
  float metal = float(PLATE);
  if (inner > -.00135 || outer > -.0013 || p.y > .0626) metal = float(STEEL);
  if (p.z < -.013 && q.x > .0055 && q.x < .017 && abs(inner + .0031) < .0013) metal = float(COPPER);
  d = near(d, vec2(blade, metal));
  // Striped clamp and screw heads under the notch.
  d = near(d, part(slab(p, -.013, .013, .034, .043, -.019, -.016, .001), STEEL));
  d = near(d, part(slab(p, -.008, .008, .037, .040, -.020, -.018, .0005), RUBBER));
  d = near(d, part(rodz(q-vec3(.015, .037, 0.), .0025, -.020, -.016), PLATE));
  // Tapered front blade. Its red fibre crosses the sight line at the bore axis.
  p = post;
  q = vec3(abs(p.x), p.yz);
  float foot = slab(p, -.014, .014, .034, .057, .617, .655, .002);
  foot = max(foot,(q.x - .006 + .62*(p.y - .057)) * .85);
  d = near(d, part(foot, STEEL));
  d = near(d, part(slab(p, -.0075, .0075, .052, .066, .626, .647, .001), RUBBER));
  d = near(d, part(slab(p, -.004, .004, .060, .070, .625, .645, .001), HOT));
#else
  float rail = slab(p, -.016, .016, .027, .035, -.020, .199, .001);
  d = near(d, part(max(rail, -max(abs(cell(p.z, .021)) - .005, .031 - p.y)), PLATE));
#endif
  return d;
}
vec2 sights(vec3 p) { return sights(p, p); }
