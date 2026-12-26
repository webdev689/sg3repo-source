// Penumbra. A slender tube between two flared bells. The split jade seal is
// set behind the eyecup, so the near edge hides it as the rifle rolls.
vec2 penumbra(vec3 p) {
  vec3 q = p - vec3(0., .080, 0.);
  float x = abs(q.x), y = q.y, z = q.z;
  vec2 d = part(rodz(q, .015, -.008, .189), STEEL);
  if (z < .055) {
    d = near(d, part(conez(q, .0255, .015, -.052, -.003), PLATE));
    d = near(d, part(rodz(q, .026, -.063, -.052), STEEL));
    d = near(d, part(ringz(q, .025, .002, -.075, -.057), RUBBER));
    d = near(d, part(ringz(q, .026, .0014, -.071, -.065), STEEL));
    d = near(d, part(ringz(q, .0225, .0011, -.072, -.067), RUBBER));
    float seal = max(ringz(q, .0226, .00065, -.073, -.071), .004 - min(x, abs(y)));
    d = near(d, part(seal, COPPER));
    d = near(d, part(rodz(q, .0222, -.069, -.065), GLASS));
    d = near(d, part(rodz(q, .018, -.012, -.006), RUBBER));
    d = near(d, part(rodz(q, .0175, -.005, -.002), STEEL));
  }
  if (z > -.040 && z < .225) {
    // Each ring sits on a short saddle with a dovetail cut underneath.
    vec3 foot = vec3(p.xy, z - (z < .093 ? .028 : .158));
    float shoe = slab(foot, -.017, .017, .033, .044, -.022, .022, .001);
    shoe = max(shoe, -slab(foot, -.011, .011, .030, .038, -.025, .025, .0005));
    d = near(d, part(shoe, STEEL));
    vec3 post = vec3(foot.xy, abs(foot.z));
    float saddle = slab(post, -.012, .012, .042, .066, -.001, .019, .001);
    d = near(d, part(max(saddle, (post.z + .45 * p.y - .039) * .91), PLATE));
    vec3 pin = vec3(x, p.y - .040, foot.z);
    d = near(d, part(rodx(pin, .006, .016, .021), RUBBER));
    d = near(d, part(hexz(pin.zyx, .0035, .020, .022), STEEL));
    vec3 band = vec3(q.xy, foot.z);
    d = near(d, part(rodz(band, .020, -.012, .012), RUBBER));
    d = near(d, part(rodz(band, .0205, -.009, .009), STEEL));
    d = near(d, part(rodz(band, .021, -.006, .006), PLATE));
    // Squared instrument housing between the rings. One knurled dial
    // sits on top, with a matching smaller wheel on either cheek.
    vec3 gauge = vec3(x, y, z - .092);
    float block = slab(q, -.021, .021, -.023, .022, .063, .121, .002);
    d = near(d, part(max(block, (x + abs(y) - .036) * .7071), PLATE));
    d = near(d, part(rody(gauge, .014, .020, .026), RUBBER));
    d = near(d, part(rody(gauge, .016, .026, .034), STEEL));
    d = near(d, part(rody(gauge, .015, .033, .036), PLATE));
    float cuts = .015 * (.045 - abs(cell(atan(gauge.z, max(.00001, x)), .31415927)));
    d = near(d, part(max(rody(gauge, .0165, .027, .033), cuts), RUBBER));
    d = near(d, part(slab(gauge, -.001, .001, .026, .034, -.017, -.015, .0003), COPPER));
    d = near(d, part(rodx(gauge, .015, .020, .025), RUBBER));
    d = near(d, part(rodx(gauge, .013, .025, .030), STEEL));
    d = near(d, part(ringz(gauge.zyx, .010, .0016, .029, .031), COPPER));
    d = near(d, part(hexz(gauge.zyx, .005, .029, .031), PLATE));
  }
  if (z > .130) {
    // A second binding at the neck and a shade ahead of the objective.
    d = near(d, part(rodz(q, .017, .176, .186), RUBBER));
    d = near(d, part(conez(q, .015, .035, .183, .274), PLATE));
    d = near(d, part(rodz(q, .035, .273, .299), PLATE));
    d = near(d, part(rodz(q, .036, .272, .278), STEEL));
    d = near(d, part(rodz(q, .036, .282, .287), COPPER));
    d = near(d, part(ringz(q, .0335, .0035, .294, .316), RUBBER));
    d = near(d, part(ringz(q, .0345, .0025, .314, .320), STEEL));
    d = near(d, part(rodz(q, .0305, .298, .303), GLASS));
  }
  return d;
}

// The off-axis view foreshortens the tube around its saddle. Keep both
// feet on the rail, including the roll to recharge. Preserve the original
// eye relief and full-size aperture when aiming or inspecting the optic.
vec2 solid(vec3 p) {
#if defined(CLOSE)
  return penumbra(p);
#else
  const vec3 saddle=vec3(0.,.037,.060);
  const float scale=.755;
  vec2 optic=penumbra(saddle+(p-saddle)/scale);
  return vec2(optic.x*scale,optic.y);
#endif
}
