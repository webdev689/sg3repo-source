// The shaft follows the kit's long-grip hand pose, tilted forward from
// the saddle. Ribs are cut into the rubber to keep the same outer fit.
vec2 solid(vec3 p) {
  vec3 q = p - vec3(0., -.030, .365);
  float t = -q.y;
  q.z -= t * .10;
  float r = length(q.xz / vec2(1., 1.15));
  float radius = .0148 + .002 * smoothstep(.095, .116, t);
  float band = abs(cell(t - .027, .013));
  float shaft = max((r - radius) * .9, abs(t - .060) - .058);
  float rib = max(max(band - .0016, abs(t - .060) - .032), .003 - abs(q.z));
  vec2 d = part(max(shaft, -.9 * rib), RUBBER);

  // The clamp has two exposed posts and a cobalt lift tab.
  vec3 side = vec3(abs(p.x), p.yz);
  d = near(d, part(slab(p, -.019, .019, -.035, -.0245, .335, .397, .002), STEEL));
  d = near(d, part(slab(p, -.017, .017, -.049, -.032, .342, .390, .003), PLATE));
  d = near(d, part(slab(side, .016, .020, -.046, -.033, .352, .380, .001), RUBBER));
  d = near(d, part(slab(side, .018, .021, -.042, -.035, .354, .378, .001), AMBER));
  vec3 pin = vec3(side.x, p.y + .033, abs(p.z - .366) - .022);
  d = near(d, part(rodx(pin, .0045, .015, .020), RUBBER));
  d = near(d, part(rodx(pin, .0025, .019, .021), BRASS));

  // A narrow spine on each side between the two sets of ribs.
  vec3 face = vec3(abs(q.x), q.yz);
  d = near(d, part(slab(face, .011, .015, -.098, -.023, -.005, .005, .0015), PLATE));
  d = near(d, part(slab(face, .014, .0155, -.050, -.026, -.003, .003, .0005), BRASS));
  d = near(d, part(slab(face, .014, .0155, -.060, -.055, -.003, .003, .0005), CYAN));

  vec3 foot = vec3(q.x, q.y, q.z / 1.15);
  d = near(d, part(rody(foot, .0165, -.112, -.103), AMBER));
  d = near(d, part(rody(foot, .0174, -.121, -.111), PLATE));
  return near(d, part(rody(foot, .014, -.123, -.120), STEEL));
}
