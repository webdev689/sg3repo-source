// Marshal. A high bridge between the serrated heel and the six-window nose
// leaves the dark cylinder visible from either side, even with the gate shut.
const vec2 HEEL[8] = vec2[8](
    vec2(.102, -.007), vec2(.102, .014), vec2(.118, .031), vec2(.182, .031),
    vec2(.190, .022), vec2(.190, .012), vec2(.156, .012), vec2(.137, -.007));
const vec2 DECK[8] = vec2[8](
    vec2(.232, .014), vec2(.232, .021), vec2(.237, .031), vec2(.418, .031),
    vec2(.418, -.015), vec2(.291, -.015), vec2(.284, -.009), vec2(.263, -.009));
const vec2 LOWER[8] = vec2[8](
    vec2(.101, -.003), vec2(.139, -.003), vec2(.174, -.015), vec2(.174, -.039),
    vec2(.151, -.044), vec2(.123, -.042), vec2(.112, -.026), vec2(.101, -.021));
const vec2 LUG[8] = vec2[8](
    vec2(.223, -.016), vec2(.257, -.016), vec2(.258, -.009), vec2(.296, -.009),
    vec2(.299, -.057), vec2(.282, -.077), vec2(.258, -.077), vec2(.227, -.063));
const vec2 APRON[8] = vec2[8](
    vec2(.148, -.013), vec2(.169, -.013), vec2(.182, -.024), vec2(.238, -.024),
    vec2(.284, -.031), vec2(.282, -.054), vec2(.224, -.039), vec2(.151, -.038));
const vec2 PALM[8] = vec2[8](
    vec2(.102, -.126), vec2(.109, -.098), vec2(.137, -.059), vec2(.122, -.035),
    vec2(.194, -.034), vec2(.180, -.066), vec2(.163, -.097), vec2(.169, -.139));
const vec2 PAD[8] = vec2[8](
    vec2(.111, -.121), vec2(.116, -.100), vec2(.140, -.064), vec2(.139, -.048),
    vec2(.176, -.049), vec2(.172, -.067), vec2(.158, -.095), vec2(.162, -.132));

float casting(vec3 p, vec2 face[8], float width, float bevel) {
  vec2 d = vec2(poly(p.zy, face), p.x - width) + bevel;
  return min(max(d.x, d.y), 0.) + length(max(d, 0.)) - bevel;
}

// A washer, a countersunk head and the slot across it.
vec2 screw(vec3 p, float x, float y, float z, float r) {
  vec3 q = p - vec3(x, y, z);
  vec2 d = part(rodx(q, r, -.002, .0005), RUBBER);
  q.yz = turn(.50) * q.yz;
  float split = slab(q, .0006, .003, -r, r, -.001, .001, .0003);
  return near(d, part(max(rodx(q, r * .77, .0002, .002), -split), STEEL));
}

