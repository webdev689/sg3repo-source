// Marshal. Dorset's revolver: a thin frame round an open window, the fluted cylinder standing proud of it on both sides,
// a round barrel under a vented rib and a full shroud beneath it. z runs forward along the bore, y up.
const vec2 FRAME[8] = vec2[8](
    vec2(.118, -.030), vec2(.121, -.006), vec2(.146, .013), vec2(.160, .023),
    vec2(.177, .023), vec2(.177, -.047), vec2(.152, -.047), vec2(.128, -.040));
const vec2 PALM[8] = vec2[8](
    vec2(.104, -.129), vec2(.113, -.098), vec2(.133, -.062), vec2(.118, -.030),
    vec2(.186, -.040), vec2(.178, -.066), vec2(.164, -.098), vec2(.170, -.136));
const vec2 PAD[8] = vec2[8](
    vec2(.113, -.123), vec2(.120, -.100), vec2(.139, -.064), vec2(.132, -.042),
    vec2(.174, -.047), vec2(.170, -.067), vec2(.157, -.097), vec2(.162, -.129));
const vec2 SPUR[8] = vec2[8](
    vec2(.106, .020), vec2(.104, .027), vec2(.116, .029), vec2(.137, .024),
    vec2(.153, .004), vec2(.146, -.004), vec2(.130, .010), vec2(.119, .019));

float casting(vec3 p, vec2 face[8], float width, float bevel) {
  vec2 d = vec2(poly(p.zy, face), p.x - width) + bevel;
  return min(max(d.x, d.y), 0.) + length(max(d, 0.)) - bevel;
}

// A slotted screw, its head just proud of the plate.
vec2 screw(vec3 p, float x, float y, float z, float r) {
  vec3 q = p - vec3(x, y, z);
  vec2 d = part(rodx(q, r, -.002, .0005), RUBBER);
  q.yz = turn(.50) * q.yz;
  float split = slab(q, .0006, .003, -r, r, -.001, .001, .0003);
  return near(d, part(max(rodx(q, r * .77, .0002, .002), -split), STEEL));
}