vec2 solid(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  // The frame straddles a short, replaceable six- or nine-shot cassette.
  // The underside clears the swinging cassette on the left.
  vec2 d = part(casting(q, LOWER, .024, .002), PLATE);
  // The dovetail sits in a slot on the sloping backplate.
  vec3 slope = vec3(p.x, (p.y - p.z + .088) * .707107, (p.y + p.z - .133) * .707107);
  float pocket = slab(slope, -.015, .015, -.003, .008, -.006, .006, .001);
  d = near(d, part(max(casting(q, HEEL, .026, .003), -pocket), PLATE));
  d = near(d, part(slab(slope, -.014, .014, -.003, -.001, -.005, .005, .001), RUBBER));
  d = near(d, part(slab(slope, -.010, .010, -.002, .001, -.0025, .0025, .0008), STEEL));
  d = near(d, part(rody(vec3(q.x - .019, slope.yz), .0036, -.002, .001), STEEL));
  d = near(d, part(rody(vec3(q.x - .019, slope.yz), .0018, .0008, .0018), RUBBER));
  d = near(d, part(casting(q, DECK, .027, .002), STEEL));
  d = near(d, part(casting(q, LUG, .022, .003), PLATE));
  d = near(d, part(slab(p, -.021, .021, .014, .022, .169, .244, .002), PLATE));
  d = near(d, part(slab(p, -.020, .020, -.022, .019, .117, .173, .003), RUBBER));
  d = near(d, part(slab(p, -.021, .021, -.041, .015, .261, .404, .003), RUBBER));
  d = near(d, part(slab(p, -.021, .021, -.039, -.035, .148, .262, .001), STEEL));
  d = near(d, part(casting(q, APRON, .027, .002), PLATE));
  if (p.z < .275) {
    // Distinct fluted palm panels above a flared steel heel.
    d = near(d, part(casting(q, PALM, .017, .005), RUBBER));
    float scale = casting(q, PAD, .019, .0025);
    float ribs = max(abs(cell(p.y - .26 * p.z, .0095)) - .0017, .017 - q.x);
    d = near(d, part(max(scale, -ribs), RUBBER));
    d = near(d, part(bar(p, vec2(.097, -.126), vec2(.168, -.141), .005, .019), RUBBER));
    d = near(d, part(bar(p, vec2(.098, -.131), vec2(.170, -.147), .002, .018), STEEL));
    d = near(d, screw(q, .019, -.115, .143, .005));
    // The index finger curls to the blade through a continuous open guard.
    float guard = slab(p, -.009, .009, -.068, -.033, .173, .237, .006);
    guard = max(guard, -slab(p, -.023, .023, -.062, -.036, .180, .228, .007));
    d = near(d, part(guard, STEEL));
    d = near(d, part(bar(p, vec2(.190, -.036), vec2(.192, -.049), .0035, .006), RUBBER));
    d = near(d, part(bar(p, vec2(.191, -.048), vec2(.198, -.057), .003, .006), STEEL));
    // Sloping reset lever and ribbed cheeks behind the cylinder.
    d = near(d, part(slab(q, .020, .028, -.022, -.006, .104, .137, .002), PLATE));
    d = near(d, part(slab(q, .022, .027, -.003, .002, .106, .142, .001), RUBBER));
    d = near(d, screw(q, .028, -.014, .111, .0036));
    d = near(d, screw(q, .028, -.014, .131, .0036));
    d = near(d, part(slab(q, .023, .028, -.035, -.014, .136, .166, .003), STEEL));
    float ribs2 = abs(cell(p.z - .53 * p.y, .007)) - .002;
    d = near(d, part(max(slab(q, .026, .029, -.031, -.019, .140, .162, .001), ribs2), RUBBER));
    d = near(d, screw(q, .0265, -.029, .194, .0034));
    d = near(d, screw(q, .0265, -.037, .241, .0038));
  }
  if (p.y > -.053) {
    // Broad facets, a bevel down both shoulders and a long flat spine.
    float crown = slab(p, -.027, .027, .010, .034, .235, .417, .002);
    crown = max(crown, (q.x + p.y - .051) * .707107);
    crown = max(crown, (.266 + p.y - p.z - .010) * .707107);
    d = near(d, part(crown, PLATE));
    d = near(d, part(slab(p, -.009, .009, .032, .035, .301, .385, .001), STEEL));
    d = near(d, part(slab(p, -.004, .004, .034, .036, .308, .366, .0005), RUBBER));
    // The top of the bolt lies in the saddle ahead of the rear deck.
    d = near(d, part(rodz(p - vec3(0., .019, 0.), .010, .174, .244), STEEL));
    d = near(d, part(ringz(p - vec3(0., .019, 0.), .010, .0016, .187, .193), RUBBER));
    d = near(d, part(slab(q, .015, .021, .020, .024, .181, .236, .001), RUBBER));
    d = near(d, part(slab(q, .021, .026, .008, .014, .197, .258, .001), STEEL));
    d = near(d, part(slab(q, .024, .027, .009, .013, .202, .226, .001), COPPER));
    // Rear grasping grooves wrap up over the shoulders.
    vec3 heel = q;
    heel.z -= .124 + clamp(round((p.z - .124) / .009), 0., 4.) * .009;
    float fin = slab(heel, .016, .028, .011, .033, -.0027, .0027, .0009);
    d = near(d, part(max(fin, (q.x + p.y - .053) * .707107), STEEL));
    // Closed rear cap around a single violet striker witness.
    d = near(d, part(slab(p, -.023, .023, -.005, .018, .099, .114, .002), STEEL));
    d = near(d, part(slab(p, -.016, .016, -.003, .015, .097, .102, .001), RUBBER));
    d = near(d, part(slab(p, -.014, .014, .001, .012, .096, .099, .001), PLATE));
    d = near(d, part(slab(p, -.007, .007, .004, .008, .095, .0975, .0007), COPPER));
    d = near(d, part(slab(p, -.018, .018, -.021, -.004, .098, .112, .002), PLATE));
    d = near(d, part(slab(p, -.011, .011, -.017, -.006, .096, .100, .0015), RUBBER));
    d = near(d, part(slab(p, -.008, .008, -.011, -.007, .095, .097, .001), STEEL));
    // An open rear notch surrounding the holographic projection. The
    // front blade's bead gives the muzzle a point of light at the ready.
    d = near(d, part(slab(p, -.022, .022, .029, .037, .133, .164, .0015), STEEL));
    d = near(d, part(slab(p, -.017, .017, .032, .037, .130, .136, .001), COPPER));
    float sight = slab(p, -.020, .020, .036, .049, .138, .157, .001);
    float slot = slab(p, -.008, .008, .039, .053, .132, .164, .002);
    d = near(d, part(max(max(sight, -slot), (q.x + p.y - .065) * .707107), RUBBER));
    d = near(d, part(slab(q, .010, .015, .042, .045, .136, .139, .0008), BEAD));
    float blade = slab(p, -.007, .007, .033, .046, .372, .407, .001);
    blade = max(blade, max(p.y - p.z + .333, p.y + p.z - .443) * .707107);
    d = near(d, part(blade, RUBBER));
#ifndef AIMED
    d = near(d, part(slab(p, -.002, .002, .041, .046, .376, .380, .0005), BEAD));
#endif
  }
  if (p.z > .17) {
    // The nose shield is independent of the slide. Six deep cuts reveal
    // a second surface, with a violet rail behind the lower edge.
    float skin = slab(q, .022, .029, -.015, .011, .261, .417, .0012);
    skin = max(skin, max(.271 - p.z + p.y * .6, -.009 - p.y - max(p.z - .285, 0.)));
    vec3 port = q;
    port.z -= .319 + clamp(round((p.z - .319) / .007), 0., 5.) * .007;
    float cut = slab(port, .024, .033, -.010, .008, -.00195, .00195, .0009);
    d = near(d, part(max(skin, -cut), PLATE));
    d = near(d, part(slab(q, .022, .0279, -.011, .009, .313, .360, .001), RUBBER));
    d = near(d, screw(q, .029, -.005, .407, .0041));
    d = near(d, screw(q, .029, -.004, .279, .0036));
    d = near(d, part(slab(q, .022, .026, -.022, -.015, .289, .409, .001), RUBBER));
    d = near(d, part(slab(q, .023, .027, -.020, -.017, .313, .359, .0006), COPPER));
    // Stepped lower shoe, the big slotted pivot and its three mounting screws.
    float shoe = slab(p, -.028, .028, -.053, -.021, .255, .404, .002);
    shoe = max(shoe, (.279 - p.z + p.y + .018) * .707107);
    d = near(d, part(shoe, STEEL));
    d = near(d, screw(q, .028, -.033, .392, .0062));
    d = near(d, screw(q, .028, -.033, .299, .0062));
    d = near(d, part(slab(p, -.019, .019, -.075, -.044, .298, .333, .002), PLATE));
    d = near(d, part(slab(p, -.021, .021, -.079, -.071, .302, .330, .001), STEEL));
    d = near(d, part(rodz(p - vec3(0., -.053, 0.), .017, .311, .390), RUBBER));
    d = near(d, part(ringz(p - vec3(0., -.053, 0.), .014, .003, .387, .395), PLATE));
    d = near(d, part(slab(p, -.018, .018, -.056, -.013, .396, .416, .003), RUBBER));
    d = near(d, part(slab(p, -.019, .019, -.062, -.041, .387, .408, .001), PLATE));
    d = near(d, screw(q, .019, -.070, .308, .0033));
    d = near(d, screw(q, .019, -.070, .324, .0033));
    d = near(d, screw(q, .022, -.064, .289, .0033));
    vec3 pin = q - vec3(0., -.057, .264);
    d = near(d, part(rodx(pin, .016, .020, .024), RUBBER));
    d = near(d, part(ringz(pin.zyx, .013, .0014, .022, .026), STEEL));
    d = near(d, screw(q, .025, -.057, .264, .010));
    // Flush black endplate with a machined ring around the aperture.
    float cap = slab(p, -.026, .026, -.040, .030, .415, .420, .002);
    cap = max(cap, (q.x + p.y - .050) * .707107);
    d = near(d, part(max(cap, -rodz(p, .015, .412, .43)), RUBBER));
    d = near(d, part(ringz(p, .013, .003, .416, .424), STEEL));
    d = near(d, part(rodz(p, .010, .415, .419), RUBBER));
    d = near(d, part(ringz(p, .006, .0015, .418, .422), PLATE));
    // The yoke slides with the loaded wheel, then stays extended for
    // ejection and the new cassette. The right pivot stays on the frame.
    float swing = 0.;
#ifdef MOVED
    swing = pull;
#endif
    d = near(d, part(slab(p, -.025 - swing, .022, -.018, -.006, .261, .270, .002), PLATE));
    vec3 pivot = p + vec3(.022 + swing, .012, -.265);
    d = near(d, part(rodx(pivot, .007, -.005, .004), STEEL));
    d = near(d, part(rodz(p + vec3(swing, .012, 0.), .005, .252, .266), STEEL));
  }
  return d;
}