vec2 solid(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  // The frame: its back, the strap over the window and the strap under it, which the trigger hangs from.
  vec2 d = part(casting(q, FRAME, .0125, .004), PLATE);
  d = near(d, part(slab(p, -.0095, .0095, .0148, .0240, .150, .276, .0022), PLATE));
  d = near(d, part(slab(p, -.0105, .0105, -.0470, -.0392, .150, .272, .0022), PLATE));
  // The shield the cartridges rest against, as round as the cylinder.
  vec3 wheel = p - vec3(0., -.012, 0.);
  d = near(d, part(max(rodz(wheel, .0255, .169, .1775), -.0385 - p.y), PLATE));
  d = near(d, part(ringz(wheel, .0255, .0009, .1735, .1765), STEEL));
  if (p.z < .275) {
    // A hammer with a cut spur, between the frame's two cheeks.
    float spur = casting(q, SPUR, .0052, .0015);
    float cuts = max(abs(cell(p.z - .1035, .0036)) - .0007, .0255 - p.y);
    d = near(d, part(max(spur, -cuts), STEEL));
    // The grip: two shaped scales in a steel strap, a violet medal in each.
    d = near(d, part(casting(q, PALM, .0135, .004), STEEL));
    float scale = casting(q, PAD, .0185, .0065);
    float grooves = max(abs(cell(p.y - .26 * p.z + .004, .0190)) - .0013, max(.0150 - q.x, p.y + .070));
    d = near(d, part(max(scale, -grooves), RUBBER));
    d = near(d, part(rodx(q - vec3(0., -.058, .155), .0052, .0150, .0190), STEEL));
    d = near(d, part(rodx(q - vec3(0., -.058, .155), .0036, .0160, .0196), COPPER));
    // A round guard with the trigger curling through it.
    float guard = slab(p, -.0062, .0062, -.0700, -.0400, .172, .238, .013);
    guard = max(guard, -slab(p, -.023, .023, -.0655, -.0350, .1775, .2325, .010));
    d = near(d, part(guard, STEEL));
    d = near(d, part(bar(p, vec2(.193, -.043), vec2(.192, -.052), .0030, .0045), STEEL));
    d = near(d, part(bar(p, vec2(.192, -.051), vec2(.198, -.059), .0024, .0045), STEEL));
    // The thumb's latch on the left, and the side plate's screws.
    d = near(d, part(slab(p, -.0170, -.0110, -.0110, -.0010, .146, .166, .002), STEEL));
    d = near(d, part(max(slab(p, -.0178, -.0160, -.0100, -.0020, .148, .164, .0008), abs(cell(p.z - .148, .004)) - .0011), RUBBER));
    d = near(d, screw(q, .0125, -.032, .164, .0034));
    d = near(d, screw(q, .0105, -.0430, .246, .0028));
  }
  if (p.z > .245) {
    // The barrel stands in the frame behind one violet collar.
    vec3 lug = p + vec3(0., .0235, 0.);
    d = near(d, part(slab(p, -.0125, .0125, -.0440, .0200, .2575, .276, .0035), PLATE));
    d = near(d, part(ringz(p, .0128, .0016, .2765, .2815), COPPER));
    d = near(d, part(rodz(p, .0118, .262, .418), PLATE));
    // The shroud under it, flat-sided and open where the extractor rod lies.
    float shroud = slab(p, -.0092, .0092, -.0330, -.0040, .270, .410, .004);
    shroud = max(shroud, (p.z - .404 - .55 * (p.y + .030)) * .876);
    float bay = slab(q, .0058, .0200, -.0285, -.0180, .282, .352, .0045);
    d = near(d, part(max(shroud, -bay), PLATE));
    d = near(d, part(rodz(lug, .0044, .262, .350), STEEL));
    d = near(d, part(max(rodz(lug, .0056, .336, .350), -.0008 + abs(cell(p.z, .0032)) - .0012), STEEL));
    // The rib, let through by four windows.
    float rz = p.z - .306 - .026 * clamp(round((p.z - .306) / .026), 0., 3.);
    float window = length(vec2(max(abs(rz) - .0065, 0.), p.y - .0155)) - .0026;
    d = near(d, part(max(slab(p, -.0050, .0050, .0090, .0225, .274, .412, .001), -window), PLATE));
    d = near(d, part(slab(p, -.0058, .0058, .0205, .0240, .274, .412, .0008), STEEL));
    // A crowned muzzle.
    d = near(d, part(ringz(p, .0096, .0030, .410, .4215), STEEL));
    d = near(d, part(rodz(p, .0072, .410, .4185), RUBBER));
    // The crane the cylinder swings out on.
    float swing = 0.;
#ifdef MOVED
    swing = pull;
#endif
    d = near(d, part(slab(p, -.0050 - swing, .0050, -.0185, -.0055, .2550, .2620, .002), STEEL));
    d = near(d, part(rodz(p + vec3(swing, .012, 0.), .0042, .250, .262), STEEL));
  }
  if (p.y > .015) {
    // The sights: a low wide notch in a leaning leaf, a violet line under it, and a ramped blade with a lit tip.
    d = near(d, part(slab(p, -.0090, .0090, .0225, .0275, .150, .186, .0012), STEEL));
#if RAIL == 1
    d = near(d, part(slotted(p, .0225, .152, .268), PLATE));
#else
    float leaf = slab(p, -.0165, .0165, .0250, .0420, .1530, .1590, .0012);
    leaf = max(leaf, (q.x + p.y - .0545) * .707107);
    float notch = min(max(q.x - .0085, .0385 - p.y), length(p.xy - vec2(0., .0385)) - .0085);
    d = near(d, part(max(leaf, -notch), PLATE));
    d = near(d, part(slab(p, -.0070, .0070, .0262, .0278, .1522, .1535, .0004), COPPER));
#endif
    float blade = slab(p, -.0020, .0020, .0225, .0385, .372, .404, .0005);
    blade = max(blade, (p.y - .0385 - .52 * (p.z - .384)) * .887);
    d = near(d, part(blade, STEEL));
    d = near(d, part(slab(p, -.0017, .0017, .0335, .0386, .3815, .3845, .0004), BEAD));
  }
  return d;
}
